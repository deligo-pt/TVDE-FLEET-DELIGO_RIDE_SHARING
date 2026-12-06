import type { BankDetails, Cents, DateRange, ISODate, ListParams } from "./common";

/**
 * Money between DeliGo, the fleet and its drivers (doc D4):
 * DeliGo settles each week with the fleet (Settlement); the fleet records what
 * it pays its drivers (DriverPayout). The panel never recalculates DeliGo's
 * amounts (admin §13).
 */

export type SettlementStatus = "PENDING" | "PROCESSING" | "COMPLETED" | "FAILED";

/** A credit (+) or deduction (−) DeliGo added, with its reason. */
export type SettlementAdjustment = {
  id: string;
  amountCents: Cents;
  reason: string;
  createdAt: ISODate;
};

/** A discrepancy the fleet flagged on the settlement or one of its rides (opens a support thread). */
export type SettlementDiscrepancy = {
  id: string;
  rideId?: string;
  note: string;
  threadId: string;
  status: "OPEN" | "RESOLVED";
  createdAt: ISODate;
};

export type Settlement = {
  id: string;
  fleetId: string;
  /** Monday 00:00 Lisbon. */
  periodFrom: ISODate;
  /** Next Monday 00:00 Lisbon (exclusive). */
  periodTo: ISODate;
  rideIds: string[];
  /** Fares before VAT of the completed rides. */
  grossCents: Cents;
  commissionCents: Cents;
  adjustments: SettlementAdjustment[];
  /** gross − commission + Σ adjustments. */
  netCents: Cents;
  status: SettlementStatus;
  /** SEPA reference of DeliGo's transfer once sent. */
  payoutRef?: string;
  paidAt?: ISODate;
  failureReason?: string;
  discrepancies: SettlementDiscrepancy[];
  createdAt: ISODate;
};

export type SettlementListParams = ListParams & DateRange & { status?: SettlementStatus[] };

export type DriverPayoutStatus = "PENDING" | "PROCESSING" | "PAID" | "REJECTED";
export type DriverPayoutMethod = "BANK_TRANSFER" | "CASH";

/** What the fleet paid one of its drivers (food portal `IPayout`). */
export type DriverPayout = {
  id: string;
  fleetId: string;
  driverId: string;
  amountCents: Cents;
  method: DriverPayoutMethod;
  status: DriverPayoutStatus;
  bankReference?: string;
  proofUrl?: string;
  remarks?: string;
  /** The driver's bank details when the payout was made. */
  bankSnapshot?: Pick<BankDetails, "holder" | "iban">;
  /** The work period it pays for. */
  period?: { from: ISODate; to: ISODate };
  createdAt: ISODate;
  updatedAt: ISODate;
};

export type DriverPayoutListParams = ListParams &
  DateRange & { status?: DriverPayoutStatus[]; method?: DriverPayoutMethod[]; driverId?: string };
