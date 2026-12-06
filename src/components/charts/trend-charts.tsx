"use client";

import { useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from "recharts";
import type { TrendPoint } from "@/types/dashboard";
import { useFormat } from "@/lib/use-format";

/**
 * The dashboard charts (doc §7.2), from the admin's. Only `lazy-charts.tsx`
 * imports this file, so recharts stays out of every page's first-load JS.
 * Colours are the theme's chart tokens (light and dark), never hex.
 */
const C = { good: "var(--chart-3)", bad: "var(--chart-4)", money: "var(--chart-2)" };

/** recharts animates in JS, so the CSS reduced-motion rule doesn't reach it. */
function useAnimate() {
  return useSyncExternalStore(
    (notify) => {
      const query = window.matchMedia("(prefers-reduced-motion: reduce)");
      query.addEventListener("change", notify);
      return () => query.removeEventListener("change", notify);
    },
    () => !window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    () => false,
  );
}

type Row = { bucket: string; [key: string]: number | string };

function useBucketLabels(points: TrendPoint[]) {
  const f = useFormat();
  const hourly = points[0]?.bucket.includes("T") ?? false;
  const axis = (bucket: string) =>
    hourly ? `${bucket.slice(11)}:00` : f.dayMonth(`${bucket}T12:00:00Z`);
  const title = (bucket: string) =>
    hourly
      ? `${f.dayMonth(`${bucket.slice(0, 10)}T12:00:00Z`)}, ${bucket.slice(11)}:00`
      : f.date(`${bucket}T12:00:00Z`);
  return { axis, title };
}

function ChartTooltip({
  active,
  payload,
  label,
  title,
  format,
}: TooltipContentProps & { title: (bucket: string) => string; format: (value: number) => string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border bg-popover px-3 py-2 text-popover-foreground shadow-md">
      <p className="text-caption mb-1 font-medium">{title(String(label))}</p>
      <ul className="flex flex-col gap-0.5">
        {payload.map((entry) => (
          <li key={String(entry.dataKey)} className="text-dense flex items-center gap-2">
            <span aria-hidden className="size-2 rounded-full" style={{ background: entry.color }} />
            <span className="text-muted-foreground">{entry.name}</span>
            <span className="ml-auto pl-4 font-semibold tabular-nums">
              {format(Number(entry.value))}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const AXIS = {
  tickLine: false,
  axisLine: false,
  tick: { fill: "var(--muted-foreground)", fontSize: 12 },
} as const;

/** Completed and cancelled rides per day (stacked). */
export function RidesChart({ points }: { points: TrendPoint[] }) {
  const t = useTranslations("dashboard.charts");
  const animate = useAnimate();
  const f = useFormat();
  const { axis, title } = useBucketLabels(points);
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart
        data={points as Row[]}
        margin={{ top: 8, right: 8, bottom: 0, left: -16 }}
        accessibilityLayer
      >
        <CartesianGrid vertical={false} stroke="var(--border)" />
        <XAxis dataKey="bucket" tickFormatter={axis} minTickGap={24} {...AXIS} />
        <YAxis allowDecimals={false} {...AXIS} />
        <Tooltip
          cursor={{ fill: "var(--muted)", opacity: 0.6 }}
          content={(props) => <ChartTooltip {...props} title={title} format={(v) => f.number(v)} />}
        />
        <Bar
          isAnimationActive={animate}
          dataKey="completed"
          name={t("completed")}
          stackId="rides"
          fill={C.good}
        />
        <Bar
          isAnimationActive={animate}
          dataKey="cancelled"
          name={t("cancelled")}
          stackId="rides"
          fill={C.bad}
          radius={[4, 4, 0, 0]}
        />
      </BarChart>
    </ResponsiveContainer>
  );
}

/** The fleet's earnings per day (after DeliGo's commission). */
export function EarningsChart({ points }: { points: TrendPoint[] }) {
  const t = useTranslations("dashboard.charts");
  const animate = useAnimate();
  const f = useFormat();
  const { axis, title } = useBucketLabels(points);
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart
        data={points as Row[]}
        margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
        accessibilityLayer
      >
        <defs>
          <linearGradient id="dash-earnings" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={C.money} stopOpacity={0.3} />
            <stop offset="100%" stopColor={C.money} stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} stroke="var(--border)" />
        <XAxis dataKey="bucket" tickFormatter={axis} minTickGap={24} {...AXIS} />
        <YAxis tickFormatter={(v: number) => f.eur(v, { compact: true })} width={56} {...AXIS} />
        <Tooltip
          content={(props) => <ChartTooltip {...props} title={title} format={(v) => f.eur(v)} />}
        />
        <Area
          isAnimationActive={animate}
          type="monotone"
          dataKey="earningsCents"
          name={t("earnings")}
          stroke={C.money}
          strokeWidth={2}
          fill="url(#dash-earnings)"
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}

/**
 * A donut with the total in the middle (driver status, fleet composition).
 * The legend with numbers sits beside it in the card, so screen readers get
 * the values as text; the ring itself is decorative.
 */
export function DonutChart({
  slices,
  total,
  caption,
}: {
  slices: { key: string; value: number; colour: string }[];
  total: string;
  caption: string;
}) {
  const animate = useAnimate();
  const sum = slices.reduce((s, x) => s + x.value, 0);
  // An empty fleet still shows a (grey) ring instead of nothing.
  const data = sum ? slices : [{ key: "empty", value: 1, colour: "var(--muted)" }];
  return (
    <div className="relative size-32 shrink-0" aria-hidden>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            isAnimationActive={animate}
            data={data}
            dataKey="value"
            nameKey="key"
            innerRadius="62%"
            outerRadius="100%"
            paddingAngle={sum && slices.filter((s) => s.value).length > 1 ? 2 : 0}
            stroke="none"
          >
            {data.map((s) => (
              <Cell key={s.key} fill={s.colour} />
            ))}
          </Pie>
        </PieChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
        <div>
          <p className="text-card-title tabular-nums">{total}</p>
          <p className="text-caption">{caption}</p>
        </div>
      </div>
    </div>
  );
}
