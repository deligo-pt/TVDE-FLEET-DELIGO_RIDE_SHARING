"use server";

import { cookies } from "next/headers";
import type { DocumentType } from "@/types/document";
import { ServiceError } from "@/lib/service-error";
import { SESSION_COOKIE, encodeSession, parseSession } from "@/lib/session";
import { validateUpload } from "@/lib/validators";
import type {
  BankInput,
  BusinessInput,
  LocationInput,
  OnboardingView,
} from "@/services/onboarding";
import { actionError, type ActionResult } from "../action-result";
import { apiFetch } from "../client";
import { ACCESS_COOKIE, REFRESH_COOKIE } from "../config";
import { OPERATOR_STATUS_PATH, SAMPLE_FLEET_FOR, companyOf } from "../fleet-state";
import { clientIp } from "../fleet-session";
import {
  API_DOCUMENT_FIELD,
  missingDocuments,
  viewFromApi,
  type ApiStatus,
} from "../onboarding-view";
import { displayCookie } from "../tokens";
import { jwtExpiry } from "../jwt";

/**
 * The operator onboarding against the real API (6 Dec 2026), Postman
 * "04 - TVDE Operator Panel > Onboarding". Every action answers the whole
 * view, read back from `GET /operator/onboarding/status`, so what the screen
 * shows is what the API saved.
 */

const UPLOAD_TIMEOUT_MS = 90_000;
const UPLOAD_FOLDER = "fleet-documents";

async function context() {
  const jar = await cookies();
  const accessToken = jar.get(ACCESS_COOKIE)?.value;
  const session = parseSession(jar.get(SESSION_COOKIE)?.value);
  if (!accessToken || !session) throw new ServiceError("UNAUTHORIZED", "No session");
  return { accessToken, session, ip: await clientIp() };
}

type Ctx = Awaited<ReturnType<typeof context>>;

/**
 * Reads the state back and keeps our display cookie in step (status and
 * company), so the proxy routes a submitted account to the status page.
 */
async function readView({ accessToken, session, ip }: Ctx): Promise<OnboardingView> {
  const status = await apiFetch<ApiStatus>(OPERATOR_STATUS_PATH, { accessToken, clientIp: ip });
  const view = viewFromApi(status, {
    fleetId: session.fleetId,
    email: session.email,
    name: session.name,
  });
  const company = companyOf(status) || session.company;
  if (view.accountStatus !== session.accountStatus || company !== session.company) {
    const next = {
      ...session,
      company,
      accountStatus: view.accountStatus,
      fleetId: SAMPLE_FLEET_FOR[view.accountStatus],
    };
    const jar = await cookies();
    const refresh = jar.get(REFRESH_COOKIE)?.value;
    const exp = jwtExpiry(refresh);
    const maxAge = exp ? Math.max(0, exp - Math.floor(Date.now() / 1000)) : 86_400;
    const { name, value, options } = displayCookie(SESSION_COOKIE, encodeSession(next), maxAge);
    jar.set(name, value, options);
    view.fleetId = next.fleetId;
  }
  return view;
}

async function run(work: (ctx: Ctx) => Promise<void>): Promise<ActionResult<OnboardingView>> {
  try {
    const ctx = await context();
    await work(ctx);
    return { ok: true, data: await readView(ctx) };
  } catch (error) {
    return actionError(error);
  }
}

export async function getOnboardingAction(): Promise<ActionResult<OnboardingView>> {
  return run(async () => undefined);
}

/** Step "Business": trading name falls back to the legal name (the API requires one). */
export async function saveBusinessAction(input: BusinessInput & { contactPhone?: string }) {
  return run(async ({ accessToken, session, ip }) => {
    const legal = input.legalName.trim();
    const phone = input.contactPhone?.replace(/\s+/g, "");
    await apiFetch("/operator/onboarding/business", {
      method: "PATCH",
      body: {
        tradingName: input.commercialName?.trim() || legal,
        legalCompanyName: legal,
        imtLicenceNumber: input.tvdeLicenceNumber.trim(),
        nif: input.nif.replace(/\s+/g, ""),
        contactEmail: session.email,
        ...(phone ? { contactPhone: phone } : {}),
      },
      accessToken,
      clientIp: ip,
    });
  });
}

export async function saveLocationAction(input: LocationInput) {
  return run(async ({ accessToken, ip }) => {
    if (!input.pin) throw new ServiceError("VALIDATION", "Place the pin on the map", "pin");
    await apiFetch("/operator/onboarding/location", {
      method: "PATCH",
      body: {
        latitude: Math.round(input.pin.lat * 1e6) / 1e6,
        longitude: Math.round(input.pin.lng * 1e6) / 1e6,
        street: input.street.trim(),
        city: input.city.trim(),
        district: input.district,
        state: input.district,
        postalCode: input.postalCode.trim(),
        country: "Portugal",
      },
      accessToken,
      clientIp: ip,
    });
  });
}

export async function saveBankAction(input: BankInput) {
  return run(async ({ accessToken, ip }) => {
    await apiFetch("/operator/onboarding/bank", {
      method: "PATCH",
      body: {
        accountHolderName: input.holder.trim(),
        iban: input.iban.replace(/\s+/g, "").toUpperCase(),
      },
      accessToken,
      clientIp: ip,
    });
  });
}

/** One file → the storage URL (Postman "08 - Shared Resources > Upload a single file"). */
async function uploadFile(file: File, { accessToken, ip }: Ctx): Promise<string> {
  const problem = validateUpload({ name: file.name, size: file.size, mimeType: file.type });
  if (problem) throw new ServiceError("VALIDATION", problem, "file");
  const form = new FormData();
  form.append("file", file, file.name);
  form.append("folder", UPLOAD_FOLDER);
  const data = await apiFetch<unknown>("/upload", {
    form,
    accessToken,
    clientIp: ip,
    timeoutMs: UPLOAD_TIMEOUT_MS,
  });
  const url = findUrl(data);
  if (!url) throw new ServiceError("NETWORK", "The upload answered without a file URL");
  return url;
}

/** The upload's URL, wherever the answer puts it (`url`, `fileUrl`, `file.url`…). */
function findUrl(data: unknown): string | undefined {
  if (typeof data === "string") return /^https?:\/\//.test(data) ? data : undefined;
  if (!data || typeof data !== "object") return undefined;
  const d = data as Record<string, unknown>;
  for (const key of ["url", "fileUrl", "secureUrl", "secure_url", "location"]) {
    const v = d[key];
    if (typeof v === "string" && /^https?:\/\//.test(v)) return v;
  }
  for (const v of Object.values(d)) {
    const found = findUrl(v);
    if (found) return found;
  }
  return undefined;
}

/** Upload one onboarding document and attach it (a new copy replaces the old one). */
export async function uploadOnboardingDocumentAction(form: FormData) {
  return run(async (ctx) => {
    const type = String(form.get("type") ?? "") as DocumentType;
    const field = API_DOCUMENT_FIELD[type];
    const file = form.get("file");
    if (!field) throw new ServiceError("VALIDATION", `Unknown document ${type}`, "type");
    if (!(file instanceof File)) throw new ServiceError("VALIDATION", "No file", "file");
    const url = await uploadFile(file, ctx);
    await apiFetch("/operator/onboarding/documents", {
      method: "PATCH",
      body: { [field]: url },
      accessToken: ctx.accessToken,
      clientIp: ctx.ip,
    });
  });
}

/** "Save and continue" on Documents: every document must be there. */
export async function completeDocumentsAction() {
  try {
    const ctx = await context();
    const view = await readView(ctx);
    const missing = missingDocuments(view);
    if (missing)
      throw new ServiceError("VALIDATION", `${missing} documents missing`, "documents", {
        count: missing,
      });
    return { ok: true, data: view } as const;
  } catch (error) {
    return actionError(error);
  }
}

/**
 * Sign and submit (Postman "6. Submit for review"): the signature image is
 * uploaded first. The signer is the signed-in account (`MYSELF`); accepting
 * covers the terms and the privacy policy.
 */
export async function submitOnboardingAction(form: FormData) {
  return run(async (ctx) => {
    const signature = form.get("signature");
    if (!(signature instanceof File))
      throw new ServiceError("VALIDATION", "Sign first", "signature");
    if (form.get("accept") !== "true")
      throw new ServiceError("VALIDATION", "The agreement must be accepted", "accept");
    const signatureUrl = await uploadFile(signature, ctx);
    await apiFetch("/operator/onboarding/submit", {
      body: { signerType: "MYSELF", signatureUrl, termsAccepted: true, privacyAccepted: true },
      accessToken: ctx.accessToken,
      clientIp: ctx.ip,
    });
  });
}
