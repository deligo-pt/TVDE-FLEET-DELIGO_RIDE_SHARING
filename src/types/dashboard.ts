import type { Cents, ISODate } from "./common";
import type { RideCategory } from "./vehicle";

/**
 * Dashboard (doc §7.2). Every number is counted from the same rows — and with
 * the same filter — as the list it links to, so a card and its list agree.
 */
export type DashboardStats = {
  from: ISODate;
  to: ISODate;
  rides: {
    /** Finished in the period: completed + cancelled + expired. */
    total: number;
    completed: number;
    cancelled: number;
    /** The same elapsed time just before the period (today until now vs yesterday until this hour). */
    previousTotal: number;
  };
  drivers: {
    /** Approved and active — the drivers who can take rides. */
    active: number;
    online: number;
    onRide: number;
    /** Online and not on a ride. */
    free: number;
  };
  earnings: { fleetCents: Cents; previousFleetCents: Cents };
  rating: { average: number | null; reviews: number };
  vehicles: {
    /** Approved vehicles by category. */
    byCategory: Record<RideCategory, number>;
    total: number;
    electric: number;
  };
};

export type TrendPoint = {
  /** "YYYY-MM-DD", or "YYYY-MM-DDTHH" for a period of two days or less. */
  bucket: string;
  completed: number;
  cancelled: number;
  earningsCents: Cents;
};

export type TopDriver = {
  id: string;
  name: string;
  photoUrl: string;
  rides: number;
  rating: number | null;
  reviews: number;
  earningsCents: Cents;
};

export type TopDrivers = { bestRated: TopDriver[]; mostRides: TopDriver[] };

export type AttentionKind =
  | "SOS_OPEN"
  | "SETTLEMENT_FAILED"
  | "DOCUMENTS_EXPIRING"
  | "DOCUMENTS_REJECTED"
  | "SETTLEMENT_WAITING"
  | "DRIVERS_UNDER_REVIEW"
  | "VEHICLES_PENDING";

export type AttentionItem = {
  kind: AttentionKind;
  severity: "danger" | "warning" | "info";
  count: number;
  /** Settlements: the amount involved. */
  amountCents?: Cents;
  /** The filtered list this count comes from. */
  href: string;
};
