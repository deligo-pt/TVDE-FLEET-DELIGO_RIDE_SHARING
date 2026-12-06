import type { City } from "@/types/common";
import type { FleetAccountStatus } from "@/types/fleet";

/**
 * Readable, prefixed IDs (fleet_plan.md §D) and the fleets the sample data
 * holds. Each fleet owns its own ID ranges, so records of two fleets can
 * never share an ID and every generator can work one fleet at a time.
 */

export type FleetSpec = {
  id: string;
  status: FleetAccountStatus;
  city: City;
  /** Offset of this fleet's driver/vehicle/ride/… ID ranges. */
  slot: number;
  drivers: number;
  vehicles: number;
  /** Target number of rides over the 13 settled weeks + this week. */
  rides: number;
  notifications: number;
  threads: number;
  activity: number;
  sos: number;
};

/**
 * FLT-301 is the demo fleet (doc §D "Sample data sizes"); FLT-302 exists only
 * to prove isolation; FLT-303…306 are one per onboarding/account state for the
 * login page (P5) and have no drivers.
 */
export const FLEETS: readonly FleetSpec[] = [
  {
    id: "FLT-301",
    status: "APPROVED",
    city: "LISBOA",
    slot: 0,
    drivers: 40,
    vehicles: 35,
    rides: 3000,
    notifications: 60,
    threads: 15,
    activity: 400,
    sos: 12,
  },
  {
    id: "FLT-302",
    status: "APPROVED",
    city: "PORTO",
    slot: 1,
    drivers: 8,
    vehicles: 6,
    rides: 400,
    notifications: 8,
    threads: 3,
    activity: 40,
    sos: 2,
  },
  {
    id: "FLT-303",
    status: "PENDING",
    city: "LISBOA",
    slot: 2,
    drivers: 0,
    vehicles: 0,
    rides: 0,
    notifications: 1,
    threads: 0,
    activity: 3,
    sos: 0,
  },
  {
    id: "FLT-304",
    status: "SUBMITTED",
    city: "PORTO",
    slot: 3,
    drivers: 0,
    vehicles: 0,
    rides: 0,
    notifications: 1,
    threads: 0,
    activity: 5,
    sos: 0,
  },
  {
    id: "FLT-305",
    status: "REJECTED",
    city: "FARO",
    slot: 4,
    drivers: 0,
    vehicles: 0,
    rides: 0,
    notifications: 2,
    threads: 1,
    activity: 6,
    sos: 0,
  },
  {
    id: "FLT-306",
    status: "BLOCKED",
    city: "LISBOA",
    slot: 5,
    drivers: 0,
    vehicles: 0,
    rides: 0,
    notifications: 2,
    threads: 1,
    activity: 8,
    sos: 0,
  },
];

export const DEMO_FLEET_ID = "FLT-301";
export const CONTROL_FLEET_ID = "FLT-302";

export const fleetSpec = (fleetId: string) => FLEETS.find((f) => f.id === fleetId);

/** Weekly settlements kept per approved fleet (the last one PENDING). */
export const SETTLED_WEEKS = 13;

// One range per fleet slot. Slot 0 → DRV-20400…, VEH-5000…, RIDE-880000…
export const driverId = (slot: number, i: number) => `DRV-${20400 + slot * 100 + i}`;
export const vehicleId = (slot: number, i: number) => `VEH-${5000 + slot * 100 + i}`;
export const rideId = (slot: number, i: number) => `RIDE-${880000 + slot * 10000 + i}`;
export const reviewId = (slot: number, i: number) => `RVW-${400000 + slot * 10000 + i}`;
/** Week 0 = the oldest settled week. */
export const settlementId = (slot: number, week: number) => `SET-${31000 + slot * 100 + week}`;
export const adjustmentId = (slot: number, i: number) => `ADJ-${slot * 1000 + i + 1000}`;
export const payoutId = (slot: number, i: number) => `FPO-${60000 + slot * 1000 + i}`;
export const sosId = (slot: number, i: number) => `SOS-${700 + slot * 100 + i}`;
export const notificationId = (slot: number, i: number) => `NTF-${2000 + slot * 1000 + i}`;
export const threadId = (slot: number, i: number) => `TCK-${8000 + slot * 100 + i}`;
export const messageId = (thread: string, i: number) => `${thread}-M${i + 1}`;
export const activityId = (slot: number, i: number) => `ACT-${100000 + slot * 10000 + i}`;
export const agreementId = (slot: number) => `AGR-${900 + slot}`;
export const zoneId = (i: number) => `ZON-${10 + i}`;

/** Documents: fleet 0–99, drivers 100–699, vehicles 700–999 inside each fleet's 1000. */
export const documentId = (slot: number, part: "FLEET" | "DRIVER" | "VEHICLE", i: number) =>
  `DOC-${80000 + slot * 1000 + (part === "FLEET" ? 0 : part === "DRIVER" ? 100 : 700) + i}`;

/** Records created during the demo start above every generated range. */
export const NEW_RECORD_BASE = {
  /** Fleets created by sign-up (P6): FLT-900 and up. */
  fleet: 900,
  driver: 21000,
  vehicle: 6000,
  document: 90000,
  payout: 69000,
  activity: 200000,
  notification: 9000,
  thread: 9000,
  sosNote: 1,
} as const;
