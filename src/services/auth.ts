import type { FleetAccountStatus } from "@/types/fleet";
import type { FleetRecord } from "@/mock/records";
import type {
  AccountState,
  DemoAccount,
  Device,
  PasswordResetRequest,
  ResetTokenInfo,
  SignInInput,
  SignInResult,
} from "@/types/auth";
import { maskEmail } from "@/lib/format";
import { getDb } from "@/mock/load";
import { clearOverlay } from "@/mock/persist";
import { meetsPasswordRules } from "@/lib/password";
import { ServiceError } from "@/lib/service-error";
import type { Session } from "@/lib/session";
import { isApiAuth } from "@/lib/api/config";
import { unwrap } from "@/lib/api/action-result";
import {
  backend,
  currentSession,
  deviceLabel,
  fleetScope,
  logActivity,
  nowIso,
  type Backend,
  type Scope,
} from "./_shared";

/**
 * Fleet manager authentication — doc §7.1, fleet_plan.md P5. Demo rules:
 * - Any password signs in an existing account, except `DEMO_WRONG_PASSWORD`,
 *   which always fails, to show the lock: 5 wrong passwords → 15 minutes.
 *   Unknown e-mails fail the same way (the form never reveals which exist).
 * - At most `DEVICE_LIMIT` browsers per account; the Porto control fleet
 *   starts full, to show "sign out the oldest and continue".
 * - Forgot password always answers the same; the demo shows the link.
 * "Server memory" (attempts, devices, used reset links) is kept in
 * localStorage so it survives reloads, like a real server would.
 *
 * Real sign-in (api_plan.md A1, `NEXT_PUBLIC_AUTH_SOURCE` ≠ `demo`): sign-in,
 * sign-out and the account state call the API through server actions
 * (`lib/api/actions/auth.ts`); the rules above are the demo's only. The
 * actions are imported lazily so Node check scripts (demo mode) never load
 * `next/headers`.
 */
const actions = () => import("@/lib/api/actions/auth");

export const DEMO_WRONG_PASSWORD = "wrong-password";
export const MAX_FAILED_ATTEMPTS = 5;
export const LOCK_MS = 15 * 60_000;
export const DEVICE_LIMIT = 3;
const RESET_TTL_MS = 30 * 60_000;
const ALL_STATES: readonly FleetAccountStatus[] = [
  "PENDING",
  "SUBMITTED",
  "APPROVED",
  "REJECTED",
  "BLOCKED",
];

// ── "Server memory" ─────────────────────────────────────────────────────
const KEYS = {
  attempts: "deligo-fleet:login-attempts",
  devices: "deligo-fleet:devices",
  deviceId: "deligo-fleet:device-id",
  usedLinks: "deligo-fleet:used-reset-links",
};
// Fallback when storage is blocked (private window) and for scripts.
const memory = new Map<string, string>();

function load<T>(key: string, fallback: T): T {
  let raw: string | null | undefined;
  try {
    raw = typeof window === "undefined" ? memory.get(key) : window.localStorage.getItem(key);
  } catch {
    raw = memory.get(key);
  }
  try {
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function save(key: string, value: unknown) {
  const raw = JSON.stringify(value);
  memory.set(key, raw);
  try {
    if (typeof window !== "undefined") window.localStorage.setItem(key, raw);
  } catch {
    // Blocked storage: kept for this page only.
  }
}

const randomId = () => Math.random().toString(36).slice(2, 12);

/** This browser's device id (one per browser profile). */
function currentDeviceId(): string {
  const existing = load<string | null>(KEYS.deviceId, null);
  if (existing) return existing;
  const id = `dev_${randomId()}`;
  save(KEYS.deviceId, id);
  return id;
}

type StoredDevice = Omit<Device, "current">;
type DeviceTable = Record<string, StoredDevice[]>;

const ago = (ms: number) => new Date(Date.now() - ms).toISOString();
const DAY = 86_400_000;

/** Other browsers already signed in when the demo starts (first load only). */
function seededDevices(): DeviceTable {
  return {
    "FLT-301": [
      {
        id: "dev_seed_301a",
        label: "Safari · iOS",
        location: "Lisboa",
        signedInAt: ago(3 * DAY),
        lastActiveAt: ago(2 * 3_600_000),
      },
    ],
    // The device-limit demo: full before this browser signs in.
    "FLT-302": [
      {
        id: "dev_seed_302a",
        label: "Chrome · Windows",
        location: "Porto",
        signedInAt: ago(41 * DAY),
        lastActiveAt: ago(9 * DAY),
      },
      {
        id: "dev_seed_302b",
        label: "Safari · iOS",
        location: "Porto",
        signedInAt: ago(12 * DAY),
        lastActiveAt: ago(26 * 3_600_000),
      },
      {
        id: "dev_seed_302c",
        label: "Chrome · Android",
        location: "Vila Nova de Gaia",
        signedInAt: ago(2 * DAY),
        lastActiveAt: ago(40 * 60_000),
      },
    ],
  };
}

const loadDevices = () => load<DeviceTable>(KEYS.devices, seededDevices());
const saveDevices = (table: DeviceTable) => save(KEYS.devices, table);

const view = (d: StoredDevice, current: string): Device => ({ ...d, current: d.id === current });
/** Oldest sign-in first — the one "sign out the oldest" removes. */
const bySignIn = (a: StoredDevice, b: StoredDevice) => a.signedInAt.localeCompare(b.signedInAt);

type Attempts = Record<string, { failures: number; lockedUntil?: number }>;
const emailKey = (email: string) => email.trim().toLowerCase();

// ── Helpers ─────────────────────────────────────────────────────────────
function findByEmail({ db }: Backend, email: string): FleetRecord | undefined {
  const wanted = emailKey(email);
  return db.fleets.all().find((f) => f.manager.email.toLowerCase() === wanted);
}

/** A new sign-up has no name yet (step 3): the e-mail stands in. */
const fullName = (f: FleetRecord) =>
  `${f.manager.firstName} ${f.manager.lastName}`.trim() || f.manager.email;

export function startSession(b: Backend, fleet: FleetRecord): Session {
  const deviceId = currentDeviceId();
  const table = loadDevices();
  const now = nowIso();
  const others = (table[fleet.id] ?? []).filter((d) => d.id !== deviceId);
  table[fleet.id] = [
    ...others,
    { id: deviceId, label: deviceLabel(), location: "Lisboa", signedInAt: now, lastActiveAt: now },
  ];
  saveDevices(table);
  const scope: Scope = { fleetId: fleet.id, status: fleet.accountStatus };
  logActivity(b, scope, { action: "SIGNED_IN", targetType: "ACCOUNT", targetId: fleet.id });
  return {
    fleetId: fleet.id,
    name: fullName(fleet),
    email: fleet.manager.email,
    company: fleet.business.commercialName ?? fleet.business.legalName,
    accountStatus: fleet.accountStatus,
    signedInAt: now,
  };
}

// Device-limit challenges live until the page reloads ("server memory").
const challenges = new Map<string, { fleetId: string; expiresAt: number }>();

// ── Sign in / out ───────────────────────────────────────────────────────
/**
 * E-mail + password. Wrong e-mail or password → VALIDATION `credentials` with
 * `details.attemptsLeft`; the 5th failure (and every try while locked) →
 * CONFLICT `locked` with `details.until` (ms). A full device list →
 * `DEVICE_LIMIT` with the devices to choose from.
 * // API: POST /fleet/auth/login (❌ — no FLEET_MANAGER role in the backend)
 */
export async function signIn(input: SignInInput): Promise<SignInResult> {
  const email = input.email.trim();
  if (!email) throw new ServiceError("VALIDATION", "E-mail is required", "email");
  if (!input.password) throw new ServiceError("VALIDATION", "Password is required", "password");
  if (isApiAuth()) {
    const { signInAction } = await actions();
    const session = unwrap(
      await signInAction({ email, password: input.password, rememberMe: !!input.rememberMe }),
    );
    return { status: "SIGNED_IN", session };
  }
  const b = await backend();

  const key = emailKey(email);
  const attempts = load<Attempts>(KEYS.attempts, {});
  const entry = attempts[key] ?? { failures: 0 };
  if (entry.lockedUntil && entry.lockedUntil > Date.now()) {
    throw new ServiceError("CONFLICT", "Too many wrong passwords", "locked", {
      until: entry.lockedUntil,
    });
  }

  const fleet = findByEmail(b, email);
  if (!fleet || input.password === DEMO_WRONG_PASSWORD) {
    // An expired lock starts a fresh count.
    const failures = (entry.lockedUntil ? 0 : entry.failures) + 1;
    if (failures >= MAX_FAILED_ATTEMPTS) {
      const until = Date.now() + LOCK_MS;
      attempts[key] = { failures, lockedUntil: until };
      save(KEYS.attempts, attempts);
      throw new ServiceError("CONFLICT", "Too many wrong passwords", "locked", { until });
    }
    attempts[key] = { failures };
    save(KEYS.attempts, attempts);
    throw new ServiceError("VALIDATION", "E-mail or password is incorrect", "credentials", {
      attemptsLeft: MAX_FAILED_ATTEMPTS - failures,
    });
  }

  delete attempts[key];
  save(KEYS.attempts, attempts);

  const deviceId = currentDeviceId();
  const others = (loadDevices()[fleet.id] ?? []).filter((d) => d.id !== deviceId);
  if (others.length >= DEVICE_LIMIT) {
    const id = `dl_${randomId()}`;
    challenges.set(id, { fleetId: fleet.id, expiresAt: Date.now() + 5 * 60_000 });
    return {
      status: "DEVICE_LIMIT",
      challenge: {
        id,
        limit: DEVICE_LIMIT,
        devices: [...others].sort(bySignIn).map((d) => view(d, deviceId)),
      },
    };
  }
  return { status: "SIGNED_IN", session: startSession(b, fleet) };
}

/**
 * Signs out the chosen device (normally the oldest) and finishes signing in.
 * // API: POST /fleet/auth/login/continue { challengeId, signOutDeviceId } (❌)
 */
export async function continueWithDeviceLimit(
  challengeId: string,
  signOutDeviceId: string,
): Promise<Session> {
  const b = await backend();
  const challenge = challenges.get(challengeId);
  if (!challenge || challenge.expiresAt < Date.now()) {
    challenges.delete(challengeId);
    throw new ServiceError("CONFLICT", "Sign in again", "expired");
  }
  const table = loadDevices();
  const list = table[challenge.fleetId] ?? [];
  if (!list.some((d) => d.id === signOutDeviceId))
    throw new ServiceError("NOT_FOUND", "Device not found", "device");
  table[challenge.fleetId] = list.filter((d) => d.id !== signOutDeviceId);
  saveDevices(table);
  challenges.delete(challengeId);
  return startSession(b, b.db.fleets.require(challenge.fleetId));
}

/**
 * Ends this browser's session: drops it from the device list and logs it.
 * Captures who signs out when called, so the caller can drop the cookie at
 * once. // API: POST /fleet/auth/logout (❌)
 */
export async function signOut(cause: "user" | "idle"): Promise<void> {
  if (isApiAuth()) {
    const { signOutAction } = await actions();
    unwrap(await signOutAction());
    return;
  }
  const session = currentSession();
  const b = await backend();
  const fleet = session && b.db.fleets.get(session.fleetId);
  if (!fleet) return; // Already signed out (another tab).
  const scope: Scope = { fleetId: fleet.id, status: fleet.accountStatus };
  const deviceId = currentDeviceId();
  const table = loadDevices();
  table[scope.fleetId] = (table[scope.fleetId] ?? []).filter((d) => d.id !== deviceId);
  saveDevices(table);
  logActivity(b, scope, {
    action: "SIGNED_OUT",
    targetType: "ACCOUNT",
    targetId: scope.fleetId,
    after: { cause },
  });
}

/** The signed-in fleet's devices (Account → security, P20). // API: GET /fleet/auth/devices (❌) */
export async function listDevices(): Promise<Device[]> {
  const b = await backend();
  const scope = fleetScope(b, ALL_STATES);
  const deviceId = currentDeviceId();
  return [...(loadDevices()[scope.fleetId] ?? [])].sort(bySignIn).map((d) => view(d, deviceId));
}

/**
 * The account state and DeliGo's reason, for the blocked and registration
 * status pages — open to every state. // API: GET /fleet/me (❌)
 */
export async function getAccountState(): Promise<AccountState> {
  if (isApiAuth()) {
    const { accountStateAction } = await actions();
    return unwrap(await accountStateAction());
  }
  const b = await backend();
  const scope = fleetScope(b, ALL_STATES);
  const fleet = b.db.fleets.require(scope.fleetId);
  return {
    fleetId: fleet.id,
    company: fleet.business.commercialName ?? fleet.business.legalName,
    accountStatus: fleet.accountStatus,
    block: fleet.block,
    rejection: fleet.onboarding.rejection && {
      reason: fleet.onboarding.rejection.reason,
      steps: fleet.onboarding.rejection.steps,
      at: fleet.onboarding.rejection.at,
    },
    submittedAt: fleet.onboarding.submittedAt,
  };
}

// ── Password reset ──────────────────────────────────────────────────────
// Reset links: base64url { f: fleetId, e: expiry ms, n: nonce } — readable after a reload.
function encodeToken(fleetId: string, expiresAt: number) {
  return btoa(JSON.stringify({ f: fleetId, e: expiresAt, n: randomId() }))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function readToken(b: Backend, token: string): { fleet: FleetRecord; expiresAt: number } {
  let parsed: { f?: unknown; e?: unknown } = {};
  try {
    parsed = JSON.parse(atob(token.replace(/-/g, "+").replace(/_/g, "/")));
  } catch {
    // Falls through to "invalid".
  }
  const fleet = typeof parsed.f === "string" ? b.db.fleets.get(parsed.f) : undefined;
  if (!fleet || typeof parsed.e !== "number")
    throw new ServiceError("NOT_FOUND", "This reset link is not valid", "invalid");
  if (parsed.e < Date.now() || load<string[]>(KEYS.usedLinks, []).includes(token))
    throw new ServiceError("CONFLICT", "This reset link expired or was already used", "expired");
  return { fleet, expiresAt: parsed.e };
}

/**
 * Always "succeeds" — the same answer whether or not the account exists.
 * // API: POST /fleet/auth/password/forgot (❌)
 */
export async function requestPasswordReset(email: string): Promise<PasswordResetRequest> {
  const b = await backend();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))
    throw new ServiceError("VALIDATION", "E-mail is not valid", "email");
  const fleet = findByEmail(b, email);
  if (!fleet) return {};
  return { demoResetToken: encodeToken(fleet.id, Date.now() + RESET_TTL_MS) };
}

/** Checks a reset link before showing the form. // API: GET /fleet/auth/password/reset/:token (❌) */
export async function checkResetToken(token: string): Promise<ResetTokenInfo> {
  const b = await backend();
  const { fleet, expiresAt } = readToken(b, token);
  return { sentTo: maskEmail(fleet.manager.email), expiresAt: new Date(expiresAt).toISOString() };
}

/**
 * Sets the new password. The link is single-use; it also lifts a lock and
 * signs out every device (like a password change, doc §7.1).
 * // API: POST /fleet/auth/password/reset (❌)
 */
export async function resetPassword(token: string, password: string): Promise<void> {
  const b = await backend();
  const { fleet } = readToken(b, token);
  if (!meetsPasswordRules(password))
    throw new ServiceError("VALIDATION", "The password does not meet the rules", "password");
  save(KEYS.usedLinks, [...load<string[]>(KEYS.usedLinks, []).slice(-49), token]);
  const attempts = load<Attempts>(KEYS.attempts, {});
  delete attempts[emailKey(fleet.manager.email)];
  save(KEYS.attempts, attempts);
  const table = loadDevices();
  table[fleet.id] = [];
  saveDevices(table);
  logActivity(
    b,
    { fleetId: fleet.id, status: fleet.accountStatus },
    {
      action: "PASSWORD_CHANGED",
      targetType: "ACCOUNT",
      targetId: fleet.id,
      after: { via: "reset link", devicesSignedOut: true },
    },
  );
}

// ── Demo ────────────────────────────────────────────────────────────────
const DEMO_ACCOUNTS: { fleetId: string; role: DemoAccount["role"] }[] = [
  { fleetId: "FLT-301", role: "main" },
  { fleetId: "FLT-302", role: "deviceLimit" },
  { fleetId: "FLT-303", role: "state" },
  { fleetId: "FLT-304", role: "state" },
  { fleetId: "FLT-305", role: "state" },
  { fleetId: "FLT-306", role: "state" },
];

/** Demo only (not part of the future API): one account per account state. */
export async function listDemoAccounts(): Promise<DemoAccount[]> {
  const { db } = await backend();
  return DEMO_ACCOUNTS.map(({ fleetId, role }) => {
    const f = db.fleets.require(fleetId);
    return {
      fleetId,
      role,
      name: fullName(f),
      email: f.manager.email,
      company: f.business.commercialName ?? f.business.legalName,
      accountStatus: f.accountStatus,
    };
  });
}

/**
 * Demo only: forget failed attempts, devices, sign-ups and onboarding changes,
 * so every demo flow runs again from the start.
 */
export async function resetAuthDemo() {
  save(KEYS.attempts, {});
  saveDevices(seededDevices());
  clearOverlay();
  try {
    window.localStorage.removeItem("deligo-fleet:email-codes");
  } catch {
    // Blocked storage: nothing was kept.
  }
  (await getDb()).reset();
}

// ── Real signup with the e-mail code (api_plan.md A2, api mode only) ────
export type { PendingSignup } from "@/lib/api/actions/signup";
const signupActions = () => import("@/lib/api/actions/signup");

/** Step 1: e-mail + password → the API e-mails a 6-digit code. CONFLICT `email` = taken. */
export async function startSignup(input: { email: string; password: string }) {
  const { startSignupAction } = await signupActions();
  return unwrap(await startSignupAction(input));
}

/** A signup waiting for its code in this browser (survives a reload), or null. */
export async function getPendingSignup() {
  const { pendingSignupAction } = await signupActions();
  return unwrap(await pendingSignupAction());
}

/** Another code (60 s cooldown, 3 per signup). `restart` = the signup is gone. */
export async function resendSignupCode() {
  const { resendSignupAction } = await signupActions();
  return unwrap(await resendSignupAction());
}

/**
 * The code → account created and signed in. VALIDATION `code` (wrong) or
 * `expired`; `restart` after 5 wrong codes or when the 15-minute signup ended.
 */
export async function verifySignupCode(code: string): Promise<Session> {
  const { verifySignupAction } = await signupActions();
  return unwrap(await verifySignupAction(code));
}

/** "Use another e-mail". */
export async function cancelSignup() {
  const { cancelSignupAction } = await signupActions();
  unwrap(await cancelSignupAction());
}
