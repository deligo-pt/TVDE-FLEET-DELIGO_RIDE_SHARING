import type { ComplianceDocument, DocumentStatus, DocumentType } from "@/types/document";
import type { FleetAccountStatus, OnboardingStep } from "@/types/fleet";
import type { OnboardingView } from "@/services/onboarding";
import { bankFromIban } from "@/lib/banks";
import { fleetStateFromApi, type ApiOnboardingStatus } from "./fleet-state";

/**
 * The real onboarding (6 Dec 2026): `GET /operator/onboarding/status` → the
 * `OnboardingView` the onboarding screens already draw. A plain module (no
 * `"use server"`), so `pnpm check:api` can test it offline.
 *
 * The API's steps are business, location, bank, documents and submit. The
 * prototype's "Personal details" has no API and is skipped (`API_FLOW_STEPS`);
 * account and e-mail are done by the time anyone signs in.
 */

/** Every field of the operator record the screens read (the API sends more). */
export type ApiOperator = ApiOnboardingStatus["operator"] & {
  id: string;
  nif: string | null;
  imtLicenceNumber: string | null;
  licenceExpiresAt: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  photoUrl: string | null;
  latitude: number | null;
  longitude: number | null;
  street: string | null;
  city: string | null;
  district: string | null;
  state: string | null;
  postalCode: string | null;
  country: string | null;
  accountHolderName: string | null;
  iban: string | null;
  signerType: string | null;
  signatureUrl: string | null;
  termsAcceptedAt: string | null;
  createdAt: string;
  documents?: unknown[];
};

export type ApiStatus = Omit<ApiOnboardingStatus, "operator"> & { operator: ApiOperator };

/** The steps of the real flow, in order (no PERSONAL). */
export const API_FLOW_STEPS: readonly OnboardingStep[] = [
  "ACCOUNT",
  "VERIFY_EMAIL",
  "BUSINESS",
  "LOCATION",
  "DOCUMENTS",
  "BANK",
  "AGREEMENT",
  "STATUS",
];

/** Steps a fleet fills in. */
const FORM_STEPS: readonly OnboardingStep[] = [
  "BUSINESS",
  "LOCATION",
  "DOCUMENTS",
  "BANK",
  "AGREEMENT",
];

/**
 * The documents the API asks for, by the panel's type: the field of
 * `PATCH /operator/onboarding/documents` that takes its URL. (The panel's
 * "NIF proof" has no API field and is not asked for.)
 */
export const API_DOCUMENT_FIELD: Partial<Record<DocumentType, string>> = {
  MANAGER_PHOTO: "photoUrl",
  ID_FRONT: "representativeIdFrontUrl",
  ID_BACK: "representativeIdBackUrl",
  COMPANY_CERTIFICATE: "companyRegistrationCertificateUrl",
  PROOF_OF_ADDRESS: "proofOfRegisteredAddressUrl",
  IBAN_PROOF: "ibanProofUrl",
  TVDE_OPERATOR_LICENCE: "imtLicenceCertificateUrl",
};

export const API_DOCUMENT_TYPES = Object.keys(API_DOCUMENT_FIELD) as DocumentType[];

const norm = (s: string) =>
  s
    .toUpperCase()
    .replace(/LICENSE/g, "LICENCE")
    .replace(/[^A-Z0-9]/g, "");

const text = (v: unknown) => (typeof v === "string" && v ? v : undefined);

/** One entry of `operator.documents`, read defensively (its shape isn't documented). */
type ReadDoc = {
  key: string;
  id: string;
  url: string;
  status: string;
  at: string;
  reason?: string;
};

function readDocs(list: unknown[] | undefined): ReadDoc[] {
  const out: ReadDoc[] = [];
  for (const raw of list ?? []) {
    if (!raw || typeof raw !== "object") continue;
    const d = raw as Record<string, unknown>;
    const type = text(d.type) ?? text(d.documentType) ?? text(d.kind) ?? text(d.field);
    const url = text(d.url) ?? text(d.fileUrl) ?? text(d.documentUrl) ?? text(d.secureUrl);
    if (!type || !url) continue;
    out.push({
      key: norm(type),
      id: text(d.id) ?? url,
      url,
      status: (text(d.status) ?? "PENDING").toUpperCase(),
      at: text(d.createdAt) ?? text(d.uploadedAt) ?? text(d.updatedAt) ?? "",
      reason: text(d.rejectionReason) ?? text(d.reviewNote) ?? text(d.reason),
    });
  }
  return out;
}

const DOC_STATUS: Record<string, DocumentStatus> = {
  APPROVED: "APPROVED",
  VERIFIED: "APPROVED",
  ACCEPTED: "APPROVED",
  REJECTED: "REJECTED",
  EXPIRED: "EXPIRED",
};

/** The current copy of one document type, or undefined when never sent. */
function documentFor(
  type: DocumentType,
  docs: ReadDoc[],
  operator: ApiOperator,
  fleetId: string,
): ComplianceDocument | undefined {
  const stem = norm((API_DOCUMENT_FIELD[type] ?? "").replace(/Url$/, ""));
  const match = docs
    .filter((d) => d.status !== "SUPERSEDED" && (d.key.includes(stem) || stem.includes(d.key)))
    .sort((a, b) => b.at.localeCompare(a.at))[0];
  const url = match?.url ?? (type === "MANAGER_PHOTO" ? text(operator.photoUrl) : undefined);
  if (!url) return undefined;
  const at = match?.at || operator.updatedAt;
  const status = DOC_STATUS[match?.status ?? ""] ?? "PENDING";
  return {
    id: match?.id ?? url,
    ownerType: "FLEET",
    ownerId: fleetId,
    fleetId,
    type,
    fileUrl: url,
    fileName: decodeURIComponent(url.split("/").pop() ?? type),
    fileKind: /\.pdf($|\?)/i.test(url) ? "pdf" : "image",
    submittedAt: at,
    status,
    rejectionReason: match?.reason,
    history: [{ status: "SUBMITTED", at, by: fleetId }],
  };
}

/** Which steps the API counts as done. */
function completedOf(status: ApiStatus): OnboardingStep[] {
  const c = status.completedSteps;
  const done: OnboardingStep[] = ["ACCOUNT", "VERIFY_EMAIL"];
  if (c.business) done.push("BUSINESS");
  if (c.location) done.push("LOCATION");
  if (c.documents) done.push("DOCUMENTS");
  if (c.bank) done.push("BANK");
  if (c.submitted) done.push("AGREEMENT");
  return done;
}

const firstUnfinished = (completed: readonly OnboardingStep[]) =>
  API_FLOW_STEPS.find((s) => !completed.includes(s)) ?? "STATUS";

/**
 * DRAFT: every step up to the first unfinished one (in order, like the
 * prototype). REJECTED: the API lets every part be changed and the
 * application be signed and sent again.
 */
function editableOf(account: FleetAccountStatus, completed: OnboardingStep[]): OnboardingStep[] {
  if (account === "REJECTED") return [...FORM_STEPS];
  if (account !== "PENDING") return [];
  const current = API_FLOW_STEPS.indexOf(firstUnfinished(completed));
  return FORM_STEPS.filter((s) => API_FLOW_STEPS.indexOf(s) <= current);
}

export function viewFromApi(
  status: ApiStatus,
  who: { fleetId: string; email: string; name: string },
): OnboardingView {
  const o = status.operator;
  const accountStatus = fleetStateFromApi(status);
  const completedSteps = completedOf(status);
  const docs = readDocs(o.documents);
  const iban = o.iban ?? "";
  const submittedAt = o.submittedAt ?? undefined;
  const history: OnboardingView["history"] = [
    { status: "PENDING", at: o.createdAt, by: who.fleetId },
  ];
  if (submittedAt) history.push({ status: "SUBMITTED", at: submittedAt, by: who.fleetId });
  if (o.reviewedAt && (accountStatus === "APPROVED" || accountStatus === "REJECTED"))
    history.push({
      status: accountStatus,
      at: o.reviewedAt,
      by: "DELIGO",
      reason: o.rejectionReason ?? undefined,
    });

  return {
    fleetId: who.fleetId,
    accountStatus,
    step: firstUnfinished(completedSteps),
    completedSteps,
    editableSteps: editableOf(accountStatus, completedSteps),
    email: who.email,
    emailCode: { resendAt: new Date(0).toISOString(), attemptsLeft: 5 },
    // No personal step in the API: the signer is the signed-in account.
    personal: { firstName: who.name, lastName: "", phone: o.contactPhone ?? "" },
    business: {
      legalName: o.legalCompanyName ?? "",
      commercialName: o.tradingName ?? "",
      licenceNumber: "",
      nif: o.nif ?? "",
      tvdeLicenceNumber: o.imtLicenceNumber ?? "",
      tvdeLicenceExpiresAt: o.licenceExpiresAt ?? "",
    },
    location: {
      street: o.street ?? "",
      city: o.city ?? "",
      district: o.district ?? "",
      postalCode: o.postalCode ?? "",
      country: o.country ?? "Portugal",
      pin:
        typeof o.latitude === "number" && typeof o.longitude === "number"
          ? { lat: o.latitude, lng: o.longitude }
          : undefined,
    },
    bank: { holder: o.accountHolderName ?? "", iban, bankName: (iban && bankFromIban(iban)) || "" },
    documents: API_DOCUMENT_TYPES.map((type) => ({
      type,
      needsExpiry: false,
      document: documentFor(type, docs, o, who.fleetId),
    })),
    agreement: {
      id: o.id.slice(0, 8).toUpperCase(),
      version: "—",
      status: completedSteps.includes("AGREEMENT")
        ? accountStatus === "APPROVED"
          ? "SIGNED"
          : accountStatus === "REJECTED"
            ? "REJECTED"
            : "PARTY_SIGNED"
        : "PENDING",
      signatoryType: o.signerType ? "SELF" : undefined,
      signatory: o.signerType ? { name: who.name, role: "" } : undefined,
      signedAt: o.termsAcceptedAt ?? submittedAt,
      signatureUrl: o.signatureUrl ?? undefined,
      pdfUrl: "",
      needsResign: false,
    },
    submittedAt,
    rejection:
      accountStatus === "REJECTED"
        ? {
            reason: o.rejectionReason ?? "",
            steps: [...FORM_STEPS],
            documentIds: [],
            at: o.reviewedAt ?? o.updatedAt,
          }
        : undefined,
    history,
  };
}

/** Documents still to send (or rejected), for the Documents step's check. */
export const missingDocuments = (view: OnboardingView) =>
  view.documents.filter((d) => !d.document || d.document.status === "REJECTED").length;
