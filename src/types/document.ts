import type { DateRange, ISODate, ListParams } from "./common";

export type DocumentOwnerType = "FLEET" | "DRIVER" | "VEHICLE";

/**
 * Portuguese TVDE paperwork (proposals to confirm with compliance, doc D6).
 * Driver: carta de condução, certificado TVDE, CC / autorização de residência,
 * registo criminal, NIF, IBAN. Vehicle: seguro, IPO, DUA. Fleet (doc §5.3):
 * manager photo, ID front/back, certidão permanente, proof of address,
 * início de atividade (= NIF proof), IBAN proof, TVDE operator licence.
 * Names match the admin where the admin has them.
 */
export type DocumentType =
  | "DRIVING_LICENCE"
  | "TVDE_CERTIFICATE"
  | "ID_CARD"
  | "RESIDENCE_PERMIT"
  | "CRIMINAL_RECORD"
  | "NIF_PROOF"
  | "IBAN_PROOF"
  | "INSURANCE"
  | "INSPECTION"
  | "VEHICLE_REGISTRATION"
  | "COMPANY_CERTIFICATE"
  | "MANAGER_PHOTO"
  | "ID_FRONT"
  | "ID_BACK"
  | "PROOF_OF_ADDRESS"
  | "TVDE_OPERATOR_LICENCE";

export type DocumentStatus = "PENDING" | "APPROVED" | "REJECTED" | "EXPIRED";

/** One step in a document's life: sent by the fleet, reviewed by DeliGo. */
export type DocumentEvent = {
  status: DocumentStatus | "SUBMITTED" | "REPLACED";
  at: ISODate;
  /** `DELIGO` for reviews (the fleet never sees which admin), the fleet ID for uploads. */
  by: string;
  reason?: string;
};

export type ComplianceDocument = {
  id: string;
  ownerType: DocumentOwnerType;
  ownerId: string;
  /** Always the owner's fleet — the scope every query filters by (§D.2). */
  fleetId: string;
  type: DocumentType;
  /** Placeholder preview (the prototype has no real uploads). */
  fileUrl: string;
  fileName: string;
  fileKind: "image" | "pdf";
  submittedAt: ISODate;
  expiresAt?: ISODate;
  status: DocumentStatus;
  /** DeliGo's reason when rejected — the fleet sees it and replaces the file. */
  rejectionReason?: string;
  history: DocumentEvent[];
};

/** Short form kept on drivers, vehicles and the fleet (full records live in Documents). */
export type DocumentSummary = Pick<ComplianceDocument, "id" | "type" | "status" | "expiresAt">;

export type DocumentListItem = ComplianceDocument & { ownerName: string };

export type DocumentListParams = ListParams &
  DateRange & {
    status?: DocumentStatus[];
    ownerType?: DocumentOwnerType[];
    type?: DocumentType[];
    ownerId?: string;
    /** Documents ending within N days or already ended (expiring view). */
    expiringWithinDays?: number;
  };
