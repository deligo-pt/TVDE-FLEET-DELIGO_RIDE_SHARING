"use client";

import { useMemo } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { Car, Eye, FileText, Star, UserPlus } from "lucide-react";
import { useTranslations } from "next-intl";
import { parseAsBoolean, parseAsStringLiteral } from "nuqs";
import type { DriverListItem, DriverListParams } from "@/types/driver";
import { StatusBadge, statusValues } from "@/components/badges/status-badge";
import { DataTable } from "@/components/data/data-table";
import { ExportButton } from "@/components/data/export-button";
import {
  FilterBar,
  MultiSelectFilter,
  SearchInput,
  SingleSelectFilter,
  ToggleFilter,
} from "@/components/data/filter-bar";
import { enumList, useListState } from "@/components/data/use-list-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { findNavItem } from "@/config/nav";
import { useDrivers } from "@/hooks/queries/drivers";
import { Link, useRouter } from "@/i18n/navigation";
import { useFormat } from "@/lib/use-format";
import { DRIVER_VIEW_KEYS, exportDrivers } from "@/services/drivers";
import { CredentialCell } from "./credential-cell";
import { DriverAvatar } from "./driver-avatar";

/**
 * Drivers list — doc §7.3, plan P8 (copy of the admin's list). Filters live
 * in the URL; the sidebar's status pages and the dashboard link here:
 * `?status=pending|active|suspended|rejected`, `?status=active&online=true|false`,
 * `?verification=UNDER_REVIEW`. Contact details arrive masked from the service.
 */
const VERIFICATIONS = statusValues("driverVerification");
const ACCOUNTS = statusValues("account");
const VEHICLE = ["yes", "no"] as const;

const nameOf = (d: Pick<DriverListItem, "firstName" | "lastName">) =>
  `${d.firstName} ${d.lastName}`;

export function DriversList() {
  const t = useTranslations();
  const f = useFormat();
  const router = useRouter();
  const list = useListState({
    status: parseAsStringLiteral(DRIVER_VIEW_KEYS),
    verification: enumList(VERIFICATIONS),
    account: enumList(ACCOUNTS),
    online: parseAsBoolean,
    vehicle: parseAsStringLiteral(VEHICLE),
    // No default: `useListState` counts any non-null value as a set filter.
    expiring: parseAsBoolean,
  });
  const { page, size, q, sort, status, verification, account, online, vehicle, expiring } =
    list.state;

  const filters: Omit<DriverListParams, "page" | "pageSize"> = {
    q: q || undefined,
    sort: sort || undefined,
    view: status ?? undefined,
    verification,
    accountStatus: account,
    online: online ?? undefined,
    hasVehicle: vehicle ? vehicle === "yes" : undefined,
    expiring: expiring ?? undefined,
  };
  const query = useDrivers({ ...filters, page, pageSize: size });

  // A status page ("Pending verification") is titled like its menu entry.
  const navItem = findNavItem("/drivers", new URLSearchParams(status ? { status } : {}));
  const title = t(`nav.items.${navItem?.item.key ?? "drivers"}`);

  const columns = useMemo<ColumnDef<DriverListItem, unknown>[]>(
    () => [
      {
        id: "name",
        enableSorting: true,
        meta: { label: t("drivers.columns.driver"), alwaysVisible: true, className: "min-w-56" },
        header: t("drivers.columns.driver"),
        cell: ({ row }) => (
          <div className="flex min-w-0 items-center gap-3">
            <DriverAvatar name={nameOf(row.original)} photoUrl={row.original.photoUrl} />
            <div className="flex min-w-0 flex-col">
              <span className="truncate font-medium">{nameOf(row.original)}</span>
              <span className="text-caption tabular-nums">{row.original.id}</span>
            </div>
          </div>
        ),
      },
      {
        id: "contact",
        meta: { label: t("drivers.columns.contact") },
        header: t("drivers.columns.contact"),
        cell: ({ row }) => (
          <div className="flex min-w-0 flex-col" data-masked>
            <span className="text-dense truncate">{row.original.email}</span>
            <span className="text-caption tabular-nums">{row.original.phone}</span>
          </div>
        ),
      },
      {
        id: "verification",
        meta: { label: t("drivers.columns.verification") },
        header: t("drivers.columns.verification"),
        cell: ({ row }) => (
          <div className="flex flex-col items-start gap-1">
            <StatusBadge kind="driverVerification" value={row.original.verification} />
            {!row.original.eligible && (
              <span className="text-caption text-destructive">{t("drivers.notEligible")}</span>
            )}
          </div>
        ),
      },
      {
        id: "expiry",
        enableSorting: true,
        meta: { label: t("drivers.columns.licence") },
        header: t("drivers.columns.licence"),
        cell: ({ row }) => <CredentialCell credential={row.original.licence} />,
      },
      {
        id: "tvde",
        meta: { label: t("drivers.columns.tvde") },
        header: t("drivers.columns.tvde"),
        cell: ({ row }) => <CredentialCell credential={row.original.tvde} />,
      },
      {
        id: "vehicle",
        meta: { label: t("drivers.columns.vehicle"), className: "min-w-36" },
        header: t("drivers.columns.vehicle"),
        cell: ({ row }) =>
          row.original.vehiclePlate ? (
            <div className="flex min-w-0 flex-col">
              <span className="text-dense font-medium tabular-nums">
                {row.original.vehiclePlate}
              </span>
              <span className="text-caption truncate">{row.original.vehicleLabel}</span>
            </div>
          ) : (
            <span className="text-caption">{t("drivers.noVehicle")}</span>
          ),
      },
      {
        id: "presence",
        meta: { label: t("drivers.columns.presence"), className: "min-w-32" },
        header: t("drivers.columns.presence"),
        cell: ({ row }) => <Presence driver={row.original} />,
      },
      {
        id: "completed",
        enableSorting: true,
        meta: {
          label: t("drivers.columns.rides"),
          className: "text-right tabular-nums whitespace-nowrap",
        },
        header: t("drivers.columns.rides"),
        cell: ({ row }) => (
          <span>
            {f.number(row.original.counts.completed)}
            <span className="text-caption"> / {f.number(row.original.counts.cancelled)}</span>
          </span>
        ),
      },
      {
        id: "rating",
        enableSorting: true,
        meta: {
          label: t("drivers.columns.rating"),
          className: "text-right tabular-nums whitespace-nowrap",
        },
        header: t("drivers.columns.rating"),
        cell: ({ row }) =>
          row.original.rating ? (
            <span className="inline-flex items-center gap-1">
              <Star aria-hidden className="size-3.5 fill-warning text-warning" />
              {f.number(row.original.rating, { decimals: 1 })}
            </span>
          ) : (
            <span className="text-caption">{t("drivers.noRating")}</span>
          ),
      },
      {
        id: "account",
        meta: { label: t("drivers.columns.account") },
        header: t("drivers.columns.account"),
        cell: ({ row }) => <StatusBadge kind="account" value={row.original.accountStatus} />,
      },
      {
        id: "joinedAt",
        enableSorting: true,
        meta: { label: t("drivers.columns.joined"), defaultHidden: true },
        header: t("drivers.columns.joined"),
        cell: ({ row }) => (
          <span className="text-dense whitespace-nowrap tabular-nums">
            {f.date(row.original.joinedAt)}
          </span>
        ),
      },
    ],
    [t, f],
  );

  const getExport = async () => {
    const rows = await exportDrivers(filters);
    const col = (key: string, label: string) => ({ key, label });
    const expiry = (value: string) => (value ? f.date(value) : "");
    return {
      columns: [
        col("id", t("drivers.columns.id")),
        col("name", t("drivers.columns.driver")),
        col("email", t("drivers.export.email")),
        col("phone", t("drivers.export.phone")),
        col("verification", t("drivers.columns.verification")),
        col("eligible", t("drivers.export.eligible")),
        col("licence", t("drivers.export.licenceExpiry")),
        col("tvde", t("drivers.export.tvdeExpiry")),
        col("vehicle", t("drivers.columns.vehicle")),
        col("online", t("drivers.columns.presence")),
        col("completed", t("drivers.export.completed")),
        col("cancelled", t("drivers.export.cancelled")),
        col("rating", t("drivers.columns.rating")),
        col("account", t("drivers.columns.account")),
        col("joined", t("drivers.columns.joined")),
      ],
      rows: rows.map((d) => ({
        id: d.id,
        name: nameOf(d),
        email: d.email,
        phone: d.phone,
        verification: t(`status.driverVerification.${d.verification}`),
        eligible: t(d.eligible ? "common.yes" : "common.no"),
        licence: expiry(d.licence.expiresAt),
        tvde: expiry(d.tvde.expiresAt),
        vehicle: d.vehiclePlate ?? "",
        online: t(
          d.currentRideStatus ? "drivers.onRide" : d.online ? "drivers.online" : "drivers.offline",
        ),
        completed: d.counts.completed,
        cancelled: d.counts.cancelled,
        rating: d.rating || null,
        account: t(`status.account.${d.accountStatus}`),
        joined: f.date(d.joinedAt),
      })),
    };
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="text-page-title">{title}</h1>
          <p className="text-dense text-muted-foreground">{t("drivers.subtitle")}</p>
        </div>
        <Button asChild className="max-sm:w-full">
          <Link href="/drivers/new">
            <UserPlus aria-hidden />
            {t("nav.items.driversNew")}
          </Link>
        </Button>
      </div>

      <FilterBar
        hasFilters={list.hasFilters}
        onClear={list.clearFilters}
        actions={<ExportButton filename={t("drivers.exportFile")} getData={getExport} />}
      >
        <SearchInput
          value={q}
          onChange={(v) => list.setFilters({ q: v })}
          placeholder={t("drivers.searchPlaceholder")}
        />
        <SingleSelectFilter
          label={t("drivers.filters.view")}
          options={DRIVER_VIEW_KEYS.map((v) => ({ value: v, label: t(`drivers.views.${v}`) }))}
          value={status}
          onChange={(v) => list.setFilters({ status: v as (typeof DRIVER_VIEW_KEYS)[number] })}
        />
        <MultiSelectFilter
          label={t("drivers.filters.verification")}
          options={VERIFICATIONS.map((v) => ({
            value: v,
            label: t(`status.driverVerification.${v}`),
          }))}
          value={verification}
          onChange={(v) => list.setFilters({ verification: v })}
        />
        <MultiSelectFilter
          label={t("drivers.filters.account")}
          options={ACCOUNTS.map((v) => ({ value: v, label: t(`status.account.${v}`) }))}
          value={account}
          onChange={(v) => list.setFilters({ account: v })}
        />
        <SingleSelectFilter
          label={t("drivers.filters.online")}
          options={[
            { value: "true", label: t("drivers.online") },
            { value: "false", label: t("drivers.offline") },
          ]}
          value={online === null ? null : String(online)}
          onChange={(v) => list.setFilters({ online: v === null ? null : v === "true" })}
        />
        <SingleSelectFilter
          label={t("drivers.filters.vehicle")}
          options={VEHICLE.map((v) => ({ value: v, label: t(`drivers.vehicleFilter.${v}`) }))}
          value={vehicle}
          onChange={(v) => list.setFilters({ vehicle: v as (typeof VEHICLE)[number] | null })}
        />
        <ToggleFilter
          label={t("drivers.filters.expiring")}
          pressed={expiring === true}
          onChange={(on) => list.setFilters({ expiring: on || null })}
        />
      </FilterBar>

      <DataTable
        tableId="drivers"
        caption={title}
        columns={columns}
        data={query.data}
        isPending={query.isPending}
        isFetching={query.isFetching}
        error={query.error}
        onRetry={() => query.refetch()}
        sort={sort}
        onSortChange={(v) => list.set({ sort: v || null, page: null })}
        pageSize={size}
        onPageChange={(p) => list.set({ page: p })}
        onPageSizeChange={(s) => list.set({ size: s, page: null })}
        getRowId={(d) => d.id}
        onOpenRow={(d) => router.push(`/drivers/${d.id}`)}
        filtered={list.hasFilters}
        onClearFilters={list.clearFilters}
        emptyTitle={list.hasFilters ? undefined : t("drivers.empty")}
        rowActions={(d) => (
          <>
            <DropdownMenuItem onSelect={() => router.push(`/drivers/${d.id}`)}>
              <Eye />
              {t("drivers.actions.view")}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => router.push(`/drivers/${d.id}?tab=documents`)}>
              <FileText />
              {t("drivers.actions.documents")}
            </DropdownMenuItem>
          </>
        )}
        mobileCard={(d) => (
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-3">
              <DriverAvatar name={nameOf(d)} photoUrl={d.photoUrl} className="size-10" />
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="truncate font-medium">{nameOf(d)}</span>
                <span className="text-caption truncate tabular-nums">
                  {d.id} · {d.phone}
                </span>
              </div>
              <StatusBadge kind="account" value={d.accountStatus} />
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <StatusBadge kind="driverVerification" value={d.verification} />
              {!d.eligible && <Badge variant="danger">{t("drivers.notEligible")}</Badge>}
              {d.licence.status !== "VALID" && (
                <StatusBadge kind="credential" value={d.licence.status} />
              )}
            </div>
            <div className="text-caption flex flex-wrap items-center gap-x-3 gap-y-1">
              <Presence driver={d} />
              <span className="inline-flex items-center gap-1">
                <Car aria-hidden className="size-3.5" />
                {d.vehiclePlate ?? t("drivers.noVehicle")}
              </span>
              <span>
                {t("drivers.columns.rides")}: {f.number(d.counts.completed)} /{" "}
                {f.number(d.counts.cancelled)}
              </span>
              {d.rating > 0 && <span>★ {f.number(d.rating, { decimals: 1 })}</span>}
            </div>
          </div>
        )}
      />
    </div>
  );
}

/** Online / on a ride / offline. */
function Presence({ driver }: { driver: DriverListItem }) {
  const t = useTranslations();
  const state = driver.currentRideStatus ? "onRide" : driver.online ? "online" : "offline";
  return (
    <span className="text-dense inline-flex items-center gap-1.5" data-presence={state}>
      <span
        aria-hidden
        className={
          state === "onRide"
            ? "size-2 rounded-full bg-primary"
            : state === "online"
              ? "size-2 rounded-full bg-success"
              : "size-2 rounded-full bg-muted-foreground/40"
        }
      />
      {t(`drivers.${state}`)}
    </span>
  );
}
