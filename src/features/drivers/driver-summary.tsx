"use client";

import { Construction } from "lucide-react";
import { useTranslations } from "next-intl";
import { StatusBadge } from "@/components/badges/status-badge";
import { DetailHeader, KeyValueGrid } from "@/components/detail/detail-parts";
import { DetailSkeleton, ErrorState } from "@/components/feedback/states";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { useDriver } from "@/hooks/queries/drivers";
import { isServiceError } from "@/lib/service-error";
import { useFormat } from "@/lib/use-format";
import { CredentialCell } from "./credential-cell";
import { DriverAvatar } from "./driver-avatar";

/**
 * `/drivers/[id]` until P9 builds the full page (tabs, profile sections,
 * eligibility, documents, vehicle). Exists so list rows, the dashboard and
 * "Complete profile" after Add driver lead somewhere real. Another fleet's
 * driver answers NOT_FOUND, like an ID that doesn't exist.
 */
export function DriverSummary({ id }: { id: string }) {
  const t = useTranslations();
  const f = useFormat();
  const query = useDriver(id);

  if (query.isPending) return <DetailSkeleton />;
  if (query.error) {
    const notFound = isServiceError(query.error) && query.error.code === "NOT_FOUND";
    return (
      <div className="flex flex-col gap-6">
        <DetailHeader backHref="/drivers" backLabel={t("drivers.new.back")} title={id} />
        <ErrorState
          error={query.error}
          title={notFound ? t("feedback.notFoundTitle") : undefined}
          onRetry={notFound ? undefined : () => query.refetch()}
        />
      </div>
    );
  }
  const d = query.data;
  const name = `${d.firstName} ${d.lastName}`;
  return (
    <div className="flex flex-col gap-6" data-testid="driver-summary">
      <DetailHeader
        backHref="/drivers"
        backLabel={t("drivers.new.back")}
        title={
          <span className="flex items-center gap-3">
            <DriverAvatar name={name} photoUrl={d.photoUrl} className="size-10" />
            <span className="truncate">{name}</span>
          </span>
        }
        subtitle={d.id}
        badges={
          <>
            <StatusBadge kind="driverVerification" value={d.verification} />
            <StatusBadge kind="account" value={d.accountStatus} />
            {!d.eligible && <Badge variant="danger">{t("drivers.notEligible")}</Badge>}
          </>
        }
      />
      <Card>
        <CardContent>
          <KeyValueGrid
            columns={3}
            items={[
              { label: t("drivers.new.email"), value: d.email },
              { label: t("drivers.new.phone"), value: f.phone(d.phone) },
              { label: t("drivers.columns.joined"), value: f.date(d.joinedAt) },
              {
                label: t("drivers.columns.licence"),
                value: <CredentialCell credential={d.licence} />,
              },
              { label: t("drivers.columns.tvde"), value: <CredentialCell credential={d.tvde} /> },
              {
                label: t("drivers.columns.vehicle"),
                value: d.vehiclePlate
                  ? `${d.vehiclePlate} · ${d.vehicleLabel}`
                  : t("drivers.noVehicle"),
              },
              {
                label: t("drivers.columns.rides"),
                value: `${f.number(d.counts.completed)} / ${f.number(d.counts.cancelled)}`,
              },
              {
                label: t("drivers.columns.rating"),
                value: d.rating ? f.number(d.rating, { decimals: 1 }) : t("drivers.noRating"),
              },
            ]}
          />
        </CardContent>
      </Card>
      <Card className="border-dashed">
        <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
          <Badge variant="brand">
            <Construction aria-hidden />
            {t("placeholder.badge", { phase: "P9" })}
          </Badge>
          <p className="text-dense max-w-md text-muted-foreground">{t("drivers.detailSoon")}</p>
        </CardContent>
      </Card>
    </div>
  );
}
