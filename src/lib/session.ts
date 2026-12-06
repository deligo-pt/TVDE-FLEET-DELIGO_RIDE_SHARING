import type { FleetAccountStatus } from "@/types/fleet";

/**
 * The demo session (services/auth.ts signs in; the login page writes it). One cookie is the single
 * source of truth: the proxy reads it to protect routes, the `(fleet)` layout
 * to render the signed-in manager, and services (in the browser) for the
 * fleet scope — fleet_plan.md §E.
 *
 * Prototype only — the real API sets an HttpOnly, signed cookie itself;
 * nothing here is a security boundary. base64url JSON so "Gonçalves" survives.
 * Own name: localhost shares cookies with the admin prototype (`deligo-session`).
 */
export const SESSION_COOKIE = "deligo-fleet-session";

/** Absolute lifetime; the 30-minute idle timeout is P5's SessionWatcher. */
export const SESSION_MAX_AGE_S = 12 * 60 * 60;

export type Session = {
  fleetId: string;
  /** Manager's display name, e-mail and company (top bar). */
  name: string;
  email: string;
  company: string;
  /** Account state at sign-in; services re-read the live one (§E gate). */
  accountStatus: FleetAccountStatus;
  signedInAt: string;
  /**
   * Real sign-in only (api_plan.md D6): the API user id. `fleetId` is then the
   * sample fleet whose data the screens show (`lib/api/fleet-state.ts`).
   */
  userId?: string;
  /** Real sign-in only: the API role, TVDE_OPERATOR or FLEET_MANAGER. */
  role?: string;
};

const STATUSES: readonly FleetAccountStatus[] = [
  "PENDING",
  "SUBMITTED",
  "APPROVED",
  "REJECTED",
  "BLOCKED",
];

function toBase64Url(text: string) {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(value: string) {
  const binary = atob(value.replace(/-/g, "+").replace(/_/g, "/"));
  return new TextDecoder().decode(Uint8Array.from(binary, (c) => c.charCodeAt(0)));
}

export function encodeSession(session: Session): string {
  return toBase64Url(JSON.stringify(session));
}

/** A valid session or null — a tampered or outdated cookie counts as signed out. */
export function parseSession(value: string | undefined | null): Session | null {
  if (!value) return null;
  try {
    const raw: unknown = JSON.parse(fromBase64Url(value));
    if (!raw || typeof raw !== "object") return null;
    const s = raw as Record<string, unknown>;
    if (
      typeof s.fleetId !== "string" ||
      !/^FLT-\d+$/.test(s.fleetId) ||
      typeof s.name !== "string" ||
      typeof s.email !== "string" ||
      typeof s.company !== "string" ||
      typeof s.signedInAt !== "string" ||
      !STATUSES.includes(s.accountStatus as FleetAccountStatus)
    ) {
      return null;
    }
    return {
      fleetId: s.fleetId,
      name: s.name,
      email: s.email,
      company: s.company,
      accountStatus: s.accountStatus as FleetAccountStatus,
      signedInAt: s.signedInAt,
      ...(typeof s.userId === "string" ? { userId: s.userId } : {}),
      ...(typeof s.role === "string" ? { role: s.role } : {}),
    };
  } catch {
    return null;
  }
}

// Browser helpers (call from event handlers / effects only).

export function readSessionCookie(): Session | null {
  if (typeof document === "undefined") return null;
  const entry = document.cookie.split("; ").find((c) => c.startsWith(`${SESSION_COOKIE}=`));
  return parseSession(entry?.slice(SESSION_COOKIE.length + 1));
}

export function writeSessionCookie(session: Session) {
  document.cookie = `${SESSION_COOKIE}=${encodeSession(session)}; path=/; max-age=${SESSION_MAX_AGE_S}; samesite=lax`;
}

export function clearSessionCookie() {
  document.cookie = `${SESSION_COOKIE}=; path=/; max-age=0; samesite=lax`;
}
