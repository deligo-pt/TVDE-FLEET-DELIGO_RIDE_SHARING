import { cookies, headers } from "next/headers";
import { SESSION_COOKIE, encodeSession, type Session } from "@/lib/session";
import { apiFetch } from "./client";
import { AUTH_PORTAL } from "./config";
import {
  FLEET_MANAGER_ROLE,
  OPERATOR_STATUS_PATH,
  SAMPLE_FLEET_FOR,
  companyOf,
  fleetStateFromApi,
  type ApiOnboardingStatus,
} from "./fleet-state";
import {
  displayCookie,
  fromApiTokens,
  tokenCookies,
  type ApiTokens,
  type CookieWrite,
} from "./tokens";
import type { FleetAccountStatus } from "@/types/fleet";

/**
 * Server-side session helpers shared by the sign-in and signup actions
 * (api_plan.md A1, A2). A plain module, not `"use server"`: its functions
 * must not become actions the browser can call.
 */

export type ApiUser = {
  id: string;
  email: string | null;
  phone: string | null;
  firstName: string | null;
  lastName: string | null;
  /** TVDE_OPERATOR or FLEET_MANAGER here (the `operator` portal). */
  role: string;
  status: string;
};

export async function clientIp() {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip");
}

export async function write(writes: CookieWrite[]) {
  const jar = await cookies();
  for (const { name, value, options } of writes) jar.set(name, value, options);
}

/**
 * The account's state: an Operator's from its onboarding; a Fleet Manager has
 * none (the API admits it only with an ACTIVE membership), so it is approved.
 */
export async function accountStateOf(
  role: string | undefined,
  accessToken: string,
  ip: string | null | undefined,
): Promise<{ accountStatus: FleetAccountStatus; status: ApiOnboardingStatus | null }> {
  if (role === FLEET_MANAGER_ROLE) return { accountStatus: "APPROVED", status: null };
  const status = await apiFetch<ApiOnboardingStatus>(OPERATOR_STATUS_PATH, {
    accessToken,
    clientIp: ip,
  });
  return { accountStatus: fleetStateFromApi(status), status };
}

/** Ends an API session (best effort), e.g. when the sign-in can't be completed. */
export async function apiLogout(
  tokens: { accessToken?: string; refreshToken?: string },
  ip: string | null | undefined,
) {
  await apiFetch("/auth/logout", {
    body: tokens.refreshToken ? { refreshToken: tokens.refreshToken } : {},
    accessToken: tokens.accessToken,
    clientIp: ip,
    portal: AUTH_PORTAL,
  }).catch(() => undefined);
}

/** Login or verified signup → read the state, set our cookies, return the session. */
export async function completeSignIn(
  user: ApiUser,
  apiTokens: ApiTokens,
  ip: string | null | undefined,
  refreshFromCookie?: string,
) {
  const tokens = fromApiTokens(apiTokens, refreshFromCookie);
  try {
    const { accountStatus, status } = await accountStateOf(user.role, tokens.accessToken, ip);
    const email = user.email ?? user.phone ?? "";
    const session: Session = {
      fleetId: SAMPLE_FLEET_FOR[accountStatus],
      name: `${user.firstName ?? ""} ${user.lastName ?? ""}`.trim() || email,
      email,
      company: status ? companyOf(status) : "",
      accountStatus,
      signedInAt: new Date().toISOString(),
      userId: user.id,
      role: user.role,
    };
    const writes = tokenCookies(tokens);
    await write([
      ...writes,
      displayCookie(SESSION_COOKIE, encodeSession(session), writes[1]!.options.maxAge),
    ]);
    return session;
  } catch (error) {
    // Signed in but the state couldn't be read: end that session, don't leave it dangling.
    await apiLogout(tokens, ip);
    throw error;
  }
}
