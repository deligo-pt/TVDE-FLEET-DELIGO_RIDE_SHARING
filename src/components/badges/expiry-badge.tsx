"use client";

import { useTranslations } from "next-intl";
import type { CredentialStatus } from "@/types/common";
import { credentialStatus, daysUntil } from "@/lib/expiry";
import { useMinuteTick } from "@/lib/use-ticker";
import { cn } from "@/lib/utils";
import { StatusBadge } from "./status-badge";

/**
 * Validity of a licence, certificate or policy (`VALID / EXPIRING_SOON /
 * EXPIRED / MISSING`), derived from its date, with the countdown next to it.
 * `now` is passed for stable tests; screens leave it out.
 */
export function ExpiryBadge({
  expiresAt,
  showCountdown = true,
  now,
  className,
}: {
  expiresAt?: string;
  showCountdown?: boolean;
  now?: number;
  className?: string;
}) {
  const t = useTranslations("documents.card");
  const tick = useMinuteTick();
  const nowMs = now ?? tick;
  const status: CredentialStatus = credentialStatus(expiresAt, nowMs);
  const days = expiresAt ? daysUntil(expiresAt, nowMs) : 0;
  return (
    <span className={cn("inline-flex flex-wrap items-center gap-1.5", className)}>
      <StatusBadge kind="credential" value={status} />
      {showCountdown && expiresAt && status !== "VALID" && (
        <span
          className={cn("text-caption", status === "EXPIRED" ? "text-destructive" : "text-warning")}
        >
          {status === "EXPIRED"
            ? t("expiredAgo", { days: Math.abs(days) })
            : t("expiresIn", { days })}
        </span>
      )}
    </span>
  );
}
