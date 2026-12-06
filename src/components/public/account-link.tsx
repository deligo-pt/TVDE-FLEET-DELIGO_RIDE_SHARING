"use client";

import { useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { homeFor } from "@/lib/account-gate";
import { SESSION_COOKIE, readSessionCookie } from "@/lib/session";
import { LOGIN_HREF } from "./links";

// The public pages are static, so the session is read in the browser: the
// server snapshot is "signed out" and signed-in visitors see the swap on hydration.
const subscribe = () => () => undefined;
const cookieSnapshot = () =>
  document.cookie.includes(`${SESSION_COOKIE}=`) ? (readSessionCookie()?.accountStatus ?? null) : null;

/** Navbar *Log in* — or *Dashboard* (the account state's home) when signed in. */
export function AccountLink({
  variant,
  className,
  onClick,
}: {
  variant: "ghost" | "outline";
  className?: string;
  onClick?: () => void;
}) {
  const t = useTranslations("public.nav");
  const status = useSyncExternalStore(subscribe, cookieSnapshot, () => null);
  return (
    <Button asChild variant={variant} className={className}>
      <Link href={status ? homeFor(status) : LOGIN_HREF} onClick={onClick}>
        {status ? t("dashboard") : t("login")}
      </Link>
    </Button>
  );
}
