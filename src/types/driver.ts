import type {
  AccountStatus,
  Address,
  BankDetails,
  CredentialStatus,
  GeoPoint,
  ISODate,
  ListParams,
  StatusChange,
} from "./common";
import type { DocumentSummary, DocumentType } from "./document";
import type { RideStatus } from "./ride";

/** Same values as the admin (doc §8). DeliGo approves; the fleet submits. */
export type DriverVerification =
  "NOT_SUBMITTED" | "PENDING_DOCS" | "UNDER_REVIEW" | "APPROVED" | "REJECTED" | "SUSPENDED";

/**
 * Driving licence or TVDE certificate: number + expiry, status derived from
 * the date. A driver the fleet has just added (P8) has none yet: number and
 * expiry are "" and the status is MISSING until the profile is filled (P9).
 */
export type DriverCredential = {
  number: string;
  expiresAt: ISODate;
  status: CredentialStatus;
};

export type Gender = "MALE" | "FEMALE" | "OTHER";

/** Non-EU drivers (doc §7.3 "Legal status"). */
export type ResidencePermit = {
  type: "TEMPORARY" | "PERMANENT" | "EU_FAMILY" | "CPLP";
  number: string;
  expiresAt: ISODate;
};

export type Driver = {
  id: string;
  fleetId: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  photoUrl: string;
  joinedAt: ISODate;
  personal: {
    dob: ISODate;
    gender: Gender;
    /** ISO country code, e.g. "PT", "BR". */
    nationality: string;
    nif: string;
    address: Address;
  };
  legal?: ResidencePermit;
  licence: DriverCredential;
  tvde: DriverCredential;
  criminalRecord: { has: boolean; issuedAt?: ISODate; expiresAt?: ISODate };
  availability: {
    preferredZoneIds: string[];
    preferredHours: "MORNING" | "DAY" | "EVENING" | "NIGHT" | "FLEXIBLE";
  };
  bank: BankDetails;
  verification: DriverVerification;
  accountStatus: AccountStatus;
  /** Set when the fleet deactivated the driver (with its reason). */
  deactivation?: { reason: string; at: ISODate };
  /** Set when DeliGo suspended the driver — read-only for the fleet. */
  suspension?: { reason: string; at: ISODate };
  vehicleId?: string;
  online: boolean;
  /** Last known position while online (live map). */
  location?: GeoPoint & { at: ISODate };
  /** 1.0–5.0, one decimal; 0 before the first rated ride. Computed from reviews. */
  rating: number;
  /** Computed from rides. */
  counts: { completed: number; cancelled: number };
  /** Status of the ride they are on now, if any. Computed from rides. */
  currentRideStatus?: RideStatus;
  /** False when a mandatory document is missing, rejected or expired (doc §7.3). Computed. */
  eligible: boolean;
  documents: DocumentSummary[];
  statusHistory: StatusChange<DriverVerification | AccountStatus>[];
};

/**
 * The sidebar's status pages (doc §6) — preset filters on the drivers list:
 * - `pending`: verification NOT_SUBMITTED, PENDING_DOCS or UNDER_REVIEW
 * - `active`: verification APPROVED and account ACTIVE (= the dashboard's "active")
 * - `suspended`: account SUSPENDED or DEACTIVATED, or verification SUSPENDED
 * - `rejected`: verification REJECTED
 */
export type DriverView = "pending" | "active" | "suspended" | "rejected";

/**
 * Sort fields: `name`, `joinedAt`, `completed` (rides), `rating`, `expiry`
 * (the nearer of licence and TVDE certificate).
 */
export type DriverListParams = ListParams & {
  view?: DriverView;
  verification?: DriverVerification[];
  accountStatus?: AccountStatus[];
  online?: boolean;
  hasVehicle?: boolean;
  /**
   * Licence, TVDE certificate or another current document of the driver ending
   * within 30 days or already ended (same rule as `/documents?expiring=30`).
   */
  expiring?: boolean;
};

/**
 * A driver row with the names the screens show (joined like a backend would).
 * In lists and exports e-mail, phone, NIF, IBAN and document numbers come
 * back masked (doc §11); the detail page gets them in full.
 */
export type DriverListItem = Driver & { vehiclePlate?: string; vehicleLabel?: string };

/** Add driver (P8): the login only — the profile is completed on the driver page (P9). */
export type CreateDriverInput = {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  /** Send the login details by e-mail (simulated); otherwise the fleet hands them over. */
  sendEmail: boolean;
};

export type CreatedDriver = {
  driver: DriverListItem;
  /** Shown once, never stored in the activity log; the driver changes it at first sign-in. */
  temporaryPassword: string;
  emailSent: boolean;
};

export type RequirementState = "OK" | "PENDING" | "REJECTED" | "EXPIRED" | "MISSING";

/** One mandatory document (or a choice between alternatives, e.g. citizen card or residence permit). */
export type Requirement = {
  options: DocumentType[];
  state: RequirementState;
  documentId?: string;
};

/** Can the driver drive, and if not, what is missing (doc §7.3). */
export type Eligibility = { eligible: boolean; requirements: Requirement[] };
