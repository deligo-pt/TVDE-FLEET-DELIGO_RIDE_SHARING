import type { ActivityEntry } from "@/types/activity";
import type { ComplianceDocument } from "@/types/document";
import type { DriverPayout, Settlement } from "@/types/finance";
import type { Notification } from "@/types/notification";
import type { Review } from "@/types/review";
import type { Ride } from "@/types/ride";
import type { SosAlert } from "@/types/safety";
import type { SupportThread } from "@/types/support";
import type { Zone } from "@/types/zone";
import type { DriverRecord, FleetRecord, VehicleRecord } from "./records";
import { resetClock } from "./clock";
import { generateExtras } from "./generators/activity";
import { generateFinance } from "./generators/finance";
import { generateFleets } from "./generators/fleets";
import { generatePeople } from "./generators/people";
import { generateRides } from "./generators/rides";
import { generateZones } from "./generators/zones";
import { NEW_RECORD_BASE } from "./ids";
import { Index, Sequence, Table } from "./table";
import { maxPersistedId, readOverlay } from "./persist";

/**
 * The in-memory database of the fleet panel's fake backend. Tables are
 * generated the first time something reads them, a group at a time
 * (fleets → people → rides → finance → extras), each from the tables before
 * it so every link points at a real record. Only services import this,
 * through `getDb()` (mock/load.ts), and every service filters by the signed-in
 * fleet (§D.2).
 *
 * `reset()` drops everything; the next read regenerates the same data (fixed
 * seed) with "now" moved to the current time.
 */
type Store = {
  fleets?: Table<FleetRecord>;
  drivers?: Table<DriverRecord>;
  vehicles?: Table<VehicleRecord>;
  documents?: Table<ComplianceDocument>;
  rides?: Table<Ride>;
  reviews?: Table<Review>;
  settlements?: Table<Settlement>;
  payouts?: Table<DriverPayout>;
  sos?: Table<SosAlert>;
  notifications?: Table<Notification>;
  threads?: Table<SupportThread>;
  activity?: Table<ActivityEntry>;
  zones?: Table<Zone>;
  docParts?: { fleets?: ComplianceDocument[]; people?: ComplianceDocument[] };
  indexes?: Indexes;
};

/** Foreign-key lookups a backend would have, built on first use. */
type Indexes = {
  driversByFleet: Index;
  vehiclesByFleet: Index;
  documentsByOwner: Index;
  ridesByDriver: Index;
  ridesByVehicle: Index;
  reviewsByDriver: Index;
};

let store: Store = {};

/** IDs for records created during the demo, above every generated range. */
export const seq = {
  fleet: new Sequence(NEW_RECORD_BASE.fleet),
  driver: new Sequence(NEW_RECORD_BASE.driver),
  vehicle: new Sequence(NEW_RECORD_BASE.vehicle),
  document: new Sequence(NEW_RECORD_BASE.document),
  payout: new Sequence(NEW_RECORD_BASE.payout),
  activity: new Sequence(NEW_RECORD_BASE.activity),
  notification: new Sequence(NEW_RECORD_BASE.notification),
  thread: new Sequence(NEW_RECORD_BASE.thread),
  note: new Sequence(NEW_RECORD_BASE.sosNote),
};

function buildFleets() {
  const bundle = generateFleets();
  // Onboarding changes and sign-ups survive reloads (mock/persist.ts).
  const overlay = readOverlay();
  const generated = new Set(bundle.fleets.map((f) => f.id));
  const fleets = [
    ...bundle.fleets.map((f) => overlay.fleets[f.id] ?? f),
    ...Object.values(overlay.fleets).filter((f) => !generated.has(f.id)),
  ];
  const documents = [
    ...bundle.documents.filter((d) => !overlay.documents[d.fleetId]),
    ...Object.values(overlay.documents).flat(),
  ];
  seq.fleet.above(maxPersistedId("FLT-"));
  seq.document.above(maxPersistedId("DOC-"));
  store.docParts = { ...store.docParts, fleets: documents };
  return new Table(fleets, "fleet");
}

function buildPeople() {
  const bundle = generatePeople();
  store.docParts = { ...store.docParts, people: bundle.documents };
  store.vehicles = new Table(bundle.vehicles, "vehicle");
  return new Table(bundle.drivers, "driver");
}

function buildDocuments() {
  // Touch the owners first so their document parts exist.
  void db.fleets;
  void db.drivers;
  const parts = store.docParts ?? {};
  const all = [...(parts.fleets ?? []), ...(parts.people ?? [])].sort((a, b) =>
    b.submittedAt.localeCompare(a.submittedAt),
  );
  store.docParts = undefined;
  return new Table(all, "document");
}

function buildRides() {
  const bundle = generateRides({ drivers: db.drivers.all(), vehicles: db.vehicles.all() });
  store.reviews = new Table(bundle.reviews, "review");
  return new Table(bundle.rides, "ride");
}

function buildFinance() {
  const bundle = generateFinance({ rides: db.rides.all(), drivers: db.drivers.all() });
  store.payouts = new Table(bundle.payouts, "payout");
  return new Table(bundle.settlements, "settlement");
}

function buildExtras() {
  const bundle = generateExtras({
    fleets: db.fleets.all(),
    drivers: db.drivers.all(),
    vehicles: db.vehicles.all(),
    documents: db.documents.all(),
    rides: db.rides.all(),
    settlements: db.settlements.all(),
    payouts: db.payouts.all(),
  });
  store.notifications = new Table(bundle.notifications, "notification");
  store.threads = new Table(bundle.threads, "support thread");
  store.activity = new Table(bundle.activity, "activity entry");
  return new Table(bundle.sos, "SOS alert");
}

function buildIndexes(): Indexes {
  const ix: Indexes = {
    driversByFleet: new Index(),
    vehiclesByFleet: new Index(),
    documentsByOwner: new Index(),
    ridesByDriver: new Index(),
    ridesByVehicle: new Index(),
    reviewsByDriver: new Index(),
  };
  for (const d of db.drivers.all()) ix.driversByFleet.add(d.fleetId, d.id);
  for (const v of db.vehicles.all()) ix.vehiclesByFleet.add(v.fleetId, v.id);
  for (const d of db.documents.all()) ix.documentsByOwner.add(d.ownerId, d.id);
  for (const r of db.rides.all()) {
    ix.ridesByDriver.add(r.driverId, r.id);
    ix.ridesByVehicle.add(r.vehicleId, r.id);
  }
  for (const r of db.reviews.all()) ix.reviewsByDriver.add(r.driverId, r.id);
  return ix;
}

export const db = {
  get fleets() {
    return (store.fleets ??= buildFleets());
  },
  get drivers() {
    return (store.drivers ??= buildPeople());
  },
  get vehicles() {
    if (!store.vehicles) store.drivers ??= buildPeople();
    return store.vehicles!;
  },
  get documents() {
    return (store.documents ??= buildDocuments());
  },
  get rides() {
    return (store.rides ??= buildRides());
  },
  get reviews() {
    if (!store.reviews) store.rides ??= buildRides();
    return store.reviews!;
  },
  get settlements() {
    return (store.settlements ??= buildFinance());
  },
  get payouts() {
    if (!store.payouts) store.settlements ??= buildFinance();
    return store.payouts!;
  },
  get sos() {
    return (store.sos ??= buildExtras());
  },
  get notifications() {
    if (!store.notifications) store.sos ??= buildExtras();
    return store.notifications!;
  },
  get threads() {
    if (!store.threads) store.sos ??= buildExtras();
    return store.threads!;
  },
  get activity() {
    if (!store.activity) store.sos ??= buildExtras();
    return store.activity!;
  },
  get zones() {
    return (store.zones ??= new Table(generateZones(), "zone"));
  },
  /** Services keep these in sync when they move records between owners. */
  get ix() {
    return (store.indexes ??= buildIndexes());
  },
};

/** Demo settings → "Reset sample data". Sign-ups stay unless `clearOverlay()` ran first. */
export function reset() {
  store = {};
  resetClock();
}
