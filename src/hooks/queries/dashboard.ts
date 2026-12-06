"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type { DateRange } from "@/types/common";
import { qk } from "@/lib/query-keys";
import { getAttention, getDashboardStats, getTopDrivers, getTrends } from "@/services/dashboard";

/** Dashboard (doc §7.2). Period queries keep the previous numbers while the next period loads. */
export function useDashboardStats(range: DateRange) {
  return useQuery({
    queryKey: qk.dashboard.stats(range),
    queryFn: () => getDashboardStats(range),
    placeholderData: keepPreviousData,
  });
}

export function useTrends(range: DateRange) {
  return useQuery({
    queryKey: qk.dashboard.trends(range),
    queryFn: () => getTrends(range),
    placeholderData: keepPreviousData,
  });
}

export function useTopDrivers(range: DateRange) {
  return useQuery({
    queryKey: qk.dashboard.topDrivers(range),
    queryFn: () => getTopDrivers(range),
    placeholderData: keepPreviousData,
  });
}

/** Needs attention — the dashboard list and the top-bar chips share it (one request). */
export function useAttention(enabled = true) {
  return useQuery({
    queryKey: qk.dashboard.attention(),
    queryFn: getAttention,
    enabled,
    refetchInterval: 60_000,
  });
}
