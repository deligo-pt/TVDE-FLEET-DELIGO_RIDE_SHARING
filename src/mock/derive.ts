import type { ISODate } from "@/types/common";
import type { DocumentStatus, DocumentType } from "@/types/document";
import type { Requirement } from "@/types/driver";
import type { RideCategory } from "@/types/vehicle";

/**
 * Rules shared by generators and services (what a backend would own). Pure
 * functions — `nowMs` is passed in. Same rules as the admin's derive.ts.
 */

export { EXPIRY_WARNING_DAYS, credentialStatus } from "@/lib/expiry";

/** A document past its expiry date counts as EXPIRED whatever its review said. */
export function effectiveDocumentStatus(
  status: DocumentStatus,
  expiresAt: ISODate | undefined,
  nowMs: number,
): DocumentStatus {
  if (status === "APPROVED" && expiresAt && Date.parse(expiresAt) < nowMs) return "EXPIRED";
  return status;
}

/** Mandatory documents per owner (admin §6/§8 proposals, doc D6). */
export const MANDATORY_DRIVER_DOCS: readonly (DocumentType | readonly DocumentType[])[] = [
  "DRIVING_LICENCE",
  "TVDE_CERTIFICATE",
  ["ID_CARD", "RESIDENCE_PERMIT"],
  "CRIMINAL_RECORD",
  "NIF_PROOF",
  "IBAN_PROOF",
];
export const MANDATORY_VEHICLE_DOCS: readonly DocumentType[] = [
  "INSURANCE",
  "INSPECTION",
  "VEHICLE_REGISTRATION",
];
/** Doc §5.3: the admin's three plus the TVDE operator licence. */
export const MANDATORY_FLEET_DOCS: readonly DocumentType[] = [
  "COMPANY_CERTIFICATE",
  "NIF_PROOF",
  "IBAN_PROOF",
  "TVDE_OPERATOR_LICENCE",
];

type DocLike = { id: string; type: DocumentType; status: DocumentStatus; expiresAt?: ISODate };

/**
 * Per mandatory document: OK when a valid approved copy exists, otherwise the
 * most useful reason it isn't (pending, rejected, expired, never sent).
 */
export function documentRequirements(
  docs: readonly DocLike[],
  mandatory: readonly (DocumentType | readonly DocumentType[])[],
  nowMs: number,
): Requirement[] {
  const rank: Record<Requirement["state"], number> = {
    OK: 4,
    PENDING: 3,
    REJECTED: 2,
    EXPIRED: 1,
    MISSING: 0,
  };
  return mandatory.map((need) => {
    const options = typeof need === "string" ? [need] : [...need];
    let best: Requirement = { options, state: "MISSING" };
    for (const d of docs) {
      if (!options.includes(d.type)) continue;
      const state = effectiveDocumentStatus(d.status, d.expiresAt, nowMs);
      const mapped: Requirement["state"] = state === "APPROVED" ? "OK" : state;
      if (rank[mapped] > rank[best.state]) best = { options, state: mapped, documentId: d.id };
    }
    return best;
  });
}

export const isEligible = (
  docs: readonly DocLike[],
  mandatory: readonly (DocumentType | readonly DocumentType[])[],
  nowMs: number,
) => documentRequirements(docs, mandatory, nowMs).every((r) => r.state === "OK");

/** DeliGo's commission on the fare before VAT, per category (doc Q2 default: one % per category). */
export const COMMISSION_RATE: Record<RideCategory, number> = {
  ECONOMY: 0.2,
  COMFORT: 0.2,
  PREMIUM: 0.18,
};

/** Commission and fleet earning of a completed ride, from its fare before VAT. */
export function splitFare(fareNetCents: number, category: RideCategory) {
  const commissionCents = Math.round(fareNetCents * COMMISSION_RATE[category]);
  return { commissionCents, fleetEarningCents: fareNetCents - commissionCents };
}
