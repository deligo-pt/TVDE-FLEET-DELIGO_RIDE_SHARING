import { NextResponse, type NextRequest } from "next/server";
import { hasLocale } from "next-intl";
import createMiddleware from "next-intl/middleware";
import { routing } from "@/i18n/routing";
import {
  SIGNUP_PATH,
  canOpen,
  homeFor,
  isGuestPath,
  isOpenPath,
  isPublicPath,
} from "@/lib/account-gate";
import { SESSION_COOKIE, parseSession } from "@/lib/session";
import { finishSession, prepareSession } from "@/lib/api/proxy-session";
import { isApiAuth } from "@/lib/api/config";

// Next 16 "proxy" (formerly middleware).
// 1. next-intl adds the locale prefix — `/` → `/pt`, `/drivers` → `/pt/drivers`.
// 2. Route protection (P5, an optimistic cookie check — fleet_plan.md §E):
//    signed out → login with `?next=`; signed in → only the pages the
//    account state allows (`lib/account-gate.ts`), else that state's home.
//    The layouts repeat the check; services re-check the live state.
// 3. Real sign-in (api_plan.md D3): refresh the API access token first, so the
//    page or server action below never runs with an expired one.
const intl = createMiddleware(routing);

export default async function proxy(request: NextRequest) {
  const update = await prepareSession(request, {
    displayCookie: SESSION_COOKIE,
    requireTokens: isApiAuth(),
  });
  return finishSession(request, route(request), update);
}

function route(request: NextRequest): NextResponse {
  const { pathname, search } = request.nextUrl;
  const [, locale, ...rest] = pathname.split("/");

  // Unprefixed paths are only redirected by next-intl; the next request lands here again.
  if (locale && hasLocale(routing.locales, locale)) {
    const path = `/${rest.join("/")}`.replace(/\/+$/, "") || "/";
    const session = parseSession(request.cookies.get(SESSION_COOKIE)?.value);
    const to = (target: string) =>
      NextResponse.redirect(new URL(`/${locale}${target}`, request.url));

    if (!isPublicPath(path) && !isOpenPath(path)) {
      if (session) {
        if (isGuestPath(path) || !canOpen(session.accountStatus, path))
          return to(homeFor(session.accountStatus));
      } else if (!isGuestPath(path) && path !== SIGNUP_PATH) {
        const login = new URL(`/${locale}/login`, request.url);
        login.searchParams.set("next", `${path}${search}`);
        return NextResponse.redirect(login);
      }
    }
  }

  return intl(request);
}

export const config = {
  // Everything except Next internals, Vercel internals and files with an extension.
  matcher: "/((?!api|_next|_vercel|.*\\..*).*)",
};
