"use server";

import { cookies } from "next/headers";
import { ServiceError, isServiceError } from "@/lib/service-error";
import type { Session } from "@/lib/session";
import { actionError, type ActionResult } from "../action-result";
import { apiFetch } from "../client";
import { AUTH_PORTAL, SIGNUP_COOKIE } from "../config";
import { clearedTokenCookies, refreshCookieOf } from "../tokens";
import { clientIp, completeSignIn, type ApiUser } from "../fleet-session";
import type { ApiTokens } from "../tokens";

/**
 * Fleet signup with the e-mail code (api_plan.md A2). Since 6 Dec 2026 a fleet
 * signs up as a TVDE Operator: `/auth/operator/signup` → (resend) →
 * `/auth/verify-otp`, which creates the account and signs it in.
 *
 * Nothing exists in the API's database until the code is verified. The API's
 * `authSessionId` (and the e-mail, which verify needs again) lives in our
 * httpOnly cookie with the timers the screen needs, so a reload lands back on
 * the code step.
 */

/** API limits (Auth.md §10). */
const SESSION_TTL_S = 15 * 60;
const CODE_TTL_S = 5 * 60;
const RESEND_COOLDOWN_S = 60;
const MAX_RESENDS = 3;

type Stored = {
  id: string;
  email: string;
  target: string;
  sentAt: number;
  resends: number;
  startedAt: number;
};

/** What the code step shows. Times are epoch ms. */
export type PendingSignup = {
  maskedTarget: string;
  codeExpiresAt: number;
  resendAt: number;
  resendsLeft: number;
  signupExpiresAt: number;
};

type InitiateData = { authSessionId: string; maskedTarget: string; expiresIn: number };

const encode = (s: Stored) => Buffer.from(JSON.stringify(s)).toString("base64url");
function decode(value: string | undefined): Stored | null {
  if (!value) return null;
  try {
    const s = JSON.parse(Buffer.from(value, "base64url").toString()) as Stored;
    return typeof s.id === "string" && typeof s.email === "string" && typeof s.sentAt === "number"
      ? s
      : null;
  } catch {
    return null;
  }
}

const view = (s: Stored): PendingSignup => ({
  maskedTarget: s.target,
  codeExpiresAt: s.sentAt + CODE_TTL_S * 1000,
  resendAt: s.sentAt + RESEND_COOLDOWN_S * 1000,
  resendsLeft: Math.max(0, MAX_RESENDS - s.resends),
  signupExpiresAt: s.startedAt + SESSION_TTL_S * 1000,
});

async function save(s: Stored) {
  const left = Math.max(1, Math.floor((s.startedAt + SESSION_TTL_S * 1000 - Date.now()) / 1000));
  (await cookies()).set(SIGNUP_COOKIE, encode(s), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: left,
  });
}

async function forget() {
  (await cookies()).set(SIGNUP_COOKIE, "", { path: "/", maxAge: 0 });
}

async function stored(): Promise<Stored> {
  const s = decode((await cookies()).get(SIGNUP_COOKIE)?.value);
  if (!s || s.startedAt + SESSION_TTL_S * 1000 <= Date.now())
    throw new ServiceError("NOT_FOUND", "Signup session expired", "restart");
  return s;
}

/**
 * 429s: `RATE_LIMIT_EXCEEDED` is the general auth limiter (wait and retry);
 * any other 429 is the signup's own rule — on resend the cooldown or the
 * 3-resend limit, on verify 5 wrong codes, which destroys the signup.
 */
const isLimiter = (error: ServiceError) => error.details?.apiCode === "RATE_LIMIT_EXCEEDED";

/** The signup no longer exists at the API: forget it here too, the screen starts again. */
async function restart(error: ServiceError) {
  await forget();
  return new ServiceError(error.code, error.message, "restart", error.details);
}

/** Step 1: e-mail + password → the code is e-mailed. 409 → `email` taken; 422 → the field. */
export async function startSignupAction(input: {
  email: string;
  password: string;
}): Promise<ActionResult<PendingSignup>> {
  try {
    const email = input.email.trim().toLowerCase();
    const data = await apiFetch<InitiateData>("/auth/operator/signup", {
      body: { email, password: input.password },
      clientIp: await clientIp(),
    });
    const now = Date.now();
    const s: Stored = {
      id: data.authSessionId,
      email,
      target: data.maskedTarget,
      sentAt: now,
      resends: 0,
      startedAt: now,
    };
    await save(s);
    return { ok: true, data: view(s) };
  } catch (error) {
    if (isServiceError(error) && error.code === "CONFLICT")
      return actionError(new ServiceError("CONFLICT", error.message, "email", error.details));
    return actionError(error);
  }
}

/** A signup in progress in this browser, or null (the page then shows step 1). */
export async function pendingSignupAction(): Promise<ActionResult<PendingSignup | null>> {
  const s = decode((await cookies()).get(SIGNUP_COOKIE)?.value);
  if (!s || s.startedAt + SESSION_TTL_S * 1000 <= Date.now()) return { ok: true, data: null };
  return { ok: true, data: view(s) };
}

/** A new code. 429 inside the cooldown or after 3 resends. */
export async function resendSignupAction(): Promise<ActionResult<PendingSignup>> {
  try {
    const s = await stored();
    await apiFetch("/auth/operator/resend-otp", {
      body: { authSessionId: s.id },
      clientIp: await clientIp(),
    });
    const next = { ...s, sentAt: Date.now(), resends: s.resends + 1 };
    await save(next);
    return { ok: true, data: view(next) };
  } catch (error) {
    if (isServiceError(error) && error.code === "NOT_FOUND")
      return actionError(await restart(error));
    if (isServiceError(error) && error.code === "RATE_LIMITED" && !isLimiter(error))
      return actionError(new ServiceError(error.code, error.message, "resendLimit", error.details));
    return actionError(error);
  }
}

/** The code → the account is created and signed in (like a login). */
export async function verifySignupAction(code: string): Promise<ActionResult<Session>> {
  try {
    const s = await stored();
    const ip = await clientIp();
    let fromCookie: string | undefined;
    // One verify for every code flow; the API reads which one from the session.
    const data = await apiFetch<{ user: ApiUser; tokens: ApiTokens }>("/auth/verify-otp", {
      body: { authSessionId: s.id, otp: code.trim(), email: s.email, includeRefreshToken: true },
      clientIp: ip,
      portal: AUTH_PORTAL,
      onHeaders: (h) => (fromCookie = refreshCookieOf(h, AUTH_PORTAL)),
    });
    await forget();
    const session = await completeSignIn(data.user, data.tokens, ip, fromCookie);
    return { ok: true, data: session };
  } catch (error) {
    if (isServiceError(error) && error.code === "VALIDATION")
      return actionError(
        new ServiceError(
          "VALIDATION",
          error.message,
          /expired/i.test(error.message) ? "expired" : "code",
          error.details,
        ),
      );
    if (
      isServiceError(error) &&
      (error.code === "NOT_FOUND" || (error.code === "RATE_LIMITED" && !isLimiter(error)))
    )
      return actionError(await restart(error));
    return actionError(error);
  }
}

/** "Use another e-mail": forget this signup (and any half session). */
export async function cancelSignupAction(): Promise<ActionResult<null>> {
  await forget();
  const jar = await cookies();
  for (const w of clearedTokenCookies()) if (jar.get(w.name)) jar.set(w.name, w.value, w.options);
  return { ok: true, data: null };
}
