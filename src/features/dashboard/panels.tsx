"use client";

import type { LucideIcon } from "lucide-react";
import {
  BadgeCheck,
  Banknote,
  Car,
  ChevronRight,
  CircleCheckBig,
  FileWarning,
  FileX,
  Map,
  Plus,
  Siren,
  Star,
  UserPlus,
  UserRoundSearch,
} from "lucide-react";
import type { UseQueryResult } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import type {
  AttentionItem,
  AttentionKind,
  DashboardStats,
  TopDriver,
  TopDrivers,
  TrendPoint,
} from "@/types/dashboard";
import { DonutChart, EarningsChart, RidesChart } from "@/components/charts/lazy-charts";
import { EmptyState, ErrorState } from "@/components/feedback/states";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Link } from "@/i18n/navigation";
import { useFormat } from "@/lib/use-format";
import { cn } from "@/lib/utils";
import { withQuery } from "./kpi-grid";

function Frame({
  title,
  description,
  action,
  children,
  className,
  testId,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  testId?: string;
}) {
  return (
    <Card className={cn("h-full", className)} data-testid={testId}>
      <CardHeader className="flex flex-row items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <CardTitle className="text-card-title">{title}</CardTitle>
          {description && <CardDescription>{description}</CardDescription>}
        </div>
        {action}
      </CardHeader>
      <CardContent className="flex-1">{children}</CardContent>
    </Card>
  );
}

function QueryBody<T>({
  query,
  skeleton,
  children,
}: {
  query: UseQueryResult<T>;
  skeleton: React.ReactNode;
  children: (data: T) => React.ReactNode;
}) {
  if (query.isPending) return <>{skeleton}</>;
  if (query.data === undefined)
    return <ErrorState error={query.error} onRetry={() => void query.refetch()} className="py-6" />;
  return (
    <div className={cn("h-full transition-opacity", query.isFetching && "opacity-60")}>
      {children(query.data)}
    </div>
  );
}

const ChartSkeleton = () => <Skeleton className="h-64 w-full" aria-hidden />;

// ── Trends ──────────────────────────────────────────────────────────────

function TrendCard({
  query,
  kind,
  period,
}: {
  query: UseQueryResult<TrendPoint[]>;
  kind: "rides" | "earnings";
  period: URLSearchParams;
}) {
  const t = useTranslations("dashboard");
  const f = useFormat();
  const total = query.data?.reduce(
    (s, p) => s + (kind === "rides" ? p.completed + p.cancelled : p.earningsCents),
    0,
  );
  return (
    <Frame
      title={t(`charts.${kind}Title`)}
      description={
        total === undefined
          ? t(`charts.${kind}Hint`)
          : kind === "rides"
            ? t("charts.ridesTotal", { count: total })
            : t("charts.earningsTotal", { amount: f.eur(total) })
      }
      action={
        <Button asChild variant="ghost" size="sm">
          <Link href={withQuery(kind === "rides" ? "/rides" : "/earnings", {}, period)}>
            {t("open")}
            <ChevronRight aria-hidden />
          </Link>
        </Button>
      }
      testId={`trend-${kind}`}
    >
      <QueryBody query={query} skeleton={<ChartSkeleton />}>
        {(points) =>
          total === 0 ? (
            <EmptyState
              title={t(`charts.${kind}Empty`)}
              description={t("charts.emptyHint")}
              className="h-64 py-0"
            />
          ) : (
            <div className="h-64">
              {kind === "rides" ? (
                <RidesChart points={points} />
              ) : (
                <EarningsChart points={points} />
              )}
            </div>
          )
        }
      </QueryBody>
    </Frame>
  );
}

export const RidesTrendCard = (p: {
  query: UseQueryResult<TrendPoint[]>;
  period: URLSearchParams;
}) => <TrendCard {...p} kind="rides" />;
export const EarningsTrendCard = (p: {
  query: UseQueryResult<TrendPoint[]>;
  period: URLSearchParams;
}) => <TrendCard {...p} kind="earnings" />;

// ── Donuts ──────────────────────────────────────────────────────────────

function Legend({
  rows,
}: {
  rows: {
    key: string;
    label: string;
    value: number;
    colour: string;
    href: string;
    extra?: string;
  }[];
}) {
  const f = useFormat();
  const total = rows.reduce((s, r) => s + r.value, 0);
  return (
    <ul className="flex w-full min-w-0 flex-col gap-1">
      {rows.map((r) => (
        <li key={r.key}>
          <Link
            href={r.href}
            className="flex items-center gap-2.5 rounded-md px-2 py-1.5 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span
              aria-hidden
              className="size-2.5 shrink-0 rounded-full"
              style={{ background: r.colour }}
            />
            <span className="text-dense flex-1 truncate">{r.label}</span>
            <span className="text-dense font-semibold tabular-nums">{f.number(r.value)}</span>
            <span className="text-caption w-10 text-right tabular-nums">
              {total ? f.percent(r.value / total, 0) : "—"}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function DonutSkeleton() {
  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row" aria-hidden>
      <Skeleton className="size-32 rounded-full" />
      <div className="flex w-full flex-col gap-2">
        <Skeleton className="h-6" />
        <Skeleton className="h-6" />
        <Skeleton className="h-6" />
      </div>
    </div>
  );
}

export function DriverStatusCard({ query }: { query: UseQueryResult<DashboardStats> }) {
  const t = useTranslations("dashboard.driverStatus");
  return (
    <Frame title={t("title")} description={t("hint")} testId="driver-status">
      <QueryBody query={query} skeleton={<DonutSkeleton />}>
        {({ drivers }) => {
          const rows = [
            { key: "free" as const, value: drivers.free, colour: "var(--chart-3)", href: "/live" },
            {
              key: "onRide" as const,
              value: drivers.onRide,
              colour: "var(--chart-2)",
              href: "/rides?tab=ongoing",
            },
            {
              key: "offline" as const,
              value: drivers.active - drivers.online,
              colour: "var(--chart-5)",
              href: "/drivers?status=active&online=false",
            },
          ].map((r) => ({ ...r, label: t(r.key) }));
          return (
            <div className="flex flex-col items-center gap-4 sm:flex-row">
              <DonutChart slices={rows} total={String(drivers.active)} caption={t("drivers")} />
              <Legend rows={rows} />
            </div>
          );
        }}
      </QueryBody>
    </Frame>
  );
}

const CATEGORY_COLOURS = {
  ECONOMY: "var(--chart-3)",
  COMFORT: "var(--chart-2)",
  PREMIUM: "var(--chart-1)",
};

export function CompositionCard({ query }: { query: UseQueryResult<DashboardStats> }) {
  const t = useTranslations();
  const f = useFormat();
  return (
    <Frame
      title={t("dashboard.composition.title")}
      description={t("dashboard.composition.hint")}
      testId="composition"
    >
      <QueryBody query={query} skeleton={<DonutSkeleton />}>
        {({ vehicles }) => {
          const rows = (["ECONOMY", "COMFORT", "PREMIUM"] as const).map((category) => ({
            key: category,
            label: t(`enums.rideCategory.${category}`),
            value: vehicles.byCategory[category],
            colour: CATEGORY_COLOURS[category],
            href: `/vehicles?approval=APPROVED&category=${category}`,
          }));
          return (
            <div className="flex flex-col gap-3">
              <div className="flex flex-col items-center gap-4 sm:flex-row">
                <DonutChart
                  slices={rows}
                  total={String(vehicles.total)}
                  caption={t("dashboard.composition.vehicles")}
                />
                <Legend rows={rows} />
              </div>
              <Link
                href="/vehicles?approval=APPROVED&electric=true"
                className="text-dense flex items-center gap-2 rounded-md border px-3 py-2 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="flex-1">{t("dashboard.composition.electric")}</span>
                <span className="font-semibold tabular-nums">{f.number(vehicles.electric)}</span>
                <span className="text-caption tabular-nums">
                  {vehicles.total ? f.percent(vehicles.electric / vehicles.total, 0) : "—"}
                </span>
              </Link>
            </div>
          );
        }}
      </QueryBody>
    </Frame>
  );
}

// ── Needs attention ─────────────────────────────────────────────────────

const ATTENTION_ICON: Record<AttentionKind, LucideIcon> = {
  SOS_OPEN: Siren,
  SETTLEMENT_FAILED: Banknote,
  DOCUMENTS_EXPIRING: FileWarning,
  DOCUMENTS_REJECTED: FileX,
  SETTLEMENT_WAITING: Banknote,
  DRIVERS_UNDER_REVIEW: UserRoundSearch,
  VEHICLES_PENDING: Car,
};
const SEVERITY = {
  danger: "bg-danger-soft text-destructive",
  warning: "bg-warning-soft text-warning",
  info: "bg-info-soft text-info",
} as const;

export function AttentionCard({ query }: { query: UseQueryResult<AttentionItem[]> }) {
  const t = useTranslations("dashboard.attention");
  const f = useFormat();
  return (
    <Frame title={t("title")} description={t("hint")} testId="attention">
      <QueryBody
        query={query}
        skeleton={
          <div className="flex flex-col gap-2" aria-hidden>
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-12" />
            ))}
          </div>
        }
      >
        {(items) =>
          items.length === 0 ? (
            <EmptyState
              icon={CircleCheckBig}
              title={t("clearTitle")}
              description={t("clearHint")}
              className="py-6"
            />
          ) : (
            <ul className="flex flex-col gap-2">
              {items.map((item) => {
                const Icon = ATTENTION_ICON[item.kind];
                return (
                  <li key={item.kind}>
                    <Link
                      href={item.href}
                      className="flex items-center gap-3 rounded-lg border p-2.5 outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <span
                        aria-hidden
                        className={cn(
                          "grid size-8 shrink-0 place-items-center rounded-lg",
                          SEVERITY[item.severity],
                        )}
                      >
                        <Icon className="size-4" />
                      </span>
                      <span className="text-dense min-w-0 flex-1">
                        {t(`items.${item.kind}`, {
                          count: item.count,
                          amount: f.eur(item.amountCents ?? 0),
                        })}
                      </span>
                      <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )
        }
      </QueryBody>
    </Frame>
  );
}

// ── Top drivers ─────────────────────────────────────────────────────────

function initials(name: string) {
  return name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

function DriverRows({ rows, metric }: { rows: TopDriver[]; metric: "rating" | "rides" }) {
  const t = useTranslations("dashboard.topDrivers");
  const f = useFormat();
  if (!rows.length)
    return (
      <EmptyState
        icon={metric === "rating" ? Star : UserPlus}
        title={t(metric === "rating" ? "emptyRated" : "emptyRides")}
        description={t(metric === "rating" ? "emptyRatedHint" : "emptyRidesHint")}
        className="py-6"
      />
    );
  return (
    <ol className="flex flex-col">
      {rows.map((d, i) => (
        <li key={d.id}>
          <Link
            href={`/drivers/${d.id}`}
            className="flex items-center gap-3 rounded-lg px-2 py-2 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="text-caption w-4 text-right tabular-nums">{i + 1}</span>
            <Avatar className="size-8">
              <AvatarImage src={d.photoUrl} alt="" />
              <AvatarFallback>{initials(d.name)}</AvatarFallback>
            </Avatar>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-dense truncate font-medium">{d.name}</span>
              <span className="text-caption truncate">
                {t("line", { rides: d.rides, amount: f.eur(d.earningsCents) })}
              </span>
            </span>
            {metric === "rating" ? (
              <span className="text-dense flex items-center gap-1 font-semibold tabular-nums">
                <Star aria-hidden className="size-3.5 fill-warning text-warning" />
                {f.number(d.rating ?? 0, { decimals: 2 })}
                <span className="sr-only">{t("reviews", { count: d.reviews })}</span>
              </span>
            ) : (
              <span className="text-dense font-semibold tabular-nums">
                {t("rides", { count: d.rides })}
              </span>
            )}
          </Link>
        </li>
      ))}
    </ol>
  );
}

export function TopDriversCard({ query }: { query: UseQueryResult<TopDrivers> }) {
  const t = useTranslations("dashboard.topDrivers");
  return (
    <Frame
      title={t("title")}
      description={t("hint")}
      testId="top-drivers"
      action={
        <Button asChild variant="ghost" size="sm">
          <Link href="/performance">
            {t("all")}
            <ChevronRight aria-hidden />
          </Link>
        </Button>
      }
    >
      <QueryBody
        query={query}
        skeleton={
          <div className="flex flex-col gap-2" aria-hidden>
            {[0, 1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-11" />
            ))}
          </div>
        }
      >
        {(data) => (
          <Tabs defaultValue="rides">
            <TabsList>
              <TabsTrigger value="rides">{t("mostRides")}</TabsTrigger>
              <TabsTrigger value="rating">{t("bestRated")}</TabsTrigger>
            </TabsList>
            <TabsContent value="rides" className="pt-2">
              <DriverRows rows={data.mostRides} metric="rides" />
            </TabsContent>
            <TabsContent value="rating" className="pt-2">
              <DriverRows rows={data.bestRated} metric="rating" />
            </TabsContent>
          </Tabs>
        )}
      </QueryBody>
    </Frame>
  );
}

// ── Shortcuts ───────────────────────────────────────────────────────────

const SHORTCUTS = [
  { key: "addDriver", href: "/drivers/new", icon: UserPlus },
  { key: "addVehicle", href: "/vehicles/new", icon: Plus },
  { key: "liveMap", href: "/live", icon: Map },
  { key: "documents", href: "/documents", icon: BadgeCheck },
] as const;

export function ShortcutsCard() {
  const t = useTranslations("dashboard.shortcuts");
  return (
    <Frame title={t("title")} testId="shortcuts">
      <ul className="grid gap-2 sm:grid-cols-2">
        {SHORTCUTS.map(({ key, href, icon: Icon }) => (
          <li key={key}>
            <Link
              href={href}
              className="flex h-full items-center gap-3 rounded-lg border p-3 outline-none transition-colors hover:border-primary/40 hover:bg-accent/40 focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span
                aria-hidden
                className="grid size-9 shrink-0 place-items-center rounded-lg bg-accent text-accent-foreground"
              >
                <Icon className="size-4" />
              </span>
              <span className="flex min-w-0 flex-col">
                <span className="text-dense font-medium">{t(`${key}.label`)}</span>
                <span className="text-caption">{t(`${key}.hint`)}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Frame>
  );
}
