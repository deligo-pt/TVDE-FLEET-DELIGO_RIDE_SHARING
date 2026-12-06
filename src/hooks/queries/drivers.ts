"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type { CreateDriverInput, DriverListParams } from "@/types/driver";
import { qk } from "@/lib/query-keys";
import { createDriver, getDriver, listDrivers } from "@/services/drivers";
import { useServiceMutation } from "./use-service-mutation";

/** Drivers (doc §7.3). The list keeps the previous page while the next one loads. */
export function useDrivers(params: DriverListParams) {
  return useQuery({
    queryKey: qk.drivers.list(params),
    queryFn: () => listDrivers(params),
    placeholderData: keepPreviousData,
  });
}

export function useDriver(id: string) {
  return useQuery({ queryKey: qk.drivers.detail(id), queryFn: () => getDriver(id) });
}

/** Add driver — the new driver shows in lists, the dashboard and the activity log. */
export function useCreateDriver() {
  return useServiceMutation({
    mutationFn: (input: CreateDriverInput) => createDriver(input),
    invalidate: [qk.drivers.all, qk.dashboard.all, qk.activity.all],
  });
}
