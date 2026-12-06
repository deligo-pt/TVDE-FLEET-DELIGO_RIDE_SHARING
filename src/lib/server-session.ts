import { cookies } from "next/headers";
import { redirect } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { canOpen, homeFor } from "./account-gate";
import { SESSION_COOKIE, parseSession, type Session } from "./session";

/** The session from the request cookie (server components). */
export async function readServerSession(): Promise<Session | null> {
  return parseSession((await cookies()).get(SESSION_COOKIE)?.value);
}

/**
 * Layout/page guard (fleet_plan.md §E) — repeats the proxy's check, so a page
 * is never rendered for the wrong visitor even if the proxy is bypassed:
 * signed out → login; signed in → only pages the account state allows.
 * `area` is a path the layout serves (e.g. `/dashboard`, `/onboarding`).
 */
export async function requireSession(locale: AppLocale, area: string): Promise<Session> {
  const session = await readServerSession();
  if (!session) return redirect({ href: `/login?next=${encodeURIComponent(area)}`, locale });
  if (!canOpen(session.accountStatus, area))
    return redirect({ href: homeFor(session.accountStatus), locale });
  return session;
}
