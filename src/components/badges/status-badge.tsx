"use client";

import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

/**
 * The one way to show a status (§G). One tone map per entity status; the
 * label is `status.<kind>.<value>` in the messages. Same tones as the admin
 * for the shared statuses (doc §8). Tones: success = done/ok, warning = needs
 * attention soon, danger = blocked/failed, info = waiting on someone,
 * brand = in motion, neutral = closed/inactive.
 */
type Tone = "success" | "warning" | "danger" | "info" | "neutral" | "brand";

const TONES = {
  fleetAccount: {
    PENDING: "neutral",
    SUBMITTED: "info",
    APPROVED: "success",
    REJECTED: "danger",
    BLOCKED: "danger",
  },
  agreement: { PENDING: "warning", PARTY_SIGNED: "info", SIGNED: "success", REJECTED: "danger" },
  account: { ACTIVE: "success", SUSPENDED: "danger", DEACTIVATED: "neutral" },
  driverVerification: {
    NOT_SUBMITTED: "neutral",
    PENDING_DOCS: "warning",
    UNDER_REVIEW: "info",
    APPROVED: "success",
    REJECTED: "danger",
    SUSPENDED: "danger",
  },
  credential: { VALID: "success", EXPIRING_SOON: "warning", EXPIRED: "danger", MISSING: "neutral" },
  requirement: {
    OK: "success",
    PENDING: "info",
    REJECTED: "danger",
    EXPIRED: "danger",
    MISSING: "neutral",
  },
  vehicleApproval: {
    PENDING_REVIEW: "info",
    APPROVED: "success",
    REJECTED: "danger",
    SUSPENDED: "danger",
  },
  vehicleOperational: { ACTIVE: "success", INACTIVE: "neutral", SUSPENDED: "danger" },
  ride: {
    SCHEDULED: "info",
    REQUESTED: "warning",
    SEARCHING: "warning",
    ACCEPTED: "brand",
    DRIVER_ARRIVING: "brand",
    DRIVER_ARRIVED: "brand",
    IN_PROGRESS: "brand",
    COMPLETED: "success",
    CANCELLED: "neutral",
    EXPIRED: "neutral",
    EMERGENCY: "danger",
  },
  settlement: { PENDING: "warning", PROCESSING: "info", COMPLETED: "success", FAILED: "danger" },
  driverPayout: { PENDING: "warning", PROCESSING: "info", PAID: "success", REJECTED: "danger" },
  discrepancy: { OPEN: "warning", RESOLVED: "success" },
  document: { PENDING: "info", APPROVED: "success", REJECTED: "danger", EXPIRED: "warning" },
  sos: { OPEN: "danger", ACKNOWLEDGED: "warning", RESOLVED: "success" },
  supportThread: { OPEN: "info", WAITING: "warning", RESOLVED: "success" },
  changeRequest: { PENDING: "info", APPROVED: "success", REJECTED: "danger" },
} as const satisfies Record<string, Record<string, Tone>>;

export type StatusKind = keyof typeof TONES;
export type StatusValue<K extends StatusKind> = keyof (typeof TONES)[K] & string;

export function StatusBadge<K extends StatusKind>({
  kind,
  value,
  className,
}: {
  kind: K;
  value: StatusValue<K>;
  className?: string;
}) {
  const t = useTranslations("status");
  const tone = (TONES[kind] as Record<string, Tone>)[value] ?? "neutral";
  return (
    <Badge variant={tone} className={cn("text-micro h-5", className)} data-status={value}>
      {t(`${kind}.${value}` as Parameters<typeof t>[0])}
    </Badge>
  );
}

/** The values of a status kind, for filter options. */
export const statusValues = <K extends StatusKind>(kind: K) =>
  Object.keys(TONES[kind]) as StatusValue<K>[];
