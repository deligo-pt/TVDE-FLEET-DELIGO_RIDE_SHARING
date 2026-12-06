// Sample-data check (fleet_plan.md P3): prints totals per fleet and asserts
// the consistency rules of §D. Runs the TypeScript generators directly with
// Node's type stripping; a resolve hook maps "@/…" to src/ and adds ".ts".
//   pnpm check:data
// The sample services run in demo mode (real sign-in needs a Next server).
process.env.NEXT_PUBLIC_AUTH_SOURCE = "demo";
import "./lib/ts-loader.mjs";

const started = performance.now();
const { db } = await import("../src/mock/db.ts");
const { credentialStatus, splitFare } = await import("../src/mock/derive.ts");
const { FLEETS } = await import("../src/mock/ids.ts");
const { now } = await import("../src/mock/clock.ts");
const { mod97 } = await import("../src/mock/pt.ts");

const failures = [];
const check = (ok, message) => ok || failures.push(message);
const nowMs = now();

const tables = {
  fleets: db.fleets.all(),
  drivers: db.drivers.all(),
  vehicles: db.vehicles.all(),
  documents: db.documents.all(),
  rides: db.rides.all(),
  reviews: db.reviews.all(),
  settlements: db.settlements.all(),
  payouts: db.payouts.all(),
  sos: db.sos.all(),
  notifications: db.notifications.all(),
  threads: db.threads.all(),
  activity: db.activity.all(),
  zones: db.zones.all(),
};
const ms = Math.round(performance.now() - started);

// IDs are unique across every table (prefixes differ, so one set is enough).
const seen = new Set();
for (const [name, rows] of Object.entries(tables))
  for (const r of rows) {
    check(!seen.has(r.id), `${name}: duplicate id ${r.id}`);
    seen.add(r.id);
  }

const byId = (rows) => new Map(rows.map((r) => [r.id, r]));
const drivers = byId(tables.drivers);
const vehicles = byId(tables.vehicles);
const rides = byId(tables.rides);
const settlements = byId(tables.settlements);
const threads = byId(tables.threads);
const sameFleet = (rec, fleetId, what) =>
  check(
    rec?.fleetId === fleetId,
    `${what}: points to ${rec?.id ?? "nothing"} of another fleet / missing`,
  );

const validIban = (iban) => {
  const moved = iban.slice(4) + iban.slice(0, 4);
  const numeric = moved.replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55));
  return /^PT50\d{21}$/.test(iban) && mod97(numeric) === 1;
};

for (const f of tables.fleets)
  check(validIban(f.bank.iban), `${f.id}: invalid IBAN ${f.bank.iban}`);

// Drivers ↔ vehicles: same fleet, both sides agree, credentials derive from dates.
for (const d of tables.drivers) {
  check(validIban(d.bank.iban), `${d.id}: invalid IBAN`);
  check(
    d.licence.status === credentialStatus(d.licence.expiresAt, nowMs),
    `${d.id}: licence status not derived`,
  );
  check(
    d.tvde.status === credentialStatus(d.tvde.expiresAt, nowMs),
    `${d.id}: TVDE status not derived`,
  );
  if (d.vehicleId) {
    const v = vehicles.get(d.vehicleId);
    sameFleet(v, d.fleetId, `${d.id}.vehicleId`);
    check(v?.driverId === d.id, `${d.id}: vehicle ${d.vehicleId} doesn't point back`);
  }
  if (d.online)
    check(
      d.verification === "APPROVED" && d.accountStatus === "ACTIVE" && d.location,
      `${d.id}: online but can't drive`,
    );
}
for (const v of tables.vehicles) {
  check(
    v.insurance.status === credentialStatus(v.insurance.expiresAt, nowMs),
    `${v.id}: insurance status not derived`,
  );
  check(
    v.inspection.status === credentialStatus(v.inspection.expiresAt, nowMs),
    `${v.id}: inspection status not derived`,
  );
  if (v.driverId)
    check(
      drivers.get(v.driverId)?.vehicleId === v.id,
      `${v.id}: driver ${v.driverId} doesn't point back`,
    );
  for (const a of v.assignmentHistory)
    sameFleet(drivers.get(a.driverId), v.fleetId, `${v.id}.assignmentHistory`);
  check(
    v.assignmentHistory.filter((a) => !a.to).length <= 1,
    `${v.id}: more than one open assignment`,
  );
}
for (const doc of tables.documents) {
  const owner =
    doc.ownerType === "DRIVER"
      ? drivers.get(doc.ownerId)
      : doc.ownerType === "VEHICLE"
        ? vehicles.get(doc.ownerId)
        : { fleetId: doc.ownerId, id: doc.ownerId };
  sameFleet(owner, doc.fleetId, `${doc.id}.owner`);
  if (doc.status === "REJECTED") check(doc.rejectionReason, `${doc.id}: rejected without a reason`);
}

// Rides: the fleet's drivers in approved vehicles; money adds up.
for (const r of tables.rides) {
  const d = drivers.get(r.driverId);
  const v = vehicles.get(r.vehicleId);
  sameFleet(d, r.fleetId, `${r.id}.driverId`);
  sameFleet(v, r.fleetId, `${r.id}.vehicleId`);
  check(v?.approval === "APPROVED", `${r.id}: vehicle ${r.vehicleId} is ${v?.approval}`);
  check(
    v?.assignmentHistory.some((a) => a.driverId === r.driverId),
    `${r.id}: driver never had vehicle ${r.vehicleId}`,
  );
  const b = r.fareBreakdown;
  const lines =
    b.base + b.distance + b.time + b.waiting + b.booking + b.zone + b.surge - b.discount;
  check(lines + b.vat === b.total, `${r.id}: fare lines don't add up`);
  if (r.status === "COMPLETED") {
    check(r.finalFareCents === b.total, `${r.id}: final fare ≠ total`);
    const split = splitFare(b.total - b.vat, r.rideType);
    check(
      split.commissionCents === r.commissionCents &&
        split.fleetEarningCents === r.fleetEarningCents,
      `${r.id}: commission split wrong`,
    );
    check(r.completedAt && Date.parse(r.completedAt) <= nowMs, `${r.id}: completed in the future`);
  } else {
    check(
      r.commissionCents === 0 && r.fleetEarningCents === 0,
      `${r.id}: ${r.status} ride has earnings`,
    );
    check(!r.settlementId, `${r.id}: ${r.status} ride in a settlement`);
  }
  if (r.reviewId)
    check(
      tables.reviews.some((x) => x.id === r.reviewId && x.rideId === r.id),
      `${r.id}: review missing`,
    );
}
for (const rv of tables.reviews) {
  const r = rides.get(rv.rideId);
  check(
    r?.status === "COMPLETED" && r.driverId === rv.driverId && r.fleetId === rv.fleetId,
    `${rv.id}: review of a ride that isn't the driver's completed ride`,
  );
}

// Settlements sum their rides exactly; each settled ride is in exactly one.
const inSettlement = new Map();
for (const s of tables.settlements) {
  let gross = 0;
  let commission = 0;
  for (const id of s.rideIds) {
    const r = rides.get(id);
    sameFleet(r, s.fleetId, `${s.id}.rideIds`);
    check(r?.settlementId === s.id, `${s.id}: ride ${id} points to ${r?.settlementId}`);
    check(
      r &&
        Date.parse(r.completedAt) >= Date.parse(s.periodFrom) &&
        Date.parse(r.completedAt) < Date.parse(s.periodTo),
      `${s.id}: ride ${id} outside the week`,
    );
    check(!inSettlement.has(id), `${id}: in two settlements`);
    inSettlement.set(id, s.id);
    gross += r.fareBreakdown.total - r.fareBreakdown.vat;
    commission += r.commissionCents;
  }
  const adj = s.adjustments.reduce((n, a) => n + a.amountCents, 0);
  check(
    s.grossCents === gross && s.commissionCents === commission,
    `${s.id}: gross/commission ≠ its rides`,
  );
  check(s.netCents === gross - commission + adj, `${s.id}: net ≠ gross − commission + adjustments`);
  for (const x of s.discrepancies) {
    sameFleet(threads.get(x.threadId), s.fleetId, `${s.id}.discrepancy.threadId`);
    if (x.rideId)
      check(s.rideIds.includes(x.rideId), `${s.id}: flagged ride not in the settlement`);
  }
}
for (const r of tables.rides)
  if (r.settlementId)
    check(
      inSettlement.get(r.id) === r.settlementId,
      `${r.id}: settlementId ${r.settlementId} doesn't list it`,
    );
// Completed rides before the current week are all settled.
const weekStarts = tables.settlements.map((s) => Date.parse(s.periodTo));
const currentWeek = Math.max(...weekStarts);
for (const r of tables.rides)
  if (
    r.status === "COMPLETED" &&
    Date.parse(r.completedAt) < currentWeek &&
    Date.parse(r.completedAt) >=
      Math.min(...tables.settlements.map((s) => Date.parse(s.periodFrom)))
  )
    check(r.settlementId, `${r.id}: completed in a settled week but not settled`);

// Payouts never exceed what the driver earned.
const earned = new Map();
for (const r of tables.rides)
  if (r.status === "COMPLETED")
    earned.set(r.driverId, (earned.get(r.driverId) ?? 0) + r.fleetEarningCents);
const paid = new Map();
for (const p of tables.payouts) {
  sameFleet(drivers.get(p.driverId), p.fleetId, `${p.id}.driverId`);
  check(p.amountCents > 0, `${p.id}: amount ≤ 0`);
  if (p.method === "BANK_TRANSFER")
    check(p.bankSnapshot, `${p.id}: bank transfer without bank snapshot`);
  if (p.status !== "REJECTED") paid.set(p.driverId, (paid.get(p.driverId) ?? 0) + p.amountCents);
}
for (const [id, cents] of paid)
  check(cents <= (earned.get(id) ?? 0), `${id}: paid ${cents} > earned ${earned.get(id) ?? 0}`);

// Everything else points inside its own fleet.
for (const a of tables.sos) {
  sameFleet(drivers.get(a.driverId), a.fleetId, `${a.id}.driverId`);
  if (a.rideId)
    check(rides.get(a.rideId)?.driverId === a.driverId, `${a.id}: ride isn't the driver's`);
}
for (const t of tables.threads) {
  if (t.linked.settlementId)
    sameFleet(settlements.get(t.linked.settlementId), t.fleetId, `${t.id}.linked.settlementId`);
  if (t.linked.rideId) sameFleet(rides.get(t.linked.rideId), t.fleetId, `${t.id}.linked.rideId`);
  if (t.linked.driverId)
    sameFleet(drivers.get(t.linked.driverId), t.fleetId, `${t.id}.linked.driverId`);
  const last = t.messages.at(-1);
  if (t.status === "OPEN") check(last?.from === "FLEET", `${t.id}: OPEN but support spoke last`);
  if (t.status === "WAITING")
    check(last?.from === "SUPPORT", `${t.id}: WAITING but the fleet spoke last`);
}
for (const n of tables.notifications)
  check(Date.parse(n.createdAt) <= nowMs, `${n.id}: in the future`);
for (const e of tables.activity) check(Date.parse(e.at) <= nowMs, `${e.id}: in the future`);

// The demo sizes of fleet_plan.md §D.
const demo = "FLT-301";
const count = (rows, fleetId = demo) => rows.filter((r) => r.fleetId === fleetId).length;
const demoDrivers = tables.drivers.filter((d) => d.fleetId === demo);
const expiringDrivers = demoDrivers.filter(
  (d) => d.licence.status === "EXPIRING_SOON" || d.tvde.status === "EXPIRING_SOON",
).length;
const expiredDrivers = demoDrivers.filter(
  (d) => d.licence.status === "EXPIRED" || d.tvde.status === "EXPIRED",
).length;
const rejectedDriverDocs = tables.documents.filter(
  (d) => d.fleetId === demo && d.ownerType === "DRIVER" && d.status === "REJECTED",
).length;
const demoVehicles = tables.vehicles.filter((v) => v.fleetId === demo);
const expiringVehicles = demoVehicles.filter(
  (v) => v.insurance.status === "EXPIRING_SOON" || v.inspection.status === "EXPIRING_SOON",
).length;
const demoSettlements = tables.settlements
  .filter((s) => s.fleetId === demo)
  .sort((a, b) => a.periodFrom.localeCompare(b.periodFrom));
const near = (value, target, slack) => Math.abs(value - target) <= target * slack;

check(count(tables.drivers) === 40, `FLT-301 drivers ${count(tables.drivers)} ≠ 40`);
check(expiringDrivers === 8, `FLT-301 expiring drivers ${expiringDrivers} ≠ 8`);
check(expiredDrivers === 2, `FLT-301 expired drivers ${expiredDrivers} ≠ 2`);
check(rejectedDriverDocs === 3, `FLT-301 rejected driver docs ${rejectedDriverDocs} ≠ 3`);
check(count(tables.vehicles) === 35, `FLT-301 vehicles ${count(tables.vehicles)} ≠ 35`);
check(
  demoVehicles.filter((v) => v.approval === "PENDING_REVIEW").length === 2,
  "FLT-301: pending vehicles ≠ 2",
);
check(
  demoVehicles.filter((v) => v.approval === "REJECTED").length === 1,
  "FLT-301: rejected vehicles ≠ 1",
);
check(expiringVehicles >= 4, `FLT-301 expiring vehicles ${expiringVehicles} < 4`);
check(near(count(tables.rides), 3000, 0.08), `FLT-301 rides ${count(tables.rides)} not ≈ 3000`);
check(demoSettlements.length === 13, `FLT-301 settlements ${demoSettlements.length} ≠ 13`);
check(demoSettlements.at(-1)?.status === "PENDING", "FLT-301: last settlement isn't PENDING");
check(near(count(tables.payouts), 180, 0.2), `FLT-301 payouts ${count(tables.payouts)} not ≈ 180`);
check(
  count(tables.sos) === 12 &&
    tables.sos.filter((a) => a.fleetId === demo && a.status === "OPEN").length === 2,
  "FLT-301: SOS ≠ 12 with 2 open",
);
check(
  near(count(tables.reviews), 1500, 0.15),
  `FLT-301 reviews ${count(tables.reviews)} not ≈ 1500`,
);
check(
  near(count(tables.documents), 350, 0.1),
  `FLT-301 documents ${count(tables.documents)} not ≈ 350`,
);
check(
  count(tables.notifications) === 60,
  `FLT-301 notifications ${count(tables.notifications)} ≠ 60`,
);
check(count(tables.threads) === 15, `FLT-301 threads ${count(tables.threads)} ≠ 15`);
check(count(tables.activity) === 400, `FLT-301 activity ${count(tables.activity)} ≠ 400`);
check(
  count(tables.drivers, "FLT-302") === 8 && count(tables.vehicles, "FLT-302") === 6,
  "FLT-302: not 8 drivers / 6 vehicles",
);
check(
  near(count(tables.rides, "FLT-302"), 400, 0.1),
  `FLT-302 rides ${count(tables.rides, "FLT-302")} not ≈ 400`,
);
const states = new Set(tables.fleets.map((f) => f.accountStatus));
for (const s of ["PENDING", "SUBMITTED", "APPROVED", "REJECTED", "BLOCKED"])
  check(states.has(s), `no fleet in state ${s}`);

// Report.
const euros = (c) => `€${(c / 100).toLocaleString("pt-PT", { minimumFractionDigits: 2 })}`;
const rows = FLEETS.map((f) => {
  const fr = tables.rides.filter((r) => r.fleetId === f.id);
  const settled = tables.settlements.filter((s) => s.fleetId === f.id);
  return {
    fleet: f.id,
    status: tables.fleets.find((x) => x.id === f.id)?.accountStatus,
    drivers: count(tables.drivers, f.id),
    online: tables.drivers.filter((d) => d.fleetId === f.id && d.online).length,
    vehicles: count(tables.vehicles, f.id),
    docs: count(tables.documents, f.id),
    rides: fr.length,
    active: fr.filter((r) =>
      ["ACCEPTED", "DRIVER_ARRIVING", "DRIVER_ARRIVED", "IN_PROGRESS", "EMERGENCY"].includes(
        r.status,
      ),
    ).length,
    reviews: count(tables.reviews, f.id),
    settlements: settled.length,
    netSettled: euros(settled.reduce((n, s) => n + s.netCents, 0)),
    payouts: count(tables.payouts, f.id),
    sos: count(tables.sos, f.id),
    notifs: count(tables.notifications, f.id),
    threads: count(tables.threads, f.id),
    activity: count(tables.activity, f.id),
  };
});
console.table(rows);
console.log(
  `Generated ${Object.values(tables).reduce((n, t) => n + t.length, 0)} records in ${ms} ms (zones: ${tables.zones.length}).`,
);

if (failures.length) {
  console.error(`\n✗ ${failures.length} problem(s):`);
  for (const f of failures.slice(0, 40)) console.error("  - " + f);
  process.exit(1);
}
console.log("✓ All consistency rules hold.");
