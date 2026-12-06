"use client";

import { CalendarClock, Siren } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { useAttention } from "@/hooks/queries/dashboard";
import type { AttentionKind } from "@/types/dashboard";

/** The two kinds the top bar shows; the dashboard lists them all. */
const CHIPS: Partial<
  Record<AttentionKind, { id: "sos" | "expiring"; tone: "danger" | "warning" }>
> = {
  SOS_OPEN: { id: "sos", tone: "danger" },
  DOCUMENTS_EXPIRING: { id: "expiring", tone: "warning" },
};
const ICONS = { sos: Siren, expiring: CalendarClock } as const;
const TONES = {
  danger: "border-danger/30 bg-danger-soft text-danger hover:border-danger/60",
  warning: "border-warning/30 bg-warning-soft text-warning hover:border-warning/60",
} as const;

/**
 * "Needs attention" chips in the top bar (fleet_plan.md §F): open emergency
 * alerts and documents expiring in 30 days, each linking to its filtered list.
 * From 1280 px as icon + count (full text in the tooltip and for screen
 * readers), with the text from 1536 px; below 1280 px the bell carries them.
 * Counts come from the dashboard's attention service (same request, P7).
 */
export function AttentionStrip() {
  const t = useTranslations("shell.attention");
  const attention = useAttention();
  const items = (attention.data ?? []).flatMap((a) => {
    const chip = CHIPS[a.kind];
    return chip ? [{ ...chip, count: a.count, href: a.href }] : [];
  });
  if (!items.length) return null;

  return (
    <ul aria-label={t("label")} className="hidden items-center gap-2 xl:flex">
      {items.map((item) => {
        const Icon = ICONS[item.id];
        const text = t(item.id, { count: item.count });
        return (
          <li key={item.id}>
            <Link
              href={item.href}
              aria-label={text}
              title={text}
              className={cn(
                "flex h-8 items-center gap-1.5 rounded-full border px-3 text-caption font-semibold whitespace-nowrap tabular-nums transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                TONES[item.tone],
              )}
            >
              <Icon aria-hidden className="size-3.5" />
              <span aria-hidden className="2xl:hidden">
                {item.count}
              </span>
              <span aria-hidden className="hidden 2xl:inline">
                {text}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
