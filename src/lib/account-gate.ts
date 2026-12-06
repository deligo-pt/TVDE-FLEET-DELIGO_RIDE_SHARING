import type { FleetAccountStatus } from "@/types/fleet";

/**
 * Which pages each kind of visitor may open (fleet_plan.md §E, doc §4.1).
 * Pure functions: the proxy, the layouts and the login page share them. Paths
 * are without the locale prefix (`/dashboard`, not `/pt/dashboard`).
 * Sub-users (doc D5) would add a role check here, not in screens.
 */

const matches = (path: string, list: readonly string[]) =>
  list.some((p) => path === p || (p !== "/" && path.startsWith(`${p}/`)));

/** The public website (P5W) and dev pages: open to everyone, signed in or not. */
export const PUBLIC_PATHS = [
  "/",
  "/about-us",
  "/learn-more",
  "/cities",
  "/contact-us",
  "/security",
  "/privacy-policy",
  "/terms-of-service",
  "/cookies-policy",
  "/design-system",
] as const;
/** Signed-out pages: a signed-in visitor is sent to their home instead. */
export const GUEST_PATHS = ["/login", "/forgot-password"] as const;
/** Open with or without a session (an e-mailed link may be opened while signed in). */
export const OPEN_PATHS = ["/reset-password"] as const;
/** `/onboarding` itself is the sign-up start for guests (P6); its steps need a session. */
export const SIGNUP_PATH = "/onboarding";
export const BLOCKED_PATH = "/blocked";
export const STATUS_PATH = "/onboarding/status";

export const isPublicPath = (path: string) =>
  PUBLIC_PATHS.some((p) => path === p) || matches(path, ["/design-system"]);
export const isGuestPath = (path: string) => matches(path, GUEST_PATHS);
export const isOpenPath = (path: string) => matches(path, OPEN_PATHS);
const isOnboarding = (path: string) => matches(path, [SIGNUP_PATH]);

/** Where a fleet in this state starts after signing in (or lands when it opens a page it can't). */
export function homeFor(status: FleetAccountStatus): string {
  switch (status) {
    case "APPROVED":
      return "/dashboard";
    case "PENDING":
      return SIGNUP_PATH;
    case "SUBMITTED":
    case "REJECTED":
      return STATUS_PATH;
    case "BLOCKED":
      return BLOCKED_PATH;
  }
}

/**
 * May a signed-in fleet in this state open this private page?
 * - APPROVED: the panel; not onboarding or the blocked page.
 * - PENDING: the onboarding steps (not the status page — nothing is sent yet).
 * - SUBMITTED: the status page only (read-only summary).
 * - REJECTED: the status page and the steps (P6 lets it fix only the named ones).
 * - BLOCKED: the blocked page only.
 */
export function canOpen(status: FleetAccountStatus, path: string): boolean {
  switch (status) {
    case "APPROVED":
      return !isOnboarding(path) && !matches(path, [BLOCKED_PATH]);
    case "PENDING":
      return isOnboarding(path) && !matches(path, [STATUS_PATH]);
    case "SUBMITTED":
      return matches(path, [STATUS_PATH]);
    case "REJECTED":
      return isOnboarding(path);
    case "BLOCKED":
      return matches(path, [BLOCKED_PATH]);
  }
}

/**
 * `?next=` after login: only an in-app path (no `//evil.com`, no scheme), and
 * only one this account may open — else its home.
 */
export function safeNextPath(value: string | undefined | null): string | null {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\"))
    return null;
  return value;
}

export function landingFor(status: FleetAccountStatus, next: string | null): string {
  if (next) {
    const path = next.split(/[?#]/)[0] ?? next;
    if (!isGuestPath(path) && (isPublicPath(path) || isOpenPath(path) || canOpen(status, path)))
      return next;
  }
  return homeFor(status);
}
