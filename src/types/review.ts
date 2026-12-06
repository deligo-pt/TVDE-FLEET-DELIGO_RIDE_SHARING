import type { DateRange, ISODate, ListParams } from "./common";

/** A customer's rating of a fleet driver after a completed ride. Read-only for the fleet. */
export type Review = {
  id: string;
  fleetId: string;
  rideId: string;
  driverId: string;
  stars: 1 | 2 | 3 | 4 | 5;
  /** Kept in the customer's language. */
  comment?: string;
  createdAt: ISODate;
};

export type ReviewListParams = ListParams & DateRange & { driverId?: string; stars?: number[] };
