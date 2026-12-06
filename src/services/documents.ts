import type { DateRange, Page } from "@/types/common";
import type {
  ComplianceDocument,
  DocumentListItem,
  DocumentListParams,
  DocumentOwnerType,
  DocumentType,
} from "@/types/document";
import type { Eligibility } from "@/types/driver";
import { ServiceError } from "@/lib/service-error";
import { DAY } from "@/mock/clock";
import {
  MANDATORY_DRIVER_DOCS,
  MANDATORY_FLEET_DOCS,
  MANDATORY_VEHICLE_DOCS,
  documentRequirements,
  effectiveDocumentStatus,
} from "@/mock/derive";
import { inRange, inSet, matchesQuery, paginate, sortRows } from "@/mock/query";
import { validateUpload } from "@/lib/validators";
import {
  backend,
  fleetScope,
  persistFleet,
  logActivity,
  nowIso,
  ofFleet,
  owned,
  type Backend,
  type Scope,
} from "./_shared";

/**
 * Compliance documents of the signed-in fleet: its own, its drivers' and its
 * vehicles' (doc §7.11). The fleet uploads and replaces; DeliGo reviews —
 * there is no approve/reject here. Also the P4 isolation test service.
 */

/** Which documents each owner type may hold. */
const TYPES_BY_OWNER: Record<DocumentOwnerType, readonly DocumentType[]> = {
  FLEET: [
    "MANAGER_PHOTO",
    "ID_FRONT",
    "ID_BACK",
    "COMPANY_CERTIFICATE",
    "PROOF_OF_ADDRESS",
    "NIF_PROOF",
    "IBAN_PROOF",
    "TVDE_OPERATOR_LICENCE",
  ],
  DRIVER: [
    "DRIVING_LICENCE",
    "TVDE_CERTIFICATE",
    "ID_CARD",
    "RESIDENCE_PERMIT",
    "CRIMINAL_RECORD",
    "NIF_PROOF",
    "IBAN_PROOF",
  ],
  VEHICLE: ["INSURANCE", "INSPECTION", "VEHICLE_REGISTRATION"],
};

/** Documents that must carry an expiry date. */
const EXPIRING_TYPES: readonly DocumentType[] = [
  "DRIVING_LICENCE",
  "TVDE_CERTIFICATE",
  "ID_CARD",
  "RESIDENCE_PERMIT",
  "CRIMINAL_RECORD",
  "INSURANCE",
  "INSPECTION",
  "COMPANY_CERTIFICATE",
  "TVDE_OPERATOR_LICENCE",
];

const MANDATORY = {
  FLEET: MANDATORY_FLEET_DOCS,
  DRIVER: MANDATORY_DRIVER_DOCS,
  VEHICLE: MANDATORY_VEHICLE_DOCS,
};

/** The owner's display name, and NOT_FOUND unless it belongs to this fleet. */
function ownerName(
  { db }: Backend,
  scope: Scope,
  ownerType: DocumentOwnerType,
  ownerId: string,
): string {
  if (ownerType === "FLEET") {
    if (ownerId !== scope.fleetId)
      throw new ServiceError("NOT_FOUND", `fleet ${ownerId} not found`);
    return (
      db.fleets.require(ownerId).business.commercialName ??
      db.fleets.require(ownerId).business.legalName
    );
  }
  if (ownerType === "DRIVER") {
    const d = owned(db.drivers.get(ownerId), scope, "driver", ownerId);
    return `${d.firstName} ${d.lastName}`;
  }
  const v = owned(db.vehicles.get(ownerId), scope, "vehicle", ownerId);
  return `${v.plate} · ${v.make} ${v.model}`;
}

/** Status as the fleet sees it today (an approved document past its date is EXPIRED). */
function present(backend: Backend, scope: Scope, doc: ComplianceDocument): DocumentListItem {
  const nowMs = Date.now();
  return {
    ...structuredClone(doc),
    status: effectiveDocumentStatus(doc.status, doc.expiresAt, nowMs),
    ownerName: ownerName(backend, scope, doc.ownerType, doc.ownerId),
  };
}

/** Documents still in force: a replaced one drops out of lists (its history stays on the new one's owner). */
export const isCurrent = (doc: ComplianceDocument) =>
  !doc.history.some((h) => h.status === "REPLACED");

/**
 * The `expiring=N` view (sidebar "Expiring documents", dashboard, top bar):
 * ends within N days or has already ended. One predicate, so every count
 * that links to the list equals the list's total.
 */
export const endsWithin = (
  doc: Pick<ComplianceDocument, "expiresAt">,
  days: number,
  nowMs: number,
) => doc.expiresAt !== undefined && Date.parse(doc.expiresAt) - nowMs < days * DAY;

/** The fleet's current documents with the status it sees today (dashboard counts). */
export function currentDocuments(b: Backend, scope: Scope, nowMs: number) {
  return ofFleet(b.db.documents.all(), scope)
    .filter(isCurrent)
    .map((d) => ({ ...d, status: effectiveDocumentStatus(d.status, d.expiresAt, nowMs) }));
}

// API: GET /fleet/documents ❌
export async function listDocuments(params: DocumentListParams): Promise<Page<DocumentListItem>> {
  const b = await backend();
  const scope = fleetScope(b);
  const nowMs = Date.now();
  const rows = ofFleet(b.db.documents.all(), scope)
    .filter(isCurrent)
    .map((d) => present(b, scope, d))
    .filter(
      (d) =>
        inSet(d.status, params.status) &&
        inSet(d.ownerType, params.ownerType) &&
        inSet(d.type, params.type) &&
        (!params.ownerId || d.ownerId === params.ownerId) &&
        inRange(d.submittedAt, params.from, params.to) &&
        (params.expiringWithinDays === undefined ||
          endsWithin(d, params.expiringWithinDays, nowMs)) &&
        matchesQuery(params.q, d.id, d.ownerName, d.ownerId, d.fileName),
    );
  const sorted = sortRows(
    rows,
    params.sort,
    {
      submittedAt: (d) => d.submittedAt,
      expiresAt: (d) => d.expiresAt,
      ownerName: (d) => d.ownerName,
      type: (d) => d.type,
      status: (d) => d.status,
    },
    "submittedAt:desc",
  );
  return paginate(sorted, params.page, params.pageSize);
}

// API: GET /fleet/documents/:id ❌
export async function getDocument(id: string): Promise<DocumentListItem> {
  const b = await backend();
  // Company documents are also readable during onboarding (step 6 preview).
  const scope = fleetScope(b, ["PENDING", "SUBMITTED", "REJECTED", "APPROVED"]);
  const doc = owned(b.db.documents.get(id), scope, "document", id);
  if (scope.status !== "APPROVED" && doc.ownerType !== "FLEET")
    throw new ServiceError("FORBIDDEN", `Not allowed while the account is ${scope.status}`);
  return present(b, scope, doc);
}

// API: GET /fleet/{drivers|vehicles}/:id/requirements ❌ (fleet: GET /fleet/requirements)
export async function getRequirements(
  ownerType: DocumentOwnerType,
  ownerId: string,
): Promise<Eligibility> {
  const b = await backend();
  const scope = fleetScope(
    b,
    ownerType === "FLEET" ? ["PENDING", "SUBMITTED", "REJECTED", "APPROVED"] : ["APPROVED"],
  );
  ownerName(b, scope, ownerType, ownerId); // NOT_FOUND for another fleet's owner
  const docs = ofFleet(b.db.documents.all(), scope).filter(
    (d) => d.ownerId === ownerId && isCurrent(d),
  );
  const requirements = documentRequirements(docs, MANDATORY[ownerType], Date.now());
  return { eligible: requirements.every((r) => r.state === "OK"), requirements };
}

export type UploadDocumentInput = {
  ownerType: DocumentOwnerType;
  ownerId: string;
  type: DocumentType;
  file: { name: string; size: number; mimeType: string; previewUrl?: string };
  expiresAt?: string;
};

/**
 * Upload a new document, or replace the current one of the same type (doc
 * §7.11). It goes to DeliGo as PENDING; the replaced one keeps its history.
 */
// API: POST /fleet/documents ❌ (multipart)
export async function uploadDocument(input: UploadDocumentInput): Promise<DocumentListItem> {
  const b = await backend();
  const scope = fleetScope(
    b,
    input.ownerType === "FLEET" ? ["PENDING", "REJECTED", "APPROVED"] : ["APPROVED"],
  );
  ownerName(b, scope, input.ownerType, input.ownerId);
  if (!TYPES_BY_OWNER[input.ownerType].includes(input.type)) {
    throw new ServiceError(
      "VALIDATION",
      `${input.type} is not a ${input.ownerType} document`,
      "type",
    );
  }
  const fileError = validateUpload(input.file);
  if (fileError) throw new ServiceError("VALIDATION", fileError, "file");
  if (EXPIRING_TYPES.includes(input.type)) {
    if (!input.expiresAt)
      throw new ServiceError("VALIDATION", "expiresAt is required", "expiresAt");
    if (Date.parse(input.expiresAt) <= Date.now()) {
      throw new ServiceError("VALIDATION", "The document has already expired", "expiresAt");
    }
  }

  const at = nowIso();
  const previous = ofFleet(b.db.documents.all(), scope).find(
    (d) => d.ownerId === input.ownerId && d.type === input.type && isCurrent(d),
  );
  if (previous) {
    b.db.documents.update(previous.id, (d) => ({
      ...d,
      history: [...d.history, { status: "REPLACED", at, by: scope.fleetId }],
    }));
  }
  const id = `DOC-${b.seq.document.take()}`;
  const pdf = input.file.mimeType === "application/pdf";
  const doc = b.db.documents.insert({
    id,
    ownerType: input.ownerType,
    ownerId: input.ownerId,
    fleetId: scope.fleetId,
    type: input.type,
    fileName: input.file.name,
    fileKind: pdf ? "pdf" : "image",
    fileUrl: pdf ? "" : (input.file.previewUrl ?? ""),
    submittedAt: at,
    expiresAt: input.expiresAt,
    status: "PENDING",
    history: [{ status: "SUBMITTED", at, by: scope.fleetId }],
  });
  b.db.ix.documentsByOwner.add(doc.ownerId, doc.id);
  if (input.ownerType === "FLEET") persistFleet(b, scope.fleetId);
  logActivity(b, scope, {
    action: previous ? "DOCUMENT_REPLACED" : "DOCUMENT_UPLOADED",
    targetType: "DOCUMENT",
    targetId: id,
    before: previous ? { documentId: previous.id, status: previous.status } : undefined,
    after: { type: input.type, ownerId: input.ownerId, status: "PENDING" },
  });
  return present(b, scope, doc);
}

/** Counts for the documents page tabs. */
// API: GET /fleet/documents/counts ❌
export async function getDocumentCounts(range: DateRange = {}) {
  const b = await backend();
  const scope = fleetScope(b);
  const nowMs = Date.now();
  const docs = ofFleet(b.db.documents.all(), scope)
    .filter(isCurrent)
    .filter((d) => inRange(d.submittedAt, range.from, range.to))
    .map((d) => ({ ...d, status: effectiveDocumentStatus(d.status, d.expiresAt, nowMs) }));
  return {
    all: docs.length,
    pending: docs.filter((d) => d.status === "PENDING").length,
    rejected: docs.filter((d) => d.status === "REJECTED").length,
    expired: docs.filter((d) => d.status === "EXPIRED").length,
    expiring: docs.filter(
      (d) => d.status === "APPROVED" && d.expiresAt && Date.parse(d.expiresAt) - nowMs < 30 * DAY,
    ).length,
  };
}
