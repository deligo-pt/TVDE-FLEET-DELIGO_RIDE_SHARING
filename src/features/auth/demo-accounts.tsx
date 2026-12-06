"use client";

import { KeyRound, RotateCcw } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import type { DemoAccount } from "@/types/auth";
import { StatusBadge } from "@/components/badges/status-badge";
import { ErrorState } from "@/components/feedback/states";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { useDemoAccounts } from "@/hooks/queries/auth";
import { useMounted } from "@/lib/use-mounted";
import { initials } from "@/lib/utils";
import { DEMO_WRONG_PASSWORD, resetAuthDemo } from "@/services/auth";
import { useDemoSettings } from "@/stores/demo-settings";

/**
 * Prototype only (fleet_plan.md P5): one account per account state, so
 * every gate can be tried. Picking one fills the form; the wrong-password
 * button fills a password that always fails, to show the lock.
 */
export function DemoAccounts({
  onPick,
  onWrongPassword,
}: {
  onPick: (email: string) => void;
  onWrongPassword: (password: string) => void;
}) {
  const t = useTranslations();
  const accounts = useDemoAccounts();
  const mounted = useMounted();
  const { shortSessions, setShortSessions } = useDemoSettings();

  return (
    <Card className="mt-8 gap-4 py-4" data-testid="demo-accounts">
      <CardHeader className="px-4">
        <CardTitle className="text-dense font-semibold">{t("auth.demo.title")}</CardTitle>
        <CardDescription className="text-caption">{t("auth.demo.hint")}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-1 px-2">
        {accounts.isPending && (
          <div className="flex flex-col gap-2 px-2" aria-busy>
            {Array.from({ length: 6 }, (_, i) => (
              <Skeleton key={i} className="h-11" />
            ))}
          </div>
        )}
        {accounts.isError && (
          <ErrorState
            error={accounts.error}
            onRetry={() => void accounts.refetch()}
            className="py-6"
          />
        )}
        <ul className="flex flex-col">
          {accounts.data?.map((account) => (
            <AccountRow key={account.fleetId} account={account} onPick={onPick} />
          ))}
        </ul>
        <Separator className="my-2" />
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-2 py-1">
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="text-dense font-medium">{t("auth.demo.wrongTitle")}</span>
            <span className="text-caption">
              {t("auth.demo.wrongHint", { password: DEMO_WRONG_PASSWORD })}
            </span>
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onWrongPassword(DEMO_WRONG_PASSWORD)}
          >
            <KeyRound aria-hidden />
            {t("auth.demo.wrongFill")}
          </Button>
        </div>
        <Separator className="my-2" />
        <label className="flex items-start gap-3 px-2 py-1">
          <Switch
            checked={mounted && shortSessions}
            onCheckedChange={setShortSessions}
            className="mt-0.5"
            aria-describedby="short-sessions-hint"
          />
          <span className="flex flex-col gap-0.5">
            <span className="text-dense font-medium">{t("auth.demo.shortSessions")}</span>
            <span id="short-sessions-hint" className="text-caption">
              {t("auth.demo.shortSessionsHint")}
            </span>
          </span>
        </label>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="mt-1 self-start"
          onClick={() =>
            void resetAuthDemo().then(() => {
              void accounts.refetch();
              toast.success(t("auth.demo.resetDone"));
            })
          }
        >
          <RotateCcw aria-hidden />
          {t("auth.demo.reset")}
        </Button>
      </CardContent>
    </Card>
  );
}

function AccountRow({
  account,
  onPick,
}: {
  account: DemoAccount;
  onPick: (email: string) => void;
}) {
  const t = useTranslations();
  return (
    <li>
      <button
        type="button"
        onClick={() => onPick(account.email)}
        className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        <Avatar className="size-8">
          <AvatarFallback className="bg-accent text-xs font-semibold text-accent-foreground">
            {initials(account.name)}
          </AvatarFallback>
        </Avatar>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-dense truncate font-medium">
            {account.company}
            {/* Account-state rows say it with the badge; the others say what they show. */}
            {account.role !== "state" && (
              <span className="font-normal text-muted-foreground">
                {" "}
                · {t(`auth.demo.roles.${account.role}`)}
              </span>
            )}
          </span>
          <span className="text-caption truncate">
            {account.name} · {account.email}
          </span>
        </span>
        <StatusBadge kind="fleetAccount" value={account.accountStatus} className="shrink-0" />
      </button>
    </li>
  );
}
