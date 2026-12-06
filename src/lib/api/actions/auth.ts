"use server";

import { cookies } from "next/headers";
import { after } from "next/server";
import type { AccountState } from "@/types/auth";
import { ServiceError, isServiceError } from "@/lib/service-error";
import { SESSION_COOKIE, parseSession, type Session } from "@/lib/session";
import { actionError, type ActionResult } from "../action-result";
import { apiFetch } from "../client";
import { ACCESS_COOKIE, AUTH_PORTAL, REFRESH_COOKIE } from "../config";
import { companyOf } from "../fleet-state";
import {
  accountStateOf,
  apiLogout,
  clientIp,
  completeSignIn,
  write,
  type ApiUser,
} from "../fleet-session";
import { clearedCookie, clearedTokenCookies, refreshCookieOf, type ApiTokens } from "../tokens";

/**
 * Fleet sign-in, sign-out and account state against the real API (api_plan.md
 * A1). Server actions: the tokens are set as httpOnly cookies here and never
 * reach the browser (D1). Each returns an `ActionResult`; `services/auth.ts`
 * turns it back into data or a `ServiceError`.
 */

/**
 * The login form's errors, named by `field` like the demo's (`credentials`):
 * 401 → wrong e-mail or password; 403 "not authorized to sign in to this app"
 * → `wrongApp` (a driver, customer or admin account); any other 403 →
 * `blocked` (suspended, deactivated, pending).
 */
function loginError(error: unknown): unknown {
  if (!isServiceError(error)) return error;
  if (error.code === "UNAUTHORIZED")
    return new ServiceError("VALIDATION", error.message, "credentials", error.details);
  if (error.code === "FORBIDDEN")
    return new ServiceError(
      "FORBIDDEN",
      error.message,
      /not authorized to sign in/i.test(error.message) ? "wrongApp" : "blocked",
      error.details,
    );
  return error;
}

export async function signInAction(input: {
  email: string;
  password: string;
  rememberMe: boolean;
}): Promise<ActionResult<Session>> {
  try {
    const ip = await clientIp();
    let fromCookie: string | undefined;
    // One login for every role since 6 Dec 2026; the portal admits Operators
    // and Fleet Managers (others → 403 "not authorized to sign in").
    const login = await apiFetch<{ user: ApiUser; tokens: ApiTokens }>("/auth/login", {
      body: {
        email: input.email.trim(),
        password: input.password,
        rememberMe: input.rememberMe,
        includeRefreshToken: true,
      },
      clientIp: ip,
      portal: AUTH_PORTAL,
      onHeaders: (h) => (fromCookie = refreshCookieOf(h, AUTH_PORTAL)),
    });
    return { ok: true, data: await completeSignIn(login.user, login.tokens, ip, fromCookie) };
  } catch (error) {
    return actionError(loginError(error));
  }
}

/**
 * Clears our cookies and answers at once; the API logout (best effort) runs
 * after the response (`after`, 6 Dec 2026). It took 0.5–1.5 s from here and
 * the manager waited on it for nothing: the tokens are already read, and
 * without our cookies nothing can use or refresh them again.
 */
export async function signOutAction(): Promise<ActionResult<null>> {
  const jar = await cookies();
  const accessToken = jar.get(ACCESS_COOKIE)?.value;
  const refreshToken = jar.get(REFRESH_COOKIE)?.value;
  const ip = await clientIp();
  await write([...clearedTokenCookies(), clearedCookie(SESSION_COOKIE)]);
  if (accessToken || refreshToken) after(() => apiLogout({ accessToken, refreshToken }, ip));
  return { ok: true, data: null };
}

/** The blocked / registration-status pages: the live state from the API. */
export async function accountStateAction(): Promise<ActionResult<AccountState>> {
  try {
    const jar = await cookies();
    const accessToken = jar.get(ACCESS_COOKIE)?.value;
    const session = parseSession(jar.get(SESSION_COOKIE)?.value);
    if (!accessToken || !session) throw new ServiceError("UNAUTHORIZED", "No session");
    const { accountStatus, status } = await accountStateOf(
      session.role,
      accessToken,
      await clientIp(),
    );
    const operator = status?.operator;
    return {
      ok: true,
      data: {
        fleetId: session.fleetId,
        company: (status && companyOf(status)) || session.company,
        accountStatus,
        rejection:
          accountStatus === "REJECTED" && operator
            ? {
                reason: operator.rejectionReason ?? "",
                steps: [],
                at: operator.reviewedAt ?? operator.updatedAt,
              }
            : undefined,
        submittedAt: operator?.submittedAt ?? undefined,
      },
    };
  } catch (error) {
    return actionError(error);
  }
}
