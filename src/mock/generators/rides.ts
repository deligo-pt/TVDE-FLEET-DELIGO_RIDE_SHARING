import type { City, StatusChange } from "@/types/common";
import type { Review } from "@/types/review";
import type { CancellationReason, PaymentMethod, Ride, RideStatus } from "@/types/ride";
import type { DriverRecord, VehicleRecord } from "../records";
import { DAY, HOUR, iso, now, weekStart } from "../clock";
import { splitFare } from "../derive";
import { computeFare } from "../fare";
import { FLEETS, SETTLED_WEEKS, reviewId, rideId, settlementId, type FleetSpec } from "../ids";
import { SPOTS, haversineKm, placeAt } from "../places";
import { chance, faker, float, int, pick, weighted, withSeed } from "../seed";

const MINUTE_MS = 60_000;

export type RidesBundle = { rides: Ride[]; reviews: Review[] };

/** Start of the oldest settled week: rides begin there, so every week is whole. */
export function settlementWeeks(nowMs: number) {
  const current = weekStart(nowMs);
  // Lisbon weeks are 7 × 24 h except on DST weeks; weekStart() snaps each one.
  const starts = Array.from({ length: SETTLED_WEEKS + 1 }, (_, k) =>
    weekStart(current - (SETTLED_WEEKS - k) * 7 * DAY + 12 * HOUR),
  );
  return { starts, current };
}

/** Index of the settled week containing `ms`, or undefined for the current week. */
export function weekIndexOf(ms: number, starts: readonly number[]) {
  for (let w = 0; w < SETTLED_WEEKS; w++) if (ms >= starts[w]! && ms < starts[w + 1]!) return w;
  return undefined;
}

const PAYMENTS = [
  ["CARD", 40],
  ["MB_WAY", 25],
  ["APPLE_PAY", 12],
  ["GOOGLE_PAY", 8],
  ["WALLET", 5],
  ["CASH", 10],
] as const satisfies readonly (readonly [PaymentMethod, number])[];

/** Busier mornings and evenings (Lisbon hours, 0–23). */
const HOUR_WEIGHTS = [1, 1, 1, 1, 1, 2, 4, 8, 10, 7, 5, 5, 6, 6, 5, 5, 6, 8, 10, 9, 7, 6, 4, 2].map(
  (w, h) => [h, w] as const,
);

const CUSTOMER_CANCEL: readonly CancellationReason[] = [
  "CUSTOMER_CHANGED_MIND",
  "CUSTOMER_NO_SHOW",
  "DRIVER_TOO_FAR",
];
const DRIVER_CANCEL: readonly CancellationReason[] = [
  "DRIVER_REQUESTED",
  "VEHICLE_ISSUE",
  "SAFETY_CONCERN",
];

const COMMENTS_GOOD = [
  "Condutor muito simpático e pontual.",
  "Carro limpo e viagem tranquila.",
  "Excelente condução, recomendo.",
  "Very friendly driver, smooth ride.",
  "Ótima conversa e chegámos a horas.",
  "Clean car, helped with my luggage.",
];
const COMMENTS_BAD = [
  "Demorou muito a chegar.",
  "Condução um pouco brusca.",
  "O carro cheirava a tabaco.",
  "Driver took a longer route.",
  "Não ajudou com as malas.",
];

/** Rides for one driver/vehicle stint: [from, to). */
type Stint = { driver: DriverRecord; vehicle: VehicleRecord; from: number; to: number };

/** When the driver stopped being allowed to drive (suspension, deactivation, expired papers). */
function driverStop(d: DriverRecord, nowMs: number) {
  const stops = [nowMs, Date.parse(d.licence.expiresAt), Date.parse(d.tvde.expiresAt)];
  if (d.suspension) stops.push(Date.parse(d.suspension.at));
  if (d.deactivation) stops.push(Date.parse(d.deactivation.at));
  return Math.min(...stops);
}

function stintsFor(
  spec: FleetSpec,
  drivers: DriverRecord[],
  vehicles: VehicleRecord[],
  fromMs: number,
  nowMs: number,
): Stint[] {
  const byId = new Map(drivers.map((d) => [d.id, d]));
  const stints: Stint[] = [];
  for (const v of vehicles) {
    // Only vehicles DeliGo approved carry rides (§D consistency rule).
    if (v.fleetId !== spec.id || v.approval !== "APPROVED") continue;
    for (const a of v.assignmentHistory) {
      const d = byId.get(a.driverId);
      // Only drivers DeliGo approved at some point (now suspended/deactivated is fine).
      if (!d || !d.statusHistory.some((s) => s.status === "APPROVED")) continue;
      const approvedAt = Date.parse(d.statusHistory.find((s) => s.status === "APPROVED")!.at);
      const from = Math.max(fromMs, Date.parse(a.from), approvedAt, Date.parse(v.registeredAt));
      const to = Math.min(a.to ? Date.parse(a.to) : nowMs, driverStop(d, nowMs));
      if (to - from > DAY) stints.push({ driver: d, vehicle: v, from, to });
    }
  }
  return stints;
}

function customer() {
  return {
    firstName: faker.person.firstName(),
    lastInitial: faker.person.lastName().charAt(0).toUpperCase(),
  };
}

/** A ride between two spots of the fleet's city, priced with the fare formula. */
function trip(city: City, category: VehicleRecord["category"]) {
  const spots = SPOTS[city];
  const a = pick(spots);
  let b = pick(spots);
  while (b === a) b = pick(spots);
  const pickup = placeAt(a, city);
  const dropoff = placeAt(b, city);
  const distanceKm = Math.round(haversineKm(pickup, dropoff) * float(1.2, 1.45) * 10) / 10 + 0.5;
  const durationMin = Math.round(distanceKm * float(1.8, 3.2) + int(2, 6));
  const fare = computeFare({
    category,
    distanceKm,
    durationMin,
    waitingMin: chance(0.2) ? int(1, 5) : 0,
    surge: chance(0.15) ? Math.round(float(1.1, 1.6) * 10) / 10 : 1,
    airport: pickup.airport || dropoff.airport,
  });
  const { airport: _a, ...pickupPlace } = pickup;
  const { airport: _b, ...dropoffPlace } = dropoff;
  return { pickup: pickupPlace, dropoff: dropoffPlace, distanceKm, durationMin, fare };
}

/** A random moment in [from, to) shaped by the hour-of-day curve. */
function momentIn(from: number, to: number) {
  for (let tries = 0; tries < 6; tries++) {
    const t = from + float(0, 1) * (to - from);
    const hour = new Date(t + HOUR).getUTCHours(); // Lisbon ≈ UTC+0/+1: close enough for shaping
    const keep = (HOUR_WEIGHTS[hour]?.[1] ?? 5) / 10;
    if (float(0, 1) < keep) return Math.floor(t / MINUTE_MS) * MINUTE_MS;
  }
  return Math.floor((from + float(0, 1) * (to - from)) / MINUTE_MS) * MINUTE_MS;
}

function generateFleetRides(
  spec: FleetSpec,
  drivers: DriverRecord[],
  vehicles: VehicleRecord[],
  nowMs: number,
): RidesBundle {
  const { starts } = settlementWeeks(nowMs);
  const fromMs = starts[0]!;
  // History ends 30 min before "now" (the live rides below take over), so
  // today's dashboard isn't missing its last hours (P7).
  const stints = stintsFor(spec, drivers, vehicles, fromMs, nowMs - 30 * MINUTE_MS);
  const totalSpan = stints.reduce((n, s) => n + (s.to - s.from), 0);
  const rides: Ride[] = [];
  const reviews: Review[] = [];
  let n = 0;
  let r = 0;

  const push = (ride: Omit<Ride, "id" | "fleetId">) => {
    const id = rideId(spec.slot, n++);
    rides.push({ id, fleetId: spec.id, ...ride });
    return rides[rides.length - 1]!;
  };

  // History: completed and cancelled rides spread over each stint.
  for (const s of stints) {
    const count = Math.round((spec.rides * 0.985 * (s.to - s.from)) / totalSpan);
    for (let k = 0; k < count; k++) {
      const booked = momentIn(s.from, s.to);
      const t = trip(spec.city, s.vehicle.category);
      const accepted = booked + int(20, 180) * 1000;
      const arrived = accepted + int(3, 11) * MINUTE_MS;
      const started = arrived + int(1, 4) * MINUTE_MS;
      const completed = started + t.durationMin * MINUTE_MS;
      const cancelled = chance(0.1);
      const timeline: StatusChange<RideStatus>[] = [
        { status: "REQUESTED", at: iso(booked), by: "CUSTOMER" },
        { status: "ACCEPTED", at: iso(accepted), by: s.driver.id },
        { status: "DRIVER_ARRIVING", at: iso(accepted + 1000), by: "SYSTEM" },
      ];
      const base = {
        driverId: s.driver.id,
        vehicleId: s.vehicle.id,
        customer: customer(),
        pickup: t.pickup,
        dropoff: t.dropoff,
        bookedAt: iso(booked),
        rideType: s.vehicle.category,
        estimatedFareCents: Math.round(t.fare.total * float(0.92, 1.08)),
        fareBreakdown: (({ net: _n, ...b }) => b)(t.fare),
        paymentMethod: weighted<PaymentMethod>(PAYMENTS),
        distanceKm: t.distanceKm,
        durationMin: t.durationMin,
      };
      if (cancelled) {
        const byCustomer = chance(0.7);
        const afterArrival = chance(0.35);
        const at = afterArrival
          ? arrived + int(2, 6) * MINUTE_MS
          : accepted + int(1, 4) * MINUTE_MS;
        if (afterArrival)
          timeline.push({ status: "DRIVER_ARRIVED", at: iso(arrived), by: s.driver.id });
        const reason = byCustomer
          ? afterArrival
            ? "CUSTOMER_NO_SHOW"
            : pick(CUSTOMER_CANCEL)
          : pick(DRIVER_CANCEL);
        // A late customer cancel or no-show pays a fee; it goes to DeliGo here (completed rides only are settled).
        const feeCents = byCustomer && afterArrival ? 350 : 0;
        timeline.push({
          status: "CANCELLED",
          at: iso(at),
          by: byCustomer ? "CUSTOMER" : s.driver.id,
          reason,
        });
        push({
          ...base,
          finalFareCents: feeCents || undefined,
          commissionCents: 0,
          fleetEarningCents: 0,
          status: "CANCELLED",
          timeline,
          cancellation: { by: byCustomer ? "CUSTOMER" : "DRIVER", reason, feeCents, at: iso(at) },
          durationMin: 0,
        });
        continue;
      }
      timeline.push(
        { status: "DRIVER_ARRIVED", at: iso(arrived), by: s.driver.id },
        { status: "IN_PROGRESS", at: iso(started), by: s.driver.id },
        { status: "COMPLETED", at: iso(completed), by: s.driver.id },
      );
      const split = splitFare(t.fare.net, s.vehicle.category);
      const week = weekIndexOf(completed, starts);
      const ride = push({
        ...base,
        startedAt: iso(started),
        completedAt: iso(completed),
        finalFareCents: t.fare.total,
        commissionCents: split.commissionCents,
        fleetEarningCents: split.fleetEarningCents,
        status: "COMPLETED",
        timeline,
        settlementId: week === undefined ? undefined : settlementId(spec.slot, week),
      });
      // About half of completed rides get a review.
      if (chance(0.55)) {
        const stars = weighted<Review["stars"]>([
          [5, 62],
          [4, 24],
          [3, 8],
          [2, 4],
          [1, 2],
        ]);
        const id = reviewId(spec.slot, r++);
        ride.reviewId = id;
        reviews.push({
          id,
          fleetId: spec.id,
          rideId: ride.id,
          driverId: s.driver.id,
          stars,
          comment: chance(0.3) ? pick(stars >= 4 ? COMMENTS_GOOD : COMMENTS_BAD) : undefined,
          createdAt: iso(Math.min(nowMs, completed + int(2, 240) * MINUTE_MS)),
        });
      }
    }
  }

  // Now: online drivers on a ride (one EMERGENCY for the open SOS).
  const online = drivers.filter((d) => d.fleetId === spec.id && d.online && d.vehicleId);
  const vehicleById = new Map(vehicles.map((v) => [v.id, v]));
  const liveSteps: RideStatus[] = [
    "ACCEPTED",
    "DRIVER_ARRIVING",
    "DRIVER_ARRIVED",
    "IN_PROGRESS",
    "IN_PROGRESS",
    "IN_PROGRESS",
  ];
  online.forEach((d, k) => {
    const v = vehicleById.get(d.vehicleId!);
    if (!v || v.approval !== "APPROVED") return;
    const emergency = k === 0 && spec.sos > 0;
    if (!emergency && !chance(0.55)) return;
    const status: RideStatus = emergency ? "EMERGENCY" : pick(liveSteps);
    const t = trip(spec.city, v.category);
    const booked = nowMs - int(3, 25) * MINUTE_MS;
    const timeline: StatusChange<RideStatus>[] = [
      { status: "REQUESTED", at: iso(booked), by: "CUSTOMER" },
      { status: "ACCEPTED", at: iso(booked + 60_000), by: d.id },
    ];
    const order: RideStatus[] = ["DRIVER_ARRIVING", "DRIVER_ARRIVED", "IN_PROGRESS"];
    const reach =
      status === "EMERGENCY" ? 3 : status === "ACCEPTED" ? 0 : order.indexOf(status) + 1;
    order.slice(0, reach).forEach((st, j) =>
      timeline.push({
        status: st,
        at: iso(booked + (2 + j * 3) * 60_000),
        by: st === "DRIVER_ARRIVING" ? "SYSTEM" : d.id,
      }),
    );
    if (emergency)
      timeline.push({ status: "EMERGENCY", at: iso(nowMs - 4 * 60_000), by: d.id, reason: "SOS" });
    const started =
      reach >= 3 ? Date.parse(timeline[timeline.length - (emergency ? 2 : 1)]!.at) : undefined;
    push({
      driverId: d.id,
      vehicleId: v.id,
      customer: customer(),
      pickup: t.pickup,
      dropoff: t.dropoff,
      bookedAt: iso(booked),
      startedAt: started === undefined ? undefined : iso(started),
      rideType: v.category,
      estimatedFareCents: t.fare.total,
      fareBreakdown: (({ net: _n, ...b }) => b)(t.fare),
      paymentMethod: weighted<PaymentMethod>(PAYMENTS),
      commissionCents: 0,
      fleetEarningCents: 0,
      status,
      timeline,
      distanceKm: t.distanceKm,
      durationMin: t.durationMin,
      lastLocation: d.location,
    });
  });

  // Scheduled: booked ahead for approved, active drivers with a vehicle.
  const bookable = drivers.filter(
    (d) =>
      d.fleetId === spec.id &&
      d.verification === "APPROVED" &&
      d.accountStatus === "ACTIVE" &&
      d.vehicleId &&
      vehicleById.get(d.vehicleId)?.approval === "APPROVED",
  );
  const scheduled = Math.round(spec.rides * 0.005);
  for (let k = 0; k < scheduled && bookable.length; k++) {
    const d = pick(bookable);
    const v = vehicleById.get(d.vehicleId!)!;
    const t = trip(spec.city, v.category);
    const booked = nowMs - int(1, 72) * HOUR;
    const when = Math.floor((nowMs + int(2, 6 * 24) * HOUR) / (15 * MINUTE_MS)) * 15 * MINUTE_MS;
    push({
      driverId: d.id,
      vehicleId: v.id,
      customer: customer(),
      pickup: t.pickup,
      dropoff: t.dropoff,
      bookedAt: iso(booked),
      scheduledFor: iso(when),
      rideType: v.category,
      estimatedFareCents: t.fare.total,
      fareBreakdown: (({ net: _n, ...b }) => b)(t.fare),
      paymentMethod: weighted<PaymentMethod>(PAYMENTS),
      commissionCents: 0,
      fleetEarningCents: 0,
      status: "SCHEDULED",
      timeline: [{ status: "SCHEDULED", at: iso(booked), by: "CUSTOMER" }],
      distanceKm: t.distanceKm,
      durationMin: t.durationMin,
    });
  }

  // Newest first, like the lists.
  rides.sort((a, b) => Date.parse(b.bookedAt) - Date.parse(a.bookedAt));
  reviews.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  return { rides, reviews };
}

export function generateRides(input: {
  drivers: readonly DriverRecord[];
  vehicles: readonly VehicleRecord[];
}): RidesBundle {
  const nowMs = now();
  const bundle: RidesBundle = { rides: [], reviews: [] };
  for (const spec of FLEETS) {
    if (!spec.rides) continue;
    const part = withSeed(`rides-${spec.id}`, () =>
      generateFleetRides(
        spec,
        input.drivers.filter((d) => d.fleetId === spec.id),
        input.vehicles.filter((v) => v.fleetId === spec.id),
        nowMs,
      ),
    );
    bundle.rides.push(...part.rides);
    bundle.reviews.push(...part.reviews);
  }
  return bundle;
}
