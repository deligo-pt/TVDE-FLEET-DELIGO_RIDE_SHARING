import type { Page } from "@/types/common";
import type {
  CreateDriverInput,
  CreatedDriver,
  Driver,
  DriverListItem,
  DriverListParams,
  DriverVerification,
  DriverView,
} from "@/types/driver";
import type { AccountStatus } from "@/types/common";
import type { DriverRecord } from "@/mock/records";
import { ACTIVE_RIDE_STATUSES } from "@/types/ride";
import { credentialStatus } from "@/lib/expiry";
import { maskEmail, maskPhone, maskTail } from "@/lib/format";
import { ServiceError } from "@/lib/service-error";
import { isValidPtMobile, normalizeMobile } from "@/lib/validators";
import { MANDATORY_DRIVER_DOCS, isEligible } from "@/mock/derive";
import { inSet, matchesQuery, paginate, sortRows } from "@/mock/query";
import {
  backend,
  clone,
  fleetScope,
  logActivity,
  nowIso,
  ofFleet,
  owned,
  requireText,
  type Backend,
  type Scope,
} from "./_shared";
import { endsWithin, isCurrent } from "./documents";

/**
 * Drivers of the signed-in fleet — doc §7.3, plan P8. The fleet adds drivers
 * and submits their documents; DeliGo verifies them. Ratings, ride counts,
 * the ride they are on, eligibility and document summaries are computed from
 * the rows at read time (mock/records.ts), so they never drift.
 */

/** Days ahead a licence, certificate or document counts as "expiring" (same as the dashboard). */
export const DRIVER_EXPIRING_DAYS = 30;

/** The sidebar's status pages → which drivers they show (types/driver.ts `DriverView`). */
export const DRIVER_VIEWS: Record<
  DriverView,
  (d: { verification: DriverVerification; accountStatus: AccountStatus }) => boolean
> = {
  pending: (d) => ["NOT_SUBMITTED", "PENDING_DOCS", "UNDER_REVIEW"].includes(d.verification),
  // Same rule as the dashboard's "active drivers" (services/dashboard.ts).
  active: (d) => d.verification === "APPROVED" && d.accountStatus === "ACTIVE",
  suspended: (d) => d.accountStatus !== "ACTIVE" || d.verification === "SUSPENDED",
  rejected: (d) => d.verification === "REJECTED",
};
export const DRIVER_VIEW_KEYS = Object.keys(DRIVER_VIEWS) as DriverView[];

/** The driver as the panel sees it today, joined with its vehicle (unmasked). */
function toDriver(b: Backend, d: DriverRecord, nowMs: number): DriverListItem {
  const { db } = b;
  const documents = db.ix.documentsByOwner
    .get(d.id)
    .map((id) => db.documents.get(id))
    .filter((doc) => doc !== undefined && doc.fleetId === d.fleetId && isCurrent(doc))
    .map((doc) => doc!);

  let completed = 0;
  let cancelled = 0;
  let currentRideStatus: Driver["currentRideStatus"];
  for (const id of db.ix.ridesByDriver.get(d.id)) {
    const ride = db.rides.get(id);
    if (!ride) continue;
    if (ride.status === "COMPLETED") completed++;
    else if (ride.status === "CANCELLED") cancelled++;
    else if (ACTIVE_RIDE_STATUSES.includes(ride.status)) currentRideStatus = ride.status;
  }

  let stars = 0;
  let reviews = 0;
  for (const id of db.ix.reviewsByDriver.get(d.id)) {
    const review = db.reviews.get(id);
    if (!review) continue;
    stars += review.stars;
    reviews++;
  }

  const vehicle = d.vehicleId ? db.vehicles.get(d.vehicleId) : undefined;
  return {
    ...d,
    licence: { ...d.licence, status: credentialStatus(d.licence.expiresAt || undefined, nowMs) },
    tvde: { ...d.tvde, status: credentialStatus(d.tvde.expiresAt || undefined, nowMs) },
    rating: reviews ? Math.round((stars / reviews) * 10) / 10 : 0,
    counts: { completed, cancelled },
    currentRideStatus,
    eligible: isEligible(documents, MANDATORY_DRIVER_DOCS, nowMs),
    documents: documents.map(({ id, type, status, expiresAt }) => ({
      id,
      type,
      status,
      expiresAt,
    })),
    vehiclePlate: vehicle?.plate,
    vehicleLabel: vehicle ? `${vehicle.make} ${vehicle.model}` : undefined,
  };
}

/** Lists and exports: contact details and identifiers masked (doc §11, plan §D). */
function masked(d: DriverListItem): DriverListItem {
  return {
    ...d,
    email: maskEmail(d.email),
    phone: maskPhone(d.phone),
    personal: { ...d.personal, nif: d.personal.nif && maskTail(d.personal.nif) },
    legal: d.legal && { ...d.legal, number: maskTail(d.legal.number) },
    licence: { ...d.licence, number: d.licence.number && maskTail(d.licence.number) },
    tvde: { ...d.tvde, number: d.tvde.number && maskTail(d.tvde.number) },
    bank: { ...d.bank, iban: d.bank.iban && maskTail(d.bank.iban, 4) },
  };
}

/** Ends within the expiring window or already ended ("" = not given yet, not expiring). */
function isExpiring(d: DriverListItem, nowMs: number) {
  const credential = (expiresAt: string) =>
    expiresAt !== "" && endsWithin({ expiresAt }, DRIVER_EXPIRING_DAYS, nowMs);
  return (
    credential(d.licence.expiresAt) ||
    credential(d.tvde.expiresAt) ||
    d.documents.some((doc) => endsWithin(doc, DRIVER_EXPIRING_DAYS, nowMs))
  );
}

/** The nearer of licence and TVDE expiry, for sorting (missing sorts last). */
const nextExpiry = (d: DriverListItem) =>
  [d.licence.expiresAt, d.tvde.expiresAt].filter(Boolean).sort()[0];

/** Filter + sort shared by the list and the export. Search runs on the real values. */
function query(b: Backend, scope: Scope, params: Omit<DriverListParams, "page" | "pageSize">) {
  const nowMs = Date.now();
  const view = params.view ? DRIVER_VIEWS[params.view] : undefined;
  const rows = ofFleet(b.db.drivers.all(), scope)
    .filter(
      (d) =>
        (!view || view(d)) &&
        inSet(d.verification, params.verification) &&
        inSet(d.accountStatus, params.accountStatus) &&
        (params.online === undefined || d.online === params.online) &&
        (params.hasVehicle === undefined || Boolean(d.vehicleId) === params.hasVehicle),
    )
    .map((d) => toDriver(b, d, nowMs))
    .filter(
      (d) =>
        (!params.expiring || isExpiring(d, nowMs)) &&
        matchesQuery(
          params.q,
          `${d.firstName} ${d.lastName}`,
          d.id,
          d.email,
          d.phone,
          d.vehiclePlate,
          d.vehiclePlate?.replace(/-/g, ""),
        ),
    );
  return sortRows(
    rows,
    params.sort,
    {
      name: (d) => `${d.firstName} ${d.lastName}`,
      joinedAt: (d) => d.joinedAt,
      completed: (d) => d.counts.completed,
      rating: (d) => d.rating,
      expiry: nextExpiry,
    },
    "name:asc",
  );
}

// API: GET /fleet/drivers?view&verification&accountStatus&online&hasVehicle&expiring&q&sort&page&pageSize ❌
export async function listDrivers(params: DriverListParams): Promise<Page<DriverListItem>> {
  const b = await backend();
  const scope = fleetScope(b);
  const page = paginate(query(b, scope, params), params.page, params.pageSize);
  return { ...page, items: page.items.map(masked) };
}

/** Every driver matching the filters, for CSV/Excel — masked like the list. */
// API: GET /fleet/drivers/export ❌
export async function exportDrivers(
  params: Omit<DriverListParams, "page" | "pageSize">,
): Promise<DriverListItem[]> {
  const b = await backend();
  const scope = fleetScope(b);
  return clone(query(b, scope, params).map(masked));
}

/** One driver in full (detail page, P9). Another fleet's driver answers NOT_FOUND. */
// API: GET /fleet/drivers/:id ❌
export async function getDriver(id: string): Promise<DriverListItem> {
  const b = await backend();
  const scope = fleetScope(b);
  const record = owned(b.db.drivers.get(id), scope, "driver", id);
  return clone(toDriver(b, record, Date.now()));
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** 12 characters with upper and lower case, a digit and a symbol (lib/password.ts rules). */
function temporaryPassword() {
  const sets = ["ABCDEFGHJKLMNPQRSTUVWXYZ", "abcdefghijkmnpqrstuvwxyz", "23456789", "!#$%&*?@"];
  const all = sets.join("");
  const random = (n: number) => {
    const values = new Uint32Array(1);
    globalThis.crypto.getRandomValues(values);
    return values[0]! % n;
  };
  const chars = sets.map((set) => set[random(set.length)]!);
  while (chars.length < 12) chars.push(all[random(all.length)]!);
  for (let i = chars.length - 1; i > 0; i--) {
    const j = random(i + 1);
    [chars[i], chars[j]] = [chars[j]!, chars[i]!];
  }
  return chars.join("");
}

/**
 * Add driver (doc §7.3; food portal: e-mail + password creates the account).
 * Creates the driver's login with a temporary password — shown once, and
 * e-mailed when `sendEmail` — then the fleet completes the profile on the
 * driver page (P9). The new driver starts NOT_SUBMITTED / ACTIVE, offline,
 * without vehicle or documents. ⚑ Q5: if drivers sign up themselves this
 * becomes "Invite driver" (e-mail only).
 */
// API: POST /fleet/drivers ❌
export async function createDriver(input: CreateDriverInput): Promise<CreatedDriver> {
  const b = await backend();
  const scope = fleetScope(b);
  const firstName = requireText(input.firstName, "firstName", 60);
  const lastName = requireText(input.lastName, "lastName", 80);
  const email = input.email.trim().toLowerCase();
  if (!EMAIL.test(email)) throw new ServiceError("VALIDATION", "E-mail is not valid", "email");
  if (!isValidPtMobile(input.phone))
    throw new ServiceError("VALIDATION", "Mobile is not valid", "phone");
  const phone = normalizeMobile(input.phone);
  // A driver belongs to one fleet at a time, and the e-mail is their login on
  // every app — so it must be unused across DeliGo, not only in this fleet.
  if (b.db.drivers.all().some((d) => d.email.toLowerCase() === email))
    throw new ServiceError("CONFLICT", "A driver account already uses this e-mail", "email");
  if (b.db.drivers.all().some((d) => d.phone === phone))
    throw new ServiceError("CONFLICT", "A driver account already uses this mobile", "phone");

  const at = nowIso();
  const id = `DRV-${b.seq.driver.take()}`;
  const record: DriverRecord = {
    id,
    fleetId: scope.fleetId,
    firstName,
    lastName,
    email,
    phone,
    photoUrl: "",
    joinedAt: at,
    personal: {
      dob: "",
      gender: "OTHER",
      nationality: "",
      nif: "",
      address: { street: "", city: "", district: "", postalCode: "", country: "Portugal" },
    },
    licence: { number: "", expiresAt: "", status: "MISSING" },
    tvde: { number: "", expiresAt: "", status: "MISSING" },
    criminalRecord: { has: false },
    availability: { preferredZoneIds: [], preferredHours: "FLEXIBLE" },
    bank: { holder: "", iban: "", bankName: "" },
    verification: "NOT_SUBMITTED",
    accountStatus: "ACTIVE",
    online: false,
    statusHistory: [{ status: "NOT_SUBMITTED", at, by: scope.fleetId }],
  };
  b.db.drivers.insert(record);
  b.db.ix.driversByFleet.add(scope.fleetId, id);
  logActivity(b, scope, {
    action: "DRIVER_CREATED",
    targetType: "DRIVER",
    targetId: id,
    after: { name: `${firstName} ${lastName}`, email, emailSent: input.sendEmail },
  });
  return {
    driver: clone(toDriver(b, record, Date.now())),
    temporaryPassword: temporaryPassword(),
    emailSent: input.sendEmail,
  };
}
