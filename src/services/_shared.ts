import type { ActivityAction, ActivityTargetType } from "@/types/activity";
import type { RideCustomer } from "@/types/ride";
import type { FleetAccountStatus } from "@/types/fleet";
import { ServiceError } from "@/lib/service-error";
import { readSessionCookie, type Session } from "@/lib/session";
import { latency } from "@/mock/latency";
import { saveFleet } from "@/mock/persist";
import { getDb } from "@/mock/load";

/**
 * Plumbing every service uses (fleet_plan.md §D, §E). Services are the only
 * code that touches `src/mock`; when the real API arrives each service body
 * becomes a `fetch` and this file shrinks to the error mapping.
 */

/**
 * Where the session comes from: the cookie in the browser. Scripts
 * (scripts/check-services.mjs) swap it to sign in as a fleet without a browser.
 */
let sessionSource: () => Session | null = readSessionCookie;
export function setSessionSource(source: () => Session | null) {
  sessionSource = source;
}
/** The session right now — for calls that must capture it before the cookie goes (sign out). */
export const currentSession = () => sessionSource();

/** Simulated round trip, then the (lazily loaded) database. */
export async function backend() {
  await latency();
  return getDb();
}
export type Backend = Awaited<ReturnType<typeof backend>>;

export type Scope = { fleetId: string; status: FleetAccountStatus };

/**
 * §E rule 1 — call first in every service function. Returns the signed-in
 * fleet, or throws UNAUTHORIZED. The account state is read from the database,
 * not the cookie, so a fleet blocked mid-session is stopped on its next call.
 *
 * `allow` = the account states this call is open to (§E rule 2): most of the
 * panel needs APPROVED; onboarding services pass the onboarding states.
 * Calling in another state throws FORBIDDEN.
 */
export function fleetScope(
  { db }: Backend,
  allow: readonly FleetAccountStatus[] = ["APPROVED"],
): Scope {
  const session = sessionSource();
  if (!session) throw new ServiceError("UNAUTHORIZED", "No session");
  const fleet = db.fleets.get(session.fleetId);
  if (!fleet) throw new ServiceError("UNAUTHORIZED", `Fleet ${session.fleetId} no longer exists`);
  if (!allow.includes(fleet.accountStatus)) {
    throw new ServiceError("FORBIDDEN", `Not allowed while the account is ${fleet.accountStatus}`);
  }
  return { fleetId: fleet.id, status: fleet.accountStatus };
}

/**
 * §D.2 — a record of another fleet answers NOT_FOUND (never FORBIDDEN: don't
 * reveal it exists). Use for every lookup by ID.
 */
export function owned<T extends { fleetId: string }>(
  record: T | undefined,
  scope: Scope,
  entity: string,
  id: string,
): T {
  if (!record || record.fleetId !== scope.fleetId)
    throw new ServiceError("NOT_FOUND", `${entity} ${id} not found`);
  return record;
}

/** Only this fleet's rows of a table. */
export const ofFleet = <T extends { fleetId: string }>(rows: readonly T[], scope: Scope) =>
  rows.filter((r) => r.fleetId === scope.fleetId);

/** Mutations happen "now" in real time (the generated data is anchored to load time). */
export const nowIso = () => new Date().toISOString();

/** §G: deactivations and discrepancy flags need a reason of at least 10 characters. */
export const MIN_REASON_LENGTH = 10;

export function requireReason(reason: string | undefined): string {
  const text = reason?.trim() ?? "";
  if (text.length < MIN_REASON_LENGTH) {
    throw new ServiceError(
      "VALIDATION",
      `A reason of at least ${MIN_REASON_LENGTH} characters is required`,
      "reason",
    );
  }
  return text;
}

export function requireText(value: string | undefined, field: string, max = 2000): string {
  const text = value?.trim() ?? "";
  if (!text) throw new ServiceError("VALIDATION", `${field} is required`, field);
  if (text.length > max)
    throw new ServiceError("VALIDATION", `${field} is longer than ${max} characters`, field);
  return text;
}

/** Throws CONFLICT unless the record is in one of the allowed states. */
export function assertState<S extends string>(current: S, allowed: readonly S[], what: string) {
  if (!allowed.includes(current)) {
    throw new ServiceError("CONFLICT", `Cannot ${what} while status is ${current}`);
  }
}

type ActivityValue = string | number | boolean | null;

/** Device label for the activity log ("Chrome · macOS"), from the browser when there is one. */
export function deviceLabel() {
  if (typeof navigator === "undefined") return "Script";
  const ua = navigator.userAgent;
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /Firefox\//.test(ua)
      ? "Firefox"
      : /Chrome\//.test(ua)
        ? "Chrome"
        : /Safari\//.test(ua)
          ? "Safari"
          : "Browser";
  const os = /iPhone|iPad/.test(ua)
    ? "iOS"
    : /Android/.test(ua)
      ? "Android"
      : /Mac OS X/.test(ua)
        ? "macOS"
        : /Windows/.test(ua)
          ? "Windows"
          : /Linux/.test(ua)
            ? "Linux"
            : "—";
  return `${browser} · ${os}`;
}

/**
 * §D.4 — every mutation writes one activity entry (doc §7.17), like the real
 * API will: action, target, changed fields before/after, reason.
 */
export function logActivity(
  { db, seq }: Backend,
  scope: Scope,
  entry: {
    action: ActivityAction;
    targetType: ActivityTargetType;
    targetId: string;
    before?: Record<string, ActivityValue>;
    after?: Record<string, ActivityValue>;
    reason?: string;
  },
) {
  return db.activity.insert({
    id: `ACT-${seq.activity.take()}`,
    fleetId: scope.fleetId,
    at: nowIso(),
    device: deviceLabel(),
    ...entry,
  });
}

/** Only the changed keys, as activity before/after (non-primitive values become JSON). */
export function diff<T extends object>(before: T, after: T) {
  const b: Record<string, ActivityValue> = {};
  const a: Record<string, ActivityValue> = {};
  const plain = (v: unknown): ActivityValue =>
    v === undefined || v === null
      ? null
      : typeof v === "object"
        ? JSON.stringify(v)
        : (v as ActivityValue);
  for (const key of Object.keys({ ...before, ...after }) as (keyof T)[]) {
    if (JSON.stringify(before[key]) !== JSON.stringify(after[key])) {
      b[key as string] = plain(before[key]);
      a[key as string] = plain(after[key]);
    }
  }
  return { before: b, after: a };
}

/**
 * §D.7 — customer data is minimised here, not in the screen: whatever the
 * record holds, only the first name and last initial leave the service.
 */
export function presentCustomer(customer: {
  firstName: string;
  lastName?: string;
  lastInitial?: string;
}): RideCustomer {
  const initial = (customer.lastInitial ?? customer.lastName ?? "").trim().charAt(0).toUpperCase();
  return { firstName: customer.firstName.trim(), lastInitial: initial };
}

export const clone = <T>(value: T): T => structuredClone(value);

/**
 * Onboarding changes survive reloads (mock/persist.ts): save the fleet and
 * its current company documents after every change to them.
 */
export function persistFleet({ db }: Backend, fleetId: string) {
  const fleet = db.fleets.get(fleetId);
  if (!fleet) return;
  saveFleet(
    fleet,
    db.documents.all().filter((d) => d.ownerType === "FLEET" && d.fleetId === fleetId),
  );
}
