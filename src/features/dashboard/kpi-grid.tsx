"use client";

import type { LucideIcon } from "lucide-react";
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  CircleDollarSign,
  Gauge,
  Radio,
  Route,
  Star,
} from "lucide-react";
import { useTranslations } from "next-intl";
import type { DashboardStats } from "@/types/dashboard";
import { ErrorState } from "@/components/feedback/states";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import { useFormat } from "@/lib/use-format";
import { cn } from "@/lib/utils";

/**
 * The six cards of doc §7.2. Each card links to the list it was counted from
 * (same filter, same period), so the number and the list agree. "Now" cards
 * (online, availability) ignore the period.
 */
type Kpi = {
  id: "rides" | "online" | "availability" | "earnings" | "completion" | "rating";
  icon: LucideIcon;
  value: string;
  sub?: string;
  delta?: { current: number; previous: number };
  href: string;
};

/** `?range=7d` or `?range=custom&from=…&to=…`, so the list opens on the same period. */
export function periodQuery(range: string, from: string | null, to: string | null) {
  const query = new URLSearchParams({ range });
  if (range === "custom") {
    if (from) query.set("from", from);
    if (to) query.set("to", to);
  }
  return query;
}

export function withQuery(path: string, params: Record<string, string>, period?: URLSearchParams) {
  const query = new URLSearchParams(params);
  period?.forEach((value, key) => query.set(key, value));
  const text = query.toString();
  return text ? `${path}?${text}` : path;
}

function Delta({ current, previous }: { current: number; previous: number }) {
  const t = useTranslations("dashboard.delta");
  const f = useFormat();
  if (previous <= 0) return null;
  const change = (current - previous) / previous;
  if (Math.abs(change) < 0.005) return <span className="text-caption">{t("same")}</span>;
  const up = change > 0;
  const Icon = up ? ArrowUp : ArrowDown;
  const percent = f.percent(Math.abs(change), 0);
  return (
    <span
      className={cn(
        "text-caption inline-flex items-center gap-0.5 font-medium",
        up ? "text-success" : "text-destructive",
      )}
      aria-label={t(up ? "up" : "down", { percent })}
    >
      <Icon aria-hidden className="size-3" />
      {percent}
      <span className="font-normal text-muted-foreground">&nbsp;{t("vsPrevious")}</span>
    </span>
  );
}

function KpiCard({ kpi }: { kpi: Kpi }) {
  const t = useTranslations("dashboard.kpi");
  const label = t(`${kpi.id}.label`);
  return (
    <Link
      href={kpi.href}
      className="group/kpi block h-full rounded-xl outline-none"
      aria-label={`${label}: ${kpi.value}`}
      data-testid={`kpi-${kpi.id}`}
    >
      <Card
        size="sm"
        className="h-full gap-3 px-4 transition-shadow group-hover/kpi:shadow-md group-hover/kpi:ring-primary/40 group-focus-visible/kpi:ring-2 group-focus-visible/kpi:ring-ring"
      >
        <div className="flex items-start justify-between gap-3">
          <p className="text-dense font-medium text-muted-foreground">{label}</p>
          <span
            aria-hidden
            className="grid size-8 shrink-0 place-items-center rounded-lg bg-accent text-accent-foreground"
          >
            <kpi.icon className="size-4" />
          </span>
        </div>
        <p className="tabular text-3xl font-bold tracking-tight">{kpi.value}</p>
        <div className="text-caption flex min-h-4 flex-wrap items-center gap-x-2 gap-y-0.5">
          {kpi.delta && <Delta {...kpi.delta} />}
          {kpi.sub && <span>{kpi.sub}</span>}
          <ArrowRight
            aria-hidden
            className="ml-auto size-3.5 -translate-x-1 opacity-0 transition-[opacity,translate] group-hover/kpi:translate-x-0 group-hover/kpi:opacity-100 group-focus-visible/kpi:translate-x-0 group-focus-visible/kpi:opacity-100 motion-reduce:transition-none"
          />
        </div>
      </Card>
    </Link>
  );
}

export function KpiGrid({
  stats,
  period,
  fetching,
}: {
  stats: DashboardStats;
  period: URLSearchParams;
  fetching: boolean;
}) {
  const t = useTranslations("dashboard.kpi");
  const f = useFormat();
  const { rides, drivers, earnings, rating } = stats;
  const ratio = (part: number, whole: number) => (whole ? f.percent(part / whole, 0) : "—");

  const kpis: Kpi[] = [
    {
      id: "rides",
      icon: Route,
      value: f.number(rides.total),
      sub: drivers.active
        ? t("rides.sub", { average: f.number(rides.total / drivers.active, { decimals: 1 }) })
        : undefined,
      delta: { current: rides.total, previous: rides.previousTotal },
      href: withQuery("/rides", {}, period),
    },
    {
      id: "online",
      icon: Radio,
      value: f.number(drivers.online),
      sub: drivers.active
        ? t("online.sub", { percent: ratio(drivers.online, drivers.active), total: drivers.active })
        : t("online.none"),
      href: withQuery("/drivers", { status: "active", online: "true" }),
    },
    {
      id: "availability",
      icon: Gauge,
      value: ratio(drivers.free, drivers.online),
      sub: drivers.online
        ? t("availability.sub", { free: drivers.free, online: drivers.online })
        : t("availability.none"),
      href: "/live",
    },
    {
      id: "earnings",
      icon: CircleDollarSign,
      value: f.eur(earnings.fleetCents),
      delta: { current: earnings.fleetCents, previous: earnings.previousFleetCents },
      sub: earnings.previousFleetCents ? undefined : t("earnings.sub"),
      href: withQuery("/earnings", {}, period),
    },
    {
      id: "completion",
      icon: CheckCircle2,
      value: ratio(rides.completed, rides.total),
      sub: rides.total
        ? t("completion.sub", { completed: rides.completed, total: rides.total })
        : t("completion.none"),
      href: withQuery("/rides", { tab: "completed" }, period),
    },
    {
      id: "rating",
      icon: Star,
      value: rating.average === null ? "—" : f.number(rating.average, { decimals: 2 }),
      sub: t("rating.sub", { count: rating.reviews }),
      href: withQuery("/reviews", {}, period),
    },
  ];

  return (
    <div
      className={cn(
        "grid gap-3 transition-opacity sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6",
        fetching && "opacity-60",
      )}
      aria-busy={fetching}
    >
      {kpis.map((kpi) => (
        <KpiCard key={kpi.id} kpi={kpi} />
      ))}
    </div>
  );
}

export function KpiGridSkeleton() {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6" aria-hidden>
      {Array.from({ length: 6 }, (_, i) => (
        <Skeleton key={i} className="h-[7.5rem] rounded-xl" />
      ))}
    </div>
  );
}

export function KpiGridError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return (
    <Card>
      <ErrorState error={error} onRetry={onRetry} className="py-10" />
    </Card>
  );
}
