"use client";

import { CheckCircle2, CircleAlert, Clock, FileX, Hourglass } from "lucide-react";
import { useTranslations } from "next-intl";
import type { Eligibility, Requirement, RequirementState } from "@/types/driver";
import { StatusBadge } from "@/components/badges/status-badge";
import { ErrorState } from "@/components/feedback/states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

const ICON: Record<RequirementState, typeof CheckCircle2> = {
  OK: CheckCircle2,
  PENDING: Hourglass,
  REJECTED: FileX,
  EXPIRED: Clock,
  MISSING: CircleAlert,
};

/** "Citizen card or residence permit" — the alternatives of one requirement. */
export function useRequirementLabel() {
  const t = useTranslations("enums.documentType");
  return (requirement: Requirement) =>
    requirement.options.map((type) => t(type)).join(` ${t("or")} `);
}

/** The slice of a React Query result the checklist needs (so the design page can pass sample data). */
type EligibilityQuery = {
  data?: Eligibility;
  isPending: boolean;
  isError: boolean;
  error: unknown;
  refetch: () => unknown;
};

/**
 * What is missing, rejected, expiring or expired for a driver, vehicle or the
 * fleet (from the admin's requirements card, doc §7.3). The owner can only
 * work when every line is OK; otherwise this list says why. `onFix` adds an
 * Upload/Replace button on the lines that need one.
 */
export function RequirementsChecklist({
  query,
  description,
  onFix,
}: {
  query: EligibilityQuery;
  description?: string;
  onFix?: (requirement: Requirement) => void;
}) {
  const t = useTranslations("documents");
  const label = useRequirementLabel();
  const unmet = query.data?.requirements.filter((r) => r.state !== "OK").length ?? 0;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-card-title flex flex-wrap items-center gap-2">
          {t("requirements.title")}
          {query.data && (
            <Badge variant={query.data.eligible ? "success" : "warning"} className="text-micro h-5">
              {query.data.eligible
                ? t("requirements.allOk")
                : t("requirements.unmet", { count: unmet })}
            </Badge>
          )}
        </CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent>
        {query.isPending ? (
          <div className="flex flex-col gap-2" aria-hidden>
            {Array.from({ length: 5 }, (_, i) => (
              <Skeleton key={i} className="h-9" />
            ))}
          </div>
        ) : query.isError || !query.data ? (
          <ErrorState error={query.error} onRetry={() => void query.refetch()} className="py-6" />
        ) : (
          <ul className="flex flex-col divide-y">
            {query.data.requirements.map((r) => {
              const Icon = ICON[r.state];
              const fixable =
                onFix && (r.state === "MISSING" || r.state === "REJECTED" || r.state === "EXPIRED");
              return (
                <li key={r.options.join("|")} className="flex flex-wrap items-center gap-3 py-2.5">
                  <Icon
                    aria-hidden
                    className={
                      r.state === "OK"
                        ? "size-4 shrink-0 text-success"
                        : "size-4 shrink-0 text-muted-foreground"
                    }
                  />
                  <span className="text-dense min-w-0 flex-1">{label(r)}</span>
                  <StatusBadge kind="requirement" value={r.state} className="shrink-0" />
                  {fixable && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-7"
                      onClick={() => onFix(r)}
                    >
                      {r.state === "MISSING" ? t("card.upload") : t("card.replace")}
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
