"use client";

import { Building2, FileSignature, KeyRound, LogOut } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { initials } from "@/lib/utils";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useSession } from "@/components/session/session-provider";
import { isApiAuth } from "@/lib/api/config";

/**
 * Fleet manager, company and account shortcuts. No role switcher: one login
 * is one fleet (fleet_doc.md D5). P5 takes the name and company from the
 * session and makes "Log out" end it; until then it is shown disabled.
 */
export function UserMenu() {
  const t = useTranslations();
  const { session, signOut } = useSession();
  const { name, email, company, fleetId } = session;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          className="h-10 gap-2.5 px-1.5 sm:px-2"
          aria-label={t("shell.accountMenu")}
        >
          <Avatar className="size-8">
            <AvatarFallback className="bg-accent text-xs font-semibold text-accent-foreground">
              {initials(name)}
            </AvatarFallback>
          </Avatar>
          <span className="hidden max-w-48 min-w-0 flex-col items-start leading-tight xl:flex">
            <span className="w-full truncate text-dense font-semibold">{name}</span>
            <span className="text-caption w-full truncate">{company}</span>
          </span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72">
        <DropdownMenuLabel className="flex flex-col gap-0.5">
          <span className="text-dense font-semibold text-foreground">{name}</span>
          <span className="text-caption font-normal">{email}</span>
          {/* Real sign-in: no company until onboarding saves one; the sample fleet id means nothing to the manager. */}
          {!session.userId && (
            <span className="text-caption font-normal">
              {company} · {fleetId}
            </span>
          )}
          {session.userId && company && <span className="text-caption font-normal">{company}</span>}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/account/profile">
            <Building2 />
            {t("nav.items.profile")}
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/account/agreement">
            <FileSignature />
            {t("nav.items.agreement")}
          </Link>
        </DropdownMenuItem>
        {/* No change-password endpoint yet (api_plan.md D8). */}
        {!isApiAuth() && (
          <DropdownMenuItem asChild>
            <Link href="/account/password">
              <KeyRound />
              {t("nav.items.password")}
            </Link>
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={signOut}>
          <LogOut />
          {t("shell.logout")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
