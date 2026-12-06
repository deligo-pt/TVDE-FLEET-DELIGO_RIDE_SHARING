import type { Address, BankDetails, GeoPoint, ISODate, StatusChange } from "./common";
import type { DocumentSummary } from "./document";

/** Fleet account state (food portal `USER_STATUS`, doc §4.1). */
export type FleetAccountStatus = "PENDING" | "SUBMITTED" | "APPROVED" | "REJECTED" | "BLOCKED";

/** Onboarding steps 1–9 (doc §5.1). */
export type OnboardingStep =
  | "ACCOUNT"
  | "VERIFY_EMAIL"
  | "PERSONAL"
  | "BUSINESS"
  | "LOCATION"
  | "DOCUMENTS"
  | "BANK"
  | "AGREEMENT"
  | "STATUS";

export const ONBOARDING_STEPS: readonly OnboardingStep[] = [
  "ACCOUNT",
  "VERIFY_EMAIL",
  "PERSONAL",
  "BUSINESS",
  "LOCATION",
  "DOCUMENTS",
  "BANK",
  "AGREEMENT",
  "STATUS",
];

export type AgreementStatus = "PENDING" | "PARTY_SIGNED" | "SIGNED" | "REJECTED";

export type Agreement = {
  id: string;
  version: string;
  status: AgreementStatus;
  signatureMethod?: "DRAWN" | "UPLOADED";
  signatoryType?: "SELF" | "AUTHORIZED_REPRESENTATIVE";
  /** Name and role of who signed (the manager or a representative). */
  signatory?: { name: string; role: string };
  signedAt?: ISODate;
  /** The drawn (PNG data URL) or uploaded signature, and the optional company stamp. */
  signatureUrl?: string;
  stampUrl?: string;
  /** Placeholder until the backend generates the PDF. */
  pdfUrl: string;
  /** DeliGo published a newer version: the panel shows a banner until re-signed (doc §4.1). */
  needsResign: boolean;
};

/** A field the fleet can't edit itself once approved: it sends a change request (P20). */
export type LockedField = "legalName" | "nif" | "licenceNumber" | "iban";

export type PendingChange = {
  id: string;
  field: LockedField;
  from: string;
  to: string;
  requestedAt: ISODate;
  status: "PENDING" | "APPROVED" | "REJECTED";
  reason?: string;
};

export type Fleet = {
  id: string;
  accountStatus: FleetAccountStatus;
  onboarding: {
    /** The step to resume at. */
    step: OnboardingStep;
    completedSteps: OnboardingStep[];
    submittedAt?: ISODate;
    /** DeliGo's refusal: the reason, and the steps and documents to fix. */
    rejection?: { reason: string; steps: OnboardingStep[]; documentIds: string[]; at: ISODate };
  };
  /** Why DeliGo blocked the account (BLOCKED only). */
  block?: { reason: string; at: ISODate };
  manager: { firstName: string; lastName: string; email: string; phone: string; photoUrl: string };
  business: {
    legalName: string;
    commercialName?: string;
    /** Commercial registration (certidão permanente) access code / number. */
    licenceNumber: string;
    /** NIPC — company tax number, starts with 5. */
    nif: string;
    tvdeOperatorLicence: { number: string; expiresAt: ISODate };
  };
  location: Address & GeoPoint;
  bank: BankDetails;
  documents: DocumentSummary[];
  agreement: Agreement;
  lockedFields: LockedField[];
  pendingChanges: PendingChange[];
  createdAt: ISODate;
  statusHistory: StatusChange<FleetAccountStatus>[];
};
