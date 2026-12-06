"use client";

import { useMemo } from "react";
import { parseAsString, parseAsStringLiteral, useQueryStates } from "nuqs";
import { useTranslations } from "next-intl";
import { DateRangeFilter } from "@/components/data/filter-bar";
import { useSession } from "@/components/session/session-provider";
import {
  useAttention,
  useDashboardStats,
  useTopDrivers,
  useTrends,
} from "@/hooks/queries/dashboard";
import { DATE_PRESETS, resolveDateRange } from "@/lib/date-range";
import { useFormat } from "@/lib/use-format";
import { KpiGrid, KpiGridError, KpiGridSkeleton, periodQuery } from "./kpi-grid";
import {
  AttentionCard,
  CompositionCard,
  DriverStatusCard,
  EarningsTrendCard,
  RidesTrendCard,
  ShortcutsCard,
  TopDriversCard,
} from "./panels";

/**
 * Dashboard (doc §7.2). The period lives in the URL (`?range=7d`,
 * `?range=custom&from=…&to=…`, default today) so a view can be shared and
 * survives a reload; every period widget reads the same one and passes it on
 * to the list it links to.
 */
const periodParsers = {
  range: parseAsStringLiteral(DATE_PRESETS).withDefault("today"),
  from: parseAsString,
  to: parseAsString,
};

export function Dashboard() {
  const t = useTranslations();
  const f = useFormat();
  const { session } = useSession();
  const [{ range, from, to }, setPeriod] = useQueryStates(periodParsers, {
    history: "replace",
    clearOnDefault: true,
    scroll: false,
  });
  // Recomputed only when the URL changes, so the query keys stay stable.
  const period = useMemo(() => resolveDateRange(range, from, to), [range, from, to]);
  const query = useMemo(() => periodQuery(range, from, to), [range, from, to]);

  const stats = useDashboardStats(period);
  const trends = useTrends(period);
  const top = useTopDrivers(period);
  const attention = useAttention();
  const firstName = session?.name.split(" ")[0];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="text-page-title">
            {firstName ? t("dashboard.hello", { name: firstName }) : t("nav.items.dashboard")}
          </h1>
          <p className="text-dense text-muted-foreground">
            {stats.data
              ? f.dateShort(stats.data.from) === f.dateShort(stats.data.to)
                ? t("dashboard.subtitleDay", {
                    company: session?.company ?? "",
                    date: f.date(stats.data.from),
                  })
                : t("dashboard.subtitlePeriod", {
                    company: session?.company ?? "",
                    from: f.dateShort(stats.data.from),
                    to: f.dateShort(stats.data.to),
                  })
              : t("dashboard.subtitle")}
          </p>
        </div>
        <DateRangeFilter
          label={t("dashboard.period")}
          preset={range}
          from={from}
          to={to}
          allowAny={false}
          onChange={(v) => void setPeriod({ range: v.range ?? "today", from: v.from, to: v.to })}
        />
      </div>

      {stats.isPending ? (
        <KpiGridSkeleton />
      ) : stats.data === undefined ? (
        <KpiGridError error={stats.error} onRetry={() => void stats.refetch()} />
      ) : (
        <KpiGrid stats={stats.data} period={query} fetching={stats.isFetching} />
      )}

      <div className="grid gap-4 *:min-w-0 lg:grid-cols-2">
        <RidesTrendCard query={trends} period={query} />
        <EarningsTrendCard query={trends} period={query} />
      </div>

      <div className="grid gap-4 *:min-w-0 lg:grid-cols-2 xl:grid-cols-3">
        <DriverStatusCard query={stats} />
        <CompositionCard query={stats} />
        <div className="lg:col-span-2 xl:col-span-1">
          <AttentionCard query={attention} />
        </div>
      </div>

      <div className="grid gap-4 *:min-w-0 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <TopDriversCard query={top} />
        </div>
        <ShortcutsCard />
      </div>
    </div>
  );
}
