import type { CredentialStatus, ISODate, ListParams, StatusChange } from "./common";
import type { DocumentSummary } from "./document";

/** Ride category the vehicle can serve (also the customer's ride type). */
export type RideCategory = "ECONOMY" | "COMFORT" | "PREMIUM";

/** Body type, from the backend's VehicleType enum. */
export type VehicleType = "SUV" | "Sedan" | "Hatchback" | "Micro" | "Motorcycle" | "PickupTruck";

/** Colour keys — the label is translated (`vehicles.colour.<key>`). */
export type VehicleColour =
  "BLACK" | "WHITE" | "GREY" | "SILVER" | "BLUE" | "RED" | "GREEN" | "BEIGE";

/** DeliGo's decision. */
export type VehicleApproval = "PENDING_REVIEW" | "APPROVED" | "REJECTED" | "SUSPENDED";
/** Fleet sets ACTIVE/INACTIVE; SUSPENDED is DeliGo's. */
export type VehicleOperational = "ACTIVE" | "INACTIVE" | "SUSPENDED";

export type VehicleAssignment = { driverId: string; from: ISODate; to?: ISODate };

export type Vehicle = {
  id: string;
  fleetId: string;
  /** Portuguese plate, e.g. "AA-12-BB". */
  plate: string;
  make: string;
  model: string;
  year: number;
  colour: VehicleColour;
  type: VehicleType;
  category: RideCategory;
  seats: number;
  electric: boolean;
  insurance: { policyNo: string; insurer: string; expiresAt: ISODate; status: CredentialStatus };
  /** IPO — periodic technical inspection. */
  inspection: { expiresAt: ISODate; status: CredentialStatus };
  approval: VehicleApproval;
  operational: VehicleOperational;
  driverId?: string;
  /** Newest first; the open one (no `to`) is the current driver. */
  assignmentHistory: VehicleAssignment[];
  registeredAt: ISODate;
  documents: DocumentSummary[];
  statusHistory: StatusChange<VehicleApproval | VehicleOperational>[];
};

export type VehicleListParams = ListParams & {
  category?: RideCategory[];
  approval?: VehicleApproval[];
  operational?: VehicleOperational[];
  driverId?: string;
  hasDriver?: boolean;
  /** Insurance or inspection ending within N days or already ended. */
  expiringWithinDays?: number;
};

export type VehicleListItem = Vehicle & {
  driverName?: string;
  /** Days until the nearer of insurance and inspection ends; negative once it has. */
  daysToExpiry: number;
};
