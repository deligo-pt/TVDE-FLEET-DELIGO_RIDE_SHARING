"use client";

import { Bell } from "lucide-react";
import { useState } from "react";
import { useNow, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useFormat } from "@/lib/use-format";
import { cn } from "@/lib/utils";
import { ALERTS } from "./shell-sample";

/** Sample fleet alerts (shell-sample.ts). P18 replaces them with the notifications service. */
export function NotificationsBell() {
  const t = useTranslations("shell");
  const format = useFormat();
  // Alerts are relative to `now`, so server and browser render the same text.
  const now = useNow({ updateInterval: 60_000 }).getTime();

  const [open, setOpen] = useState(false);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={t("notificationsLabel", { count: ALERTS.length })}
          className="relative"
        >
          <Bell />
          <span
            aria-hidden
            className="absolute top-1.5 right-1.5 size-2 rounded-full bg-primary ring-2 ring-background"
          />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <p className="text-dense font-semibold">{t("notifications")}</p>
          <span className="text-caption">{t("newCount", { count: ALERTS.length })}</span>
        </div>
        <ul className="max-h-80 divide-y overflow-y-auto">
          {ALERTS.map((alert) => (
            <li key={alert.id} className="flex gap-3 px-4 py-3">
              <span aria-hidden className={cn("mt-1.5 size-2 shrink-0 rounded-full", alert.tone)} />
              <div className="min-w-0">
                <p className="text-dense">{t(`alerts.${alert.id}`, alert.values)}</p>
                <p className="text-caption">
                  {format.relative(now - alert.minutesAgo * 60_000, now)}
                </p>
              </div>
            </li>
          ))}
        </ul>
        <div className="border-t p-1.5">
          <Link
            href="/notifications"
            onClick={() => setOpen(false)}
            className="flex h-9 items-center justify-center rounded-md text-dense font-medium text-primary outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
          >
            {t("seeAllNotifications")}
          </Link>
        </div>
      </PopoverContent>
    </Popover>
  );
}
