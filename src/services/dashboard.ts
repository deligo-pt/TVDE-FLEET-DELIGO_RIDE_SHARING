import type {
  AttentionItem,
  DashboardStats,
  TopDriver,
  TopDrivers,
  TrendPoint,
} from "@/types/dashboard";
import type { DateRange } from "@/types/common";
import type { Ride } from "@/types/ride";
import type { RideCategory } from "@/types/vehicle";
import { ACTIVE_RIDE_STATUSES } from "@/types/ride";
import { DAY, HOUR, lisbonParts, startOfLisbonDay } from "@/mock/clock";
import { inRange } from "@/mock/query";
import { backend, clone, fleetScope, ofFleet, type Backend, type Scope } from "./_shared";
import { currentDocuments, endsWithin } from "./documents";

/**
 * Dashboard — doc §7.2. Counted from the fleet's own rows only (fleetScope),
 * with the same filters as the lists the cards link to.
 */

/** Days ahead a document counts as "expiring" (doc §7.2, sidebar). */
export const EXPIRING_DAYS = 30;
/** A driver needs this many reviews in the period to rank as "best rated". */
export const MIN_REVIEWS_TO_RANK = 3;
const TOP = 5;

/** No period given: today (Lisbon). */
export function resolveRange(range: DateRange) {
  const nowMs = Date.now();
  const from = range.from ?? new Date(startOfLisbonDay(nowMs)).toISOString();
  const to = range.to ?? new Date(startOfLisbonDay(nowMs) + DAY - 1).toISOString();
  return { from, to };
}

/** When a ride counts for a period: completion / cancellation time, else booking. */
export const rideTime = (r: Ride) => r.completedAt ?? r.cancellation?.at ?? r.bookedAt;

const finished = (r: Ride) =>
  r.status === "COMPLETED" || r.status === "CANCELLED" || r.status === "EXPIRED";

/** The fleet's finished rides in the period (what /rides?range=… lists). */
function ridesIn(b: Backend, scope: Scope, from: string, to: string) {
  return ofFleet(b.db.rides.all(), scope).filter(
    (r) => finished(r) && inRange(rideTime(r), from, to),
  );
}

const isActiveDriver = (d: { verification: string; accountStatus: string }) =>
  d.verification === "APPROVED" && d.accountStatus === "ACTIVE";

const fleetEarnings = (rides: readonly Ride[]) =>
  rides.reduce((sum, r) => sum + (r.status === "COMPLETED" ? r.fleetEarningCents : 0), 0);

// API: GET /fleet/dashboard?from&to ❌
export async function getDashboardStats(range: DateRange): Promise<DashboardStats> {
  const b = await backend();
  const scope = fleetScope(b);
  const { db } = b;
  const { from, to } = resolveRange(range);
  // A period still running (today, last 7 days) is compared with the same
  // elapsed time before it — today until now vs yesterday until this hour.
  const elapsedEnd = Math.min(Date.parse(to), Date.now());
  const length = Math.max(0, elapsedEnd - Date.parse(from) + 1);
  const prevFrom = new Date(Date.parse(from) - length).toISOString();
  const prevTo = new Date(Date.parse(from) - 1).toISOString();

  const rides = ridesIn(b, scope, from, to);
  const previous = ridesIn(b, scope, prevFrom, prevTo);

  const busy = new Set(
    ofFleet(db.rides.all(), scope)
      .filter((r) => ACTIVE_RIDE_STATUSES.includes(r.status))
      .map((r) => r.driverId),
  );
  const active = ofFleet(db.drivers.all(), scope).filter(isActiveDriver);
  const online = active.filter((d) => d.online);
  const onRide = online.filter((d) => busy.has(d.id)).length;

  const reviews = ofFleet(db.reviews.all(), scope).filter((r) => inRange(r.createdAt, from, to));
  const stars = reviews.reduce((sum, r) => sum + r.stars, 0);

  const byCategory: Record<RideCategory, number> = { ECONOMY: 0, COMFORT: 0, PREMIUM: 0 };
  let electric = 0;
  const vehicles = ofFleet(db.vehicles.all(), scope).filter((v) => v.approval === "APPROVED");
  for (const v of vehicles) {
    byCategory[v.category]++;
    if (v.electric) electric++;
  }

  return {
    from,
    to,
    rides: {
      total: rides.length,
      completed: rides.filter((r) => r.status === "COMPLETED").length,
      cancelled: rides.filter((r) => r.status !== "COMPLETED").length,
      previousTotal: previous.length,
    },
    drivers: {
      active: active.length,
      online: online.length,
      onRide,
      free: online.length - onRide,
    },
    earnings: { fleetCents: fleetEarnings(rides), previousFleetCents: fleetEarnings(previous) },
    rating: {
      average: reviews.length ? Math.round((stars / reviews.length) * 100) / 100 : null,
      reviews: reviews.length,
    },
    vehicles: { byCategory, total: vehicles.length, electric },
  };
}

/**
 * Rides and fleet earnings per day — per hour when the period is two days or
 * less (today, yesterday). Buckets without rides are kept as zeros.
 * // API: GET /fleet/dashboard/trends?from&to ❌
 */
export async function getTrends(range: DateRange): Promise<TrendPoint[]> {
  const b = await backend();
  const scope = fleetScope(b);
  const { from, to } = resolveRange(range);
  const hourly = Date.parse(to) - Date.parse(from) <= 2 * DAY;
  const bucketOf = (ms: number) => {
    const { date, hour } = lisbonParts(ms);
    return hourly ? `${date}T${String(hour).padStart(2, "0")}` : date;
  };
  const points = new Map<string, TrendPoint>();
  for (let t = Date.parse(from); t <= Date.parse(to); t += hourly ? HOUR : DAY) {
    const key = bucketOf(t);
    if (!points.has(key))
      points.set(key, { bucket: key, completed: 0, cancelled: 0, earningsCents: 0 });
  }
  for (const r of ridesIn(b, scope, from, to)) {
    const p = points.get(bucketOf(Date.parse(rideTime(r))));
    if (!p) continue;
    if (r.status === "COMPLETED") {
      p.completed++;
      p.earningsCents += r.fleetEarningCents;
    } else p.cancelled++;
  }
  return [...points.values()].sort((x, y) => x.bucket.localeCompare(y.bucket));
}

/**
 * Best rated (at least MIN_REVIEWS_TO_RANK reviews in the period) and most
 * completed rides. // API: GET /fleet/dashboard/top-drivers?from&to ❌
 */
export async function getTopDrivers(range: DateRange): Promise<TopDrivers> {
  const b = await backend();
  const scope = fleetScope(b);
  const { db } = b;
  const { from, to } = resolveRange(range);
  const stats = new Map<
    string,
    { rides: number; earnings: number; stars: number; reviews: number }
  >();
  const entry = (id: string) => {
    let s = stats.get(id);
    if (!s) stats.set(id, (s = { rides: 0, earnings: 0, stars: 0, reviews: 0 }));
    return s;
  };
  for (const r of ridesIn(b, scope, from, to)) {
    if (r.status !== "COMPLETED") continue;
    const s = entry(r.driverId);
    s.rides++;
    s.earnings += r.fleetEarningCents;
  }
  for (const r of ofFleet(db.reviews.all(), scope)) {
    if (!inRange(r.createdAt, from, to)) continue;
    const s = entry(r.driverId);
    s.stars += r.stars;
    s.reviews++;
  }
  const rows: TopDriver[] = [];
  for (const [id, s] of stats) {
    const d = db.drivers.get(id);
    if (!d || d.fleetId !== scope.fleetId) continue;
    rows.push({
      id,
      name: `${d.firstName} ${d.lastName}`,
      photoUrl: d.photoUrl,
      rides: s.rides,
      rating: s.reviews ? Math.round((s.stars / s.reviews) * 100) / 100 : null,
      reviews: s.reviews,
      earningsCents: s.earnings,
    });
  }
  const bestRated = rows
    .filter((r) => r.rating !== null && r.reviews >= MIN_REVIEWS_TO_RANK)
    .sort((x, y) => y.rating! - x.rating! || y.reviews - x.reviews || x.name.localeCompare(y.name))
    .slice(0, TOP);
  const mostRides = rows
    .filter((r) => r.rides > 0)
    .sort(
      (x, y) =>
        y.rides - x.rides || y.earningsCents - x.earningsCents || x.name.localeCompare(y.name),
    )
    .slice(0, TOP);
  return clone({ bestRated, mostRides });
}

/**
 * What needs the fleet now (doc §7.2), most urgent first; zero counts are
 * left out. Also feeds the top bar's needs-attention chips. Not tied to the
 * period. // API: GET /fleet/dashboard/attention ❌
 */
export async function getAttention(): Promise<AttentionItem[]> {
  const b = await backend();
  const scope = fleetScope(b);
  const { db } = b;
  const nowMs = Date.now();
  const docs = currentDocuments(b, scope, nowMs);
  const settlements = ofFleet(db.settlements.all(), scope);
  const failed = settlements.filter((s) => s.status === "FAILED");
  const waiting = settlements.filter((s) => s.status === "PENDING");
  const amount = (list: typeof settlements) => list.reduce((sum, s) => sum + s.netCents, 0);

  const items: AttentionItem[] = [
    {
      kind: "SOS_OPEN",
      severity: "danger",
      count: ofFleet(db.sos.all(), scope).filter((a) => a.status === "OPEN").length,
      href: "/safety/alerts?status=OPEN",
    },
    {
      kind: "SETTLEMENT_FAILED",
      severity: "danger",
      count: failed.length,
      amountCents: amount(failed),
      href: "/settlements?status=FAILED",
    },
    {
      kind: "DOCUMENTS_EXPIRING",
      severity: "warning",
      count: docs.filter((d) => endsWithin(d, EXPIRING_DAYS, nowMs)).length,
      href: `/documents?expiring=${EXPIRING_DAYS}`,
    },
    {
      kind: "DOCUMENTS_REJECTED",
      severity: "warning",
      count: docs.filter((d) => d.status === "REJECTED").length,
      href: "/documents?status=REJECTED",
    },
    {
      kind: "SETTLEMENT_WAITING",
      severity: "info",
      count: waiting.length,
      amountCents: amount(waiting),
      href: "/settlements?status=PENDING",
    },
    {
      kind: "DRIVERS_UNDER_REVIEW",
      severity: "info",
      count: ofFleet(db.drivers.all(), scope).filter((d) => d.verification === "UNDER_REVIEW")
        .length,
      href: "/drivers?verification=UNDER_REVIEW",
    },
    {
      kind: "VEHICLES_PENDING",
      severity: "info",
      count: ofFleet(db.vehicles.all(), scope).filter((v) => v.approval === "PENDING_REVIEW")
        .length,
      href: "/vehicles?approval=PENDING_REVIEW",
    },
  ];
  return items.filter((i) => i.count > 0);
}
