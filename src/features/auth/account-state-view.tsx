"use client";

import { Ban, LogOut, Mail, Phone } from "lucide-react";
import { useTranslations } from "next-intl";
import { CONTACT } from "@/components/public/links";
import { ErrorState } from "@/components/feedback/states";
import { useSession } from "@/components/session/session-provider";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useAccountState } from "@/hooks/queries/auth";
import { useFormat } from "@/lib/use-format";
import { AuthHeading } from "./auth-heading";

/** Sign-out button for pages outside the panel shell (blocked, onboarding). */
export function SignOutButton({ variant = "outline" }: { variant?: "outline" | "ghost" }) {
  const t = useTranslations("auth.blocked");
  const { signOut } = useSession();
  return (
    <Button variant={variant} onClick={signOut}>
      <LogOut aria-hidden />
      {t("signOut")}
    </Button>
  );
}

function Loading() {
  return (
    <div className="flex flex-col gap-4" aria-busy>
      <Skeleton className="h-10 w-3/4" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-24" />
    </div>
  );
}

/**
 * `/blocked` (doc §4.1): DeliGo blocked the account — the reason, the date,
 * how to reach support, and signing out. Nothing else opens.
 */
export function BlockedView() {
  const t = useTranslations("auth.blocked");
  const format = useFormat();
  const state = useAccountState();

  if (state.isPending) return <Loading />;
  if (state.isError) return <ErrorState error={state.error} onRetry={() => void state.refetch()} />;
  const { company, block } = state.data;

  return (
    <>
      <span
        className="mb-4 grid size-12 place-items-center rounded-full bg-danger-soft text-destructive"
        aria-hidden
      >
        <Ban className="size-6" />
      </span>
      <AuthHeading title={t("title")} subtitle={t("body", { company })} />
      {block && (
        <section className="flex flex-col gap-1.5 rounded-xl border border-destructive/30 bg-danger-soft p-4">
          <h2 className="text-dense font-semibold text-destructive">{t("reason")}</h2>
          <p className="text-dense">{block.reason}</p>
          <p className="text-caption">{t("since", { date: format.date(block.at) })}</p>
        </section>
      )}
      <section className="mt-6 flex flex-col gap-3">
        <div>
          <h2 className="text-card-title">{t("contactTitle")}</h2>
          <p className="text-dense text-muted-foreground">{t("contactBody")}</p>
        </div>
        <ul className="flex flex-col gap-2">
          <li>
            <a
              href={`mailto:${CONTACT.email}`}
              className="text-dense inline-flex items-center gap-2 font-medium text-primary hover:underline"
            >
              <Mail aria-hidden className="size-4" />
              {CONTACT.email}
            </a>
          </li>
          {CONTACT.phones.map((phone) => (
            <li key={phone.tel}>
              <a
                href={`tel:${phone.tel}`}
                className="text-dense inline-flex items-center gap-2 font-medium text-primary hover:underline"
              >
                <Phone aria-hidden className="size-4" />
                {phone.label}
              </a>
            </li>
          ))}
        </ul>
      </section>
      <div className="mt-8">
        <SignOutButton />
      </div>
    </>
  );
}
