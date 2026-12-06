import type { Driver } from "@/types/driver";
import type { Fleet } from "@/types/fleet";
import type { Vehicle } from "@/types/vehicle";

/**
 * What the fake backend stores. Counts, ratings, eligibility and document
 * summaries are left out: services (P4) compute them from the rows at read
 * time, so they can never drift.
 */
export type FleetRecord = Omit<Fleet, "documents">;

export type DriverRecord = Omit<
  Driver,
  "rating" | "counts" | "currentRideStatus" | "eligible" | "documents"
>;

export type VehicleRecord = Omit<Vehicle, "documents">;
