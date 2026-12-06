import type { ISODate, StatusChange } from "@/types/common";
import type { ComplianceDocument, DocumentType } from "@/types/document";
import type { Agreement, FleetAccountStatus, OnboardingStep } from "@/types/fleet";
import { ONBOARDING_STEPS } from "@/types/fleet";
import type { FleetRecord } from "@/mock/records";
import { bankFromIban } from "@/lib/banks";
import { meetsPasswordRules } from "@/lib/password";
import { PIN_MAX_DISTANCE_KM, districtByName, distanceKm, isInPortugal } from "@/lib/pt-places";
import { ServiceError } from "@/lib/service-error";
import type { Session } from "@/lib/session";
import {
  isValidNif,
  isValidNipc,
  isValidPostalCode,
  isValidPtIban,
  isValidPtMobile,
  normalizeMobile,
  validateUpload,
} from "@/lib/validators";
import {
  backend,
  fleetScope,
  logActivity,
  nowIso,
  persistFleet,
  requireText,
  type Backend,
  type Scope,
} from "./_shared";
import { startSession } from "./auth";
import { isApiAuth } from "@/lib/api/config";
import { unwrap } from "@/lib/api/action-result";

/**
 * Real sign-in (6 Dec 2026): the steps call the operator onboarding API
 * through server actions (`lib/api/actions/onboarding.ts`), imported lazily
 * so the Node check scripts (demo mode) never load them. The rules below are
 * the demo's.
 */
const api = () => import("@/lib/api/actions/onboarding");

/**
 * Fleet onboarding — doc §5, fleet_plan.md P6. Steps 1–9 of doc §5.1; each
 * step is saved on its own, so a fleet can leave and come back at the first
 * unfinished step. Signing the agreement (step 8) submits the onboarding.
 * A REJECTED fleet may change only the steps and documents DeliGo named.
 * Every change is persisted (mock/persist.ts) so it survives reloads.
 *
 * Demo rules: e-mail code `DEMO_EMAIL_CODE`; `demoDecide` plays DeliGo's
 * part (approve / reject) until the admin is connected.
 */

export const DEMO_EMAIL_CODE = "123456";
const CODE_RESEND_MS = 60_000;
const CODE_MAX_ATTEMPTS = 5;
const CODE_PAUSE_MS = 15 * 60_000;
const AGREEMENT_VERSION = "2026.2";

/** Doc §5.3: every company document is required to submit; the starred ones carry an expiry. */
export const ONBOARDING_DOCUMENTS: readonly { type: DocumentType; needsExpiry: boolean }[] = [
  { type: "MANAGER_PHOTO", needsExpiry: false },
  { type: "ID_FRONT", needsExpiry: false },
  { type: "ID_BACK", needsExpiry: false },
  { type: "COMPANY_CERTIFICATE", needsExpiry: true },
  { type: "PROOF_OF_ADDRESS", needsExpiry: false },
  { type: "NIF_PROOF", needsExpiry: false },
  { type: "IBAN_PROOF", needsExpiry: false },
  { type: "TVDE_OPERATOR_LICENCE", needsExpiry: true },
];

const ONBOARDING_STATES: readonly FleetAccountStatus[] = ["PENDING", "SUBMITTED", "REJECTED"];
/** The steps a fleet fills in (1 and 9 are not forms that can be reopened). */
const FORM_STEPS: readonly OnboardingStep[] = [
  "VERIFY_EMAIL",
  "PERSONAL",
  "BUSINESS",
  "LOCATION",
  "DOCUMENTS",
  "BANK",
  "AGREEMENT",
];

// ── View ────────────────────────────────────────────────────────────────
export type EmailCodeState = {
  /** "Resend" opens at this moment. */
  resendAt: ISODate;
  /** Too many wrong codes: no new attempt before this moment. */
  pausedUntil?: ISODate;
  attemptsLeft: number;
};

export type OnboardingView = {
  fleetId: string;
  accountStatus: FleetAccountStatus;
  /** The first unfinished step — where the fleet resumes. */
  step: OnboardingStep;
  completedSteps: OnboardingStep[];
  /** Steps the fleet may open and change now (PENDING: up to the current; REJECTED: the named ones). */
  editableSteps: OnboardingStep[];
  email: string;
  emailCode: EmailCodeState;
  personal: { firstName: string; lastName: string; phone: string };
  business: {
    legalName: string;
    commercialName: string;
    licenceNumber: string;
    nif: string;
    tvdeLicenceNumber: string;
    tvdeLicenceExpiresAt: string;
  };
  location: {
    street: string;
    city: string;
    district: string;
    postalCode: string;
    country: string;
    /** Absent until the pin is placed. */
    pin?: { lat: number; lng: number };
  };
  bank: { holder: string; iban: string; bankName: string };
  /** One row per required document (doc §5.3): the current copy, if any. */
  documents: { type: DocumentType; needsExpiry: boolean; document?: ComplianceDocument }[];
  agreement: Agreement;
  submittedAt?: ISODate;
  rejection?: { reason: string; steps: OnboardingStep[]; documentIds: string[]; at: ISODate };
  history: StatusChange<FleetAccountStatus>[];
};

// ── Server memory: e-mail codes ─────────────────────────────────────────
type CodeEntry = { attempts: number; resendAt: number; pausedUntil?: number };
const CODES_KEY = "deligo-fleet:email-codes";
let codeMemory: Record<string, CodeEntry> = {};

function loadCodes(): Record<string, CodeEntry> {
  try {
    if (typeof window === "undefined") return codeMemory;
    const raw = window.localStorage.getItem(CODES_KEY);
    return raw ? (JSON.parse(raw) as Record<string, CodeEntry>) : codeMemory;
  } catch {
    return codeMemory;
  }
}
function saveCodes(codes: Record<string, CodeEntry>) {
  codeMemory = codes;
  try {
    if (typeof window !== "undefined")
      window.localStorage.setItem(CODES_KEY, JSON.stringify(codes));
  } catch {
    // Blocked storage: kept for this page only.
  }
}
function codeEntry(fleetId: string): CodeEntry {
  return loadCodes()[fleetId] ?? { attempts: 0, resendAt: 0 };
}
function setCodeEntry(fleetId: string, entry: CodeEntry) {
  saveCodes({ ...loadCodes(), [fleetId]: entry });
}
/** Demo reset (login page). */
export function clearEmailCodes() {
  saveCodes({});
}

// ── Helpers ─────────────────────────────────────────────────────────────
const isCurrent = (d: ComplianceDocument) => !d.history.some((h) => h.status === "REPLACED");

function companyDocs({ db }: Backend, fleetId: string) {
  return db.documents
    .all()
    .filter((d) => d.ownerType === "FLEET" && d.fleetId === fleetId && isCurrent(d));
}

/** First step not yet completed (STATUS once everything is done). */
function firstUnfinished(completed: readonly OnboardingStep[]): OnboardingStep {
  return ONBOARDING_STEPS.find((s) => !completed.includes(s)) ?? "STATUS";
}

function editableSteps(fleet: FleetRecord): OnboardingStep[] {
  const { accountStatus, onboarding } = fleet;
  if (accountStatus === "PENDING") {
    const current = ONBOARDING_STEPS.indexOf(firstUnfinished(onboarding.completedSteps));
    return FORM_STEPS.filter(
      (s) =>
        ONBOARDING_STEPS.indexOf(s) <= current &&
        // The e-mail is verified once; it can't be "reopened".
        !(s === "VERIFY_EMAIL" && onboarding.completedSteps.includes("VERIFY_EMAIL")),
    );
  }
  if (accountStatus === "REJECTED" && onboarding.rejection) {
    const steps = new Set(onboarding.rejection.steps);
    if (onboarding.rejection.documentIds.length) steps.add("DOCUMENTS");
    return FORM_STEPS.filter((s) => steps.has(s));
  }
  return [];
}

function view(b: Backend, fleet: FleetRecord): OnboardingView {
  const docs = companyDocs(b, fleet.id);
  const code = codeEntry(fleet.id);
  const { manager, business, location, bank, onboarding } = fleet;
  return {
    fleetId: fleet.id,
    accountStatus: fleet.accountStatus,
    step: firstUnfinished(onboarding.completedSteps),
    completedSteps: [...onboarding.completedSteps],
    editableSteps: editableSteps(fleet),
    email: manager.email,
    emailCode: {
      resendAt: new Date(code.resendAt).toISOString(),
      pausedUntil:
        code.pausedUntil && code.pausedUntil > Date.now()
          ? new Date(code.pausedUntil).toISOString()
          : undefined,
      attemptsLeft: CODE_MAX_ATTEMPTS - code.attempts,
    },
    personal: { firstName: manager.firstName, lastName: manager.lastName, phone: manager.phone },
    business: {
      legalName: business.legalName,
      commercialName: business.commercialName ?? "",
      licenceNumber: business.licenceNumber,
      nif: business.nif,
      tvdeLicenceNumber: business.tvdeOperatorLicence.number,
      tvdeLicenceExpiresAt: business.tvdeOperatorLicence.expiresAt,
    },
    location: {
      street: location.street,
      city: location.city,
      district: location.district,
      postalCode: location.postalCode,
      country: location.country,
      pin: location.lat || location.lng ? { lat: location.lat, lng: location.lng } : undefined,
    },
    bank: { ...bank },
    documents: ONBOARDING_DOCUMENTS.map(({ type, needsExpiry }) => ({
      type,
      needsExpiry,
      document: docs.find((d) => d.type === type),
    })),
    agreement: { ...fleet.agreement },
    submittedAt: onboarding.submittedAt,
    rejection: onboarding.rejection,
    history: [...fleet.statusHistory],
  };
}

/** The signed-in fleet in an onboarding state, plus its record. */
function onboardingFleet(b: Backend, allow: readonly FleetAccountStatus[] = ONBOARDING_STATES) {
  const scope = fleetScope(b, allow);
  return { scope, fleet: b.db.fleets.require(scope.fleetId) };
}

/** CONFLICT unless the fleet may change this step now. */
function assertEditable(fleet: FleetRecord, step: OnboardingStep) {
  if (!editableSteps(fleet).includes(step)) {
    throw new ServiceError(
      "CONFLICT",
      `Step ${step} can't be changed while the account is ${fleet.accountStatus}`,
      "step",
    );
  }
}

/** Mark a step done and move the resume point; persist; log. */
function completeStep(
  b: Backend,
  scope: Scope,
  fleet: FleetRecord,
  step: OnboardingStep,
  change: Partial<FleetRecord>,
): OnboardingView {
  const completedSteps = fleet.onboarding.completedSteps.includes(step)
    ? fleet.onboarding.completedSteps
    : [...fleet.onboarding.completedSteps, step];
  const updated = b.db.fleets.update(fleet.id, {
    ...change,
    onboarding: {
      ...fleet.onboarding,
      ...change.onboarding,
      completedSteps,
      step: firstUnfinished(completedSteps),
    },
  });
  logActivity(b, scope, {
    action: step === "VERIFY_EMAIL" ? "EMAIL_VERIFIED" : "ONBOARDING_UPDATED",
    targetType: "ACCOUNT",
    targetId: fleet.id,
    after: { step },
  });
  persistFleet(b, fleet.id);
  return view(b, updated);
}

const fail = (field: string, message: string): never => {
  throw new ServiceError("VALIDATION", message, field);
};

// ── Step 1: create account ──────────────────────────────────────────────
export type SignUpInput = { email: string; password: string; acceptTerms: boolean };

/**
 * Creates the fleet account (PENDING) and signs it in; a 6-digit code is
 * "e-mailed" for step 2. An e-mail already in use answers CONFLICT `email`.
 * // API: POST /fleet/auth/register (❌)
 */
export async function signUp(input: SignUpInput): Promise<Session> {
  const b = await backend();
  const email = input.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail("email", "E-mail is not valid");
  if (!meetsPasswordRules(input.password)) fail("password", "The password is too weak");
  if (!input.acceptTerms) fail("acceptTerms", "The terms must be accepted");
  if (b.db.fleets.all().some((f) => f.manager.email.toLowerCase() === email))
    throw new ServiceError("CONFLICT", "An account already uses this e-mail", "email");

  const n = b.seq.fleet.take();
  const id = `FLT-${n}`;
  const at = nowIso();
  const fleet: FleetRecord = {
    id,
    accountStatus: "PENDING",
    onboarding: { step: "VERIFY_EMAIL", completedSteps: ["ACCOUNT"] },
    manager: { firstName: "", lastName: "", email, phone: "", photoUrl: "" },
    business: {
      legalName: "",
      licenceNumber: "",
      nif: "",
      tvdeOperatorLicence: { number: "", expiresAt: "" },
    },
    location: {
      street: "",
      city: "",
      district: "",
      postalCode: "",
      country: "Portugal",
      lat: 0,
      lng: 0,
    },
    bank: { holder: "", iban: "", bankName: "" },
    agreement: {
      id: `AGR-${1000 + n}`,
      version: AGREEMENT_VERSION,
      status: "PENDING",
      pdfUrl: "",
      needsResign: false,
    },
    lockedFields: [],
    pendingChanges: [],
    createdAt: at,
    statusHistory: [{ status: "PENDING", at, by: id }],
  };
  b.db.fleets.insert(fleet);
  setCodeEntry(id, { attempts: 0, resendAt: Date.now() + CODE_RESEND_MS });
  logActivity(
    b,
    { fleetId: id, status: "PENDING" },
    { action: "ACCOUNT_CREATED", targetType: "ACCOUNT", targetId: id },
  );
  persistFleet(b, id);
  return startSession(b, fleet);
}

/** Where the signed-in fleet stands, with every saved value. // API: GET /fleet/onboarding (❌) */
export async function getOnboarding(): Promise<OnboardingView> {
  if (isApiAuth()) return unwrap(await (await api()).getOnboardingAction());
  const b = await backend();
  // APPROVED too: the status page shows the outcome right after a demo approval.
  const { fleet } = onboardingFleet(b, [...ONBOARDING_STATES, "APPROVED"]);
  return view(b, fleet);
}

// ── Step 2: verify e-mail ───────────────────────────────────────────────
function assertNotPaused(entry: CodeEntry) {
  if (entry.pausedUntil && entry.pausedUntil > Date.now())
    throw new ServiceError("CONFLICT", "Too many wrong codes", "paused", {
      until: entry.pausedUntil,
    });
}

/**
 * The 6-digit code. Wrong → VALIDATION `code` with `attemptsLeft`; the 5th
 * wrong code pauses for 15 minutes (CONFLICT `paused` with `until`).
 * // API: POST /fleet/onboarding/verify-email (❌)
 */
export async function verifyEmail(code: string): Promise<OnboardingView> {
  const b = await backend();
  const { scope, fleet } = onboardingFleet(b, ["PENDING"]);
  if (fleet.onboarding.completedSteps.includes("VERIFY_EMAIL")) return view(b, fleet);
  const entry = codeEntry(fleet.id);
  assertNotPaused(entry);
  if (code.trim() !== DEMO_EMAIL_CODE) {
    const attempts = entry.attempts + 1;
    if (attempts >= CODE_MAX_ATTEMPTS) {
      const until = Date.now() + CODE_PAUSE_MS;
      setCodeEntry(fleet.id, { ...entry, attempts: 0, pausedUntil: until });
      throw new ServiceError("CONFLICT", "Too many wrong codes", "paused", { until });
    }
    setCodeEntry(fleet.id, { ...entry, attempts });
    throw new ServiceError("VALIDATION", "The code is not correct", "code", {
      attemptsLeft: CODE_MAX_ATTEMPTS - attempts,
    });
  }
  setCodeEntry(fleet.id, { attempts: 0, resendAt: 0 });
  return completeStep(b, scope, fleet, "VERIFY_EMAIL", {});
}

/** A new code (same demo value), 60 s after the last one. // API: POST /fleet/onboarding/verify-email/resend (❌) */
export async function resendEmailCode(): Promise<EmailCodeState> {
  const b = await backend();
  const { fleet } = onboardingFleet(b, ["PENDING"]);
  const entry = codeEntry(fleet.id);
  assertNotPaused(entry);
  const now = Date.now();
  if (now < entry.resendAt)
    throw new ServiceError("CONFLICT", "Wait before asking for another code", "tooSoon", {
      seconds: Math.ceil((entry.resendAt - now) / 1000),
    });
  const next = { ...entry, resendAt: now + CODE_RESEND_MS };
  setCodeEntry(fleet.id, next);
  return {
    resendAt: new Date(next.resendAt).toISOString(),
    attemptsLeft: CODE_MAX_ATTEMPTS - next.attempts,
  };
}

// ── Steps 3–5, 7 ────────────────────────────────────────────────────────
export type PersonalInput = { firstName: string; lastName: string; phone: string };

/** Step 3. // API: PUT /fleet/onboarding/personal (❌) */
export async function savePersonal(input: PersonalInput): Promise<OnboardingView> {
  const b = await backend();
  const { scope, fleet } = onboardingFleet(b);
  assertEditable(fleet, "PERSONAL");
  const firstName = requireText(input.firstName, "firstName", 60);
  const lastName = requireText(input.lastName, "lastName", 60);
  if (!isValidPtMobile(input.phone)) fail("phone", "Portuguese mobile number expected");
  return completeStep(b, scope, fleet, "PERSONAL", {
    manager: { ...fleet.manager, firstName, lastName, phone: normalizeMobile(input.phone) },
  });
}

export type BusinessInput = {
  /** Real API only (no personal step there): the company's contact phone. */
  contactPhone?: string;
  legalName: string;
  commercialName?: string;
  licenceNumber: string;
  nif: string;
  tvdeLicenceNumber: string;
  tvdeLicenceExpiresAt: string;
};

export const LICENCE_NUMBER = /^\d{4}-\d{4}-\d{4}$/;

/** Step 4. NIPC (company) or NIF (sole trader), checksum. // API: PUT /fleet/onboarding/business (❌) */
export async function saveBusiness(input: BusinessInput): Promise<OnboardingView> {
  if (isApiAuth()) return unwrap(await (await api()).saveBusinessAction(input));
  const b = await backend();
  const { scope, fleet } = onboardingFleet(b);
  assertEditable(fleet, "BUSINESS");
  const legalName = requireText(input.legalName, "legalName", 120);
  const commercialName = input.commercialName?.trim() || undefined;
  if (!LICENCE_NUMBER.test(input.licenceNumber.trim()))
    fail("licenceNumber", "Format 0000-0000-0000");
  const nif = input.nif.replace(/\s+/g, "");
  if (!isValidNipc(nif) && !isValidNif(nif)) fail("nif", "Not a valid NIF/NIPC");
  const tvde = requireText(input.tvdeLicenceNumber, "tvdeLicenceNumber", 40);
  const expires = Date.parse(input.tvdeLicenceExpiresAt);
  if (!Number.isFinite(expires)) fail("tvdeLicenceExpiresAt", "Date required");
  if (expires <= Date.now()) fail("tvdeLicenceExpiresAt", "The licence has expired");
  return completeStep(b, scope, fleet, "BUSINESS", {
    business: {
      ...fleet.business,
      legalName,
      commercialName,
      licenceNumber: input.licenceNumber.trim(),
      nif,
      tvdeOperatorLicence: { number: tvde, expiresAt: new Date(expires).toISOString() },
    },
  });
}

export type LocationInput = {
  street: string;
  city: string;
  district: string;
  postalCode: string;
  pin?: { lat: number; lng: number };
};

/**
 * Step 5. The pin is required, must be in Portugal and near the district's
 * capital (address and pin agree — doc §5.1).
 * // API: PUT /fleet/onboarding/location (❌)
 */
export async function saveLocation(input: LocationInput): Promise<OnboardingView> {
  if (isApiAuth()) return unwrap(await (await api()).saveLocationAction(input));
  const b = await backend();
  const { scope, fleet } = onboardingFleet(b);
  assertEditable(fleet, "LOCATION");
  const street = requireText(input.street, "street", 160);
  const city = requireText(input.city, "city", 80);
  const district = districtByName(input.district);
  if (!district) fail("district", "Choose a district");
  if (!isValidPostalCode(input.postalCode)) fail("postalCode", "Format 0000-000");
  const pin = input.pin;
  if (!pin) return fail("pin", "Place the pin on the map");
  if (!isInPortugal(pin)) fail("pin", "The pin is outside Portugal");
  if (district && distanceKm(pin, district) > PIN_MAX_DISTANCE_KM)
    fail("pin", "The pin is far from the district");
  return completeStep(b, scope, fleet, "LOCATION", {
    location: {
      street,
      city,
      district: district?.name ?? input.district,
      postalCode: input.postalCode.trim(),
      country: "Portugal",
      lat: Math.round(pin.lat * 1e6) / 1e6,
      lng: Math.round(pin.lng * 1e6) / 1e6,
    },
  });
}

/**
 * Step 6 — the uploads themselves go through `uploadDocument` (documents
 * service, owner FLEET); this checks every required document is there and
 * none is still rejected. // API: POST /fleet/onboarding/documents/complete (❌)
 */
export async function completeDocuments(): Promise<OnboardingView> {
  if (isApiAuth()) return unwrap(await (await api()).completeDocumentsAction());
  const b = await backend();
  const { scope, fleet } = onboardingFleet(b);
  assertEditable(fleet, "DOCUMENTS");
  const docs = companyDocs(b, fleet.id);
  const missing = ONBOARDING_DOCUMENTS.filter(
    ({ type }) => !docs.some((d) => d.type === type && d.status !== "REJECTED"),
  ).map((d) => d.type);
  if (missing.length)
    throw new ServiceError("VALIDATION", `Missing: ${missing.join(", ")}`, "documents", {
      count: missing.length,
    });
  return completeStep(b, scope, fleet, "DOCUMENTS", {});
}

export type BankInput = { holder: string; iban: string };

/** Step 7. Portuguese IBAN with checksum; the bank name is derived. // API: PUT /fleet/onboarding/bank (❌) */
export async function saveBank(input: BankInput): Promise<OnboardingView> {
  if (isApiAuth()) return unwrap(await (await api()).saveBankAction(input));
  const b = await backend();
  const { scope, fleet } = onboardingFleet(b);
  assertEditable(fleet, "BANK");
  const holder = requireText(input.holder, "holder", 120);
  const iban = input.iban.replace(/\s+/g, "").toUpperCase();
  if (!isValidPtIban(iban)) fail("iban", "Not a valid Portuguese IBAN");
  return completeStep(b, scope, fleet, "BANK", {
    bank: { holder, iban, bankName: bankFromIban(iban) ?? "" },
  });
}

/**
 * Real API only: upload one onboarding document (the file itself goes to the
 * API's storage) and attach it. Postman "08 - Shared Resources > Upload a
 * single file", then "04 > Onboarding > 5. Save documents".
 */
export async function uploadOnboardingDocument(type: DocumentType, file: File) {
  const form = new FormData();
  form.append("type", type);
  form.append("file", file, file.name);
  return unwrap(await (await api()).uploadOnboardingDocumentAction(form));
}

// ── Step 8: sign & submit ───────────────────────────────────────────────
export type SignInput = {
  signatoryType: "SELF" | "AUTHORIZED_REPRESENTATIVE";
  /** The representative's name (the manager's own name when SELF). */
  signatoryName?: string;
  signatoryRole: string;
  method: "DRAWN" | "UPLOADED";
  /** DRAWN: the pad's PNG data URL. */
  drawing?: string;
  /** UPLOADED: an image of the signature. */
  file?: { name: string; size: number; mimeType: string; previewUrl?: string };
  stamp?: { name: string; size: number; mimeType: string; previewUrl?: string };
  accept: boolean;
};

const IMAGE_ONLY = ["image/png", "image/jpeg"];

/**
 * Signs the agreement and submits the onboarding → SUBMITTED (doc §5.1 step
 * 8). Every earlier step must be done. // API: POST /fleet/onboarding/agreement/sign (❌)
 */
export async function signAndSubmit(input: SignInput): Promise<OnboardingView> {
  if (isApiAuth())
    return unwrap(await (await api()).submitOnboardingAction(await signatureForm(input)));
  const b = await backend();
  const { scope, fleet } = onboardingFleet(b, ["PENDING"]);
  assertEditable(fleet, "AGREEMENT");
  const before = ONBOARDING_STEPS.slice(0, ONBOARDING_STEPS.indexOf("AGREEMENT"));
  const missing = before.filter((s) => !fleet.onboarding.completedSteps.includes(s));
  if (missing.length)
    throw new ServiceError("CONFLICT", `Finish ${missing.join(", ")} first`, "steps");

  const self = input.signatoryType === "SELF";
  const name = self
    ? `${fleet.manager.firstName} ${fleet.manager.lastName}`
    : requireText(input.signatoryName, "signatoryName", 120);
  const role = requireText(input.signatoryRole, "signatoryRole", 60);
  let signatureUrl: string | undefined;
  if (input.method === "DRAWN") {
    if (!input.drawing?.startsWith("data:image/png")) fail("signature", "Draw your signature");
    signatureUrl = input.drawing;
  } else {
    if (!input.file) return fail("signature", "Upload your signature");
    const error = validateUpload(input.file);
    if (error) fail("signature", error);
    if (!IMAGE_ONLY.includes(input.file.mimeType)) fail("signature", "fileType");
    signatureUrl = input.file.previewUrl;
  }
  if (input.stamp) {
    const error = validateUpload(input.stamp);
    if (error || !IMAGE_ONLY.includes(input.stamp.mimeType)) fail("stamp", error ?? "fileType");
  }
  if (!input.accept) fail("accept", "The agreement must be accepted");

  const at = nowIso();
  const completedSteps: OnboardingStep[] = [...ONBOARDING_STEPS.slice(0, -1)];
  const updated = b.db.fleets.update(fleet.id, {
    accountStatus: "SUBMITTED",
    onboarding: { ...fleet.onboarding, completedSteps, step: "STATUS", submittedAt: at },
    agreement: {
      ...fleet.agreement,
      status: "PARTY_SIGNED",
      signatureMethod: input.method,
      signatoryType: input.signatoryType,
      signatory: { name, role },
      signedAt: at,
      signatureUrl,
      stampUrl: input.stamp?.previewUrl,
    },
    statusHistory: [...fleet.statusHistory, { status: "SUBMITTED", at, by: fleet.id }],
  });
  logActivity(b, scope, {
    action: "AGREEMENT_SIGNED",
    targetType: "ACCOUNT",
    targetId: fleet.id,
    after: { version: fleet.agreement.version, method: input.method },
  });
  logActivity(b, scope, {
    action: "ONBOARDING_SUBMITTED",
    targetType: "ACCOUNT",
    targetId: fleet.id,
    before: { status: "PENDING" },
    after: { status: "SUBMITTED" },
  });
  persistFleet(b, fleet.id);
  return view(b, updated);
}

/**
 * After a rejection: once every document DeliGo named has a new copy, send
 * the onboarding again → SUBMITTED. // API: POST /fleet/onboarding/resubmit (❌)
 */
export async function resubmit(): Promise<OnboardingView> {
  const b = await backend();
  const { scope, fleet } = onboardingFleet(b, ["REJECTED"]);
  const rejection = fleet.onboarding.rejection;
  const docs = companyDocs(b, fleet.id);
  const stillRejected = docs.filter((d) => d.status === "REJECTED");
  const unreplaced = (rejection?.documentIds ?? []).filter((id) => docs.some((d) => d.id === id));
  if (stillRejected.length || unreplaced.length)
    throw new ServiceError("CONFLICT", "Replace the rejected documents first", "documents", {
      count: Math.max(stillRejected.length, unreplaced.length),
    });
  const at = nowIso();
  const updated = b.db.fleets.update(fleet.id, {
    accountStatus: "SUBMITTED",
    onboarding: { ...fleet.onboarding, rejection: undefined, submittedAt: at, step: "STATUS" },
    agreement: { ...fleet.agreement, status: "PARTY_SIGNED" },
    statusHistory: [...fleet.statusHistory, { status: "SUBMITTED", at, by: fleet.id }],
  });
  logActivity(b, scope, {
    action: "ONBOARDING_SUBMITTED",
    targetType: "ACCOUNT",
    targetId: fleet.id,
    before: { status: "REJECTED" },
    after: { status: "SUBMITTED" },
  });
  persistFleet(b, fleet.id);
  return view(b, updated);
}

/** The signature as a file (a drawing is a PNG data URL) for the real submit. */
async function signatureForm(input: SignInput): Promise<FormData> {
  const form = new FormData();
  form.append("accept", String(input.accept));
  const source = input.method === "DRAWN" ? input.drawing : input.file?.previewUrl;
  if (source) {
    const blob = await (await fetch(source)).blob();
    const ext = blob.type === "image/jpeg" ? "jpg" : "png";
    form.append(
      "signature",
      new File([blob], `signature.${ext}`, { type: blob.type || "image/png" }),
    );
  }
  return form;
}

// ── Demo: DeliGo's decision ─────────────────────────────────────────────
const DEMO_REJECTION =
  "A certidão permanente enviada está desatualizada (mais de 3 meses). Envie uma certidão recente.";

/**
 * Demo only (not part of the fleet API — DeliGo decides in the admin):
 * approve or reject a SUBMITTED onboarding so both outcomes can be shown.
 * Reject names the company certificate and the Documents step.
 */
export async function demoDecide(
  decision: "APPROVE" | "REJECT",
  reason = DEMO_REJECTION,
): Promise<OnboardingView> {
  const b = await backend();
  const { fleet } = onboardingFleet(b, ["SUBMITTED"]);
  const at = nowIso();
  const docs = companyDocs(b, fleet.id);
  if (decision === "APPROVE") {
    for (const d of docs.filter((x) => x.status === "PENDING"))
      b.db.documents.update(d.id, {
        status: "APPROVED",
        history: [...d.history, { status: "APPROVED", at, by: "DELIGO" }],
      });
    b.db.fleets.update(fleet.id, {
      accountStatus: "APPROVED",
      onboarding: { ...fleet.onboarding, completedSteps: [...ONBOARDING_STEPS] },
      agreement: { ...fleet.agreement, status: "SIGNED" },
      lockedFields: ["legalName", "nif", "licenceNumber", "iban"],
      statusHistory: [...fleet.statusHistory, { status: "APPROVED", at, by: "DELIGO" }],
    });
  } else {
    const target = docs.find((d) => d.type === "COMPANY_CERTIFICATE");
    if (target)
      b.db.documents.update(target.id, {
        status: "REJECTED",
        rejectionReason: reason,
        history: [...target.history, { status: "REJECTED", at, by: "DELIGO", reason }],
      });
    b.db.fleets.update(fleet.id, {
      accountStatus: "REJECTED",
      onboarding: {
        ...fleet.onboarding,
        rejection: {
          reason,
          steps: ["DOCUMENTS"],
          documentIds: target ? [target.id] : [],
          at,
        },
      },
      agreement: { ...fleet.agreement, status: "REJECTED" },
      statusHistory: [...fleet.statusHistory, { status: "REJECTED", at, by: "DELIGO", reason }],
    });
  }
  persistFleet(b, fleet.id);
  return view(b, b.db.fleets.require(fleet.id));
}
