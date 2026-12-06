"use client";

import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  CircleDashed,
  ClipboardCheck,
  FlaskConical,
  Hourglass,
  Send,
  XCircle,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import type { FleetAccountStatus } from "@/types/fleet";
import { StatusBadge } from "@/components/badges/status-badge";
import { ErrorState } from "@/components/feedback/states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { syncSession, useOnboarding, useOnboardingMutation } from "@/hooks/queries/onboarding";
import { isApiAuth } from "@/lib/api/config";
import { Link, useRouter } from "@/i18n/navigation";
import { isServiceError } from "@/lib/service-error";
import { useFormat } from "@/lib/use-format";
import { cn } from "@/lib/utils";
import { demoDecide, resubmit, type OnboardingView } from "@/services/onboarding";
import { stepHref } from "./steps";

/**
 * Step 9 — registration status (doc §5.2): a timeline (Sent → In review →
 * Decision), what was sent, and after a rejection DeliGo's reason, the steps
 * and documents to fix, and *Resubmit*. A demo card plays DeliGo's decision.
 */
export function StatusView() {
  const t = useTranslations("onboarding.status");
  const router = useRouter();
  const onboarding = useOnboarding();
  const view = onboarding.data;

  // The cookie routes pages: keep it on the live state (e.g. after a reload).
  useEffect(() => {
    if (view && syncSession(view)) router.refresh();
  }, [view, router]);

  if (onboarding.isError)
    return <ErrorState error={onboarding.error} onRetry={() => void onboarding.refetch()} />;
  if (!view)
    return (
      <div className="mx-auto flex max-w-3xl flex-col gap-4" aria-busy>
        <Skeleton className="h-9 w-2/3" />
        <Skeleton className="h-32" />
        <Skeleton className="h-48" />
      </div>
    );

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <div className="flex flex-col gap-2">
        <p className="text-caption">{t("eyebrow")}</p>
        <h1 className="text-page-title">{t(`title.${view.accountStatus}`)}</h1>
        <p className="text-dense text-muted-foreground">
          {t(`body.${view.accountStatus}`, { company: view.business.legalName })}
        </p>
      </div>
      <Timeline view={view} />
      {view.accountStatus === "REJECTED" && <RejectedCard view={view} />}
      {view.accountStatus === "APPROVED" && (
        <Card className="border-success/40 bg-success-soft">
          <CardContent className="flex flex-wrap items-center gap-3 py-4">
            <CheckCircle2 aria-hidden className="size-6 text-success" />
            <p className="text-dense flex-1">{t("approvedBody")}</p>
            <Button asChild>
              <Link href="/dashboard">{t("openPanel")}</Link>
            </Button>
          </CardContent>
        </Card>
      )}
      {/* Demo only: with the real API, DeliGo decides in its admin panel. */}
      {view.accountStatus === "SUBMITTED" && !isApiAuth() && <DemoDecision />}
      <Summary view={view} />
    </div>
  );
}

function Timeline({ view }: { view: OnboardingView }) {
  const t = useTranslations("onboarding.status.timeline");
  const format = useFormat();
  const last = <S extends FleetAccountStatus>(status: S) =>
    [...view.history].reverse().find((h) => h.status === status);
  const sent = last("SUBMITTED");
  const decision =
    view.accountStatus === "APPROVED"
      ? last("APPROVED")
      : view.accountStatus === "REJECTED"
        ? last("REJECTED")
        : undefined;
  type Row = {
    key: "sent" | "review" | "decision" | "approved" | "rejected";
    icon: typeof Send;
    at?: string;
    state: "done" | "current" | "todo" | "bad";
  };
  const steps: Row[] = [
    { key: "sent" as const, icon: Send, at: sent?.at, state: "done" as const },
    {
      key: "review" as const,
      icon: Hourglass,
      at: undefined,
      state: decision ? ("done" as const) : ("current" as const),
    },
    {
      key:
        view.accountStatus === "REJECTED"
          ? "rejected"
          : view.accountStatus === "APPROVED"
            ? "approved"
            : "decision",
      icon:
        view.accountStatus === "REJECTED"
          ? XCircle
          : view.accountStatus === "APPROVED"
            ? CheckCircle2
            : CircleDashed,
      at: decision?.at,
      state: decision
        ? view.accountStatus === "REJECTED"
          ? ("bad" as const)
          : ("done" as const)
        : ("todo" as const),
    },
  ];
  return (
    <ol className="grid gap-3 sm:grid-cols-3" aria-label={t("label")}>
      {steps.map(({ key, icon: Icon, at, state }) => (
        <li
          key={key}
          className={cn(
            "flex items-center gap-3 rounded-xl border p-3",
            state === "current" && "border-info/40 bg-info-soft",
            state === "bad" && "border-destructive/40 bg-danger-soft",
          )}
          aria-current={state === "current" ? "step" : undefined}
        >
          <Icon
            aria-hidden
            className={cn(
              "size-5 shrink-0",
              state === "done" && "text-success",
              state === "current" && "text-info",
              state === "bad" && "text-destructive",
              state === "todo" && "text-muted-foreground",
            )}
          />
          <span className="flex flex-col">
            <span className="text-dense font-medium">{t(key)}</span>
            <span className="text-caption">{at ? format.dateTime(at) : t(`${state}Hint`)}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

function RejectedCard({ view }: { view: OnboardingView }) {
  const t = useTranslations();
  const rejection = view.rejection;
  const rejectedDocs = view.documents.filter((d) => d.document?.status === "REJECTED");
  const send = useOnboardingMutation({
    mutationFn: () => resubmit(),
    onSuccess: () => toast.success(t("onboarding.status.resubmitted")),
    onError: (e) =>
      toast.error(
        isServiceError(e) && e.field === "documents"
          ? t("onboarding.status.fixFirst")
          : t(`feedback.errors.${isServiceError(e) ? e.code : "UNKNOWN"}`),
      ),
  });
  if (!rejection) return null;
  return (
    <Card className="border-destructive/40">
      <CardHeader>
        <CardTitle className="text-card-title text-destructive">
          {t("onboarding.status.reason")}
        </CardTitle>
        <CardDescription className="text-dense text-foreground">{rejection.reason}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <h2 className="text-dense font-semibold">{t("onboarding.status.toFix")}</h2>
          <ul className="flex flex-col gap-2">
            {view.editableSteps.map((step) => (
              <li
                key={step}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3"
              >
                <span className="text-dense font-medium">{t(`enums.onboardingStep.${step}`)}</span>
                <Button asChild size="sm" variant="outline">
                  <Link href={stepHref(step)}>{t("onboarding.status.fix")}</Link>
                </Button>
              </li>
            ))}
          </ul>
          {rejectedDocs.length > 0 && (
            <ul className="flex flex-col gap-1" aria-label={t("onboarding.status.rejectedDocs")}>
              {rejectedDocs.map(({ type, document }) => (
                <li key={type} className="text-caption flex flex-wrap items-center gap-2">
                  <StatusBadge kind="document" value="REJECTED" />
                  <span className="font-medium text-foreground">
                    {t(`enums.documentType.${type}`)}
                  </span>
                  {document?.rejectionReason && <span>— {document.rejectionReason}</span>}
                </li>
              ))}
            </ul>
          )}
        </div>
        {isApiAuth() ? (
          // Real API: sending again is signing again (6. Submit for review).
          <Button asChild className="self-end max-sm:w-full">
            <Link href={stepHref("AGREEMENT")}>{t("onboarding.status.resubmit")}</Link>
          </Button>
        ) : (
          <Button
            className="self-end max-sm:w-full"
            onClick={() => send.mutate(undefined)}
            disabled={send.isPending || rejectedDocs.length > 0}
          >
            {send.isPending ? t("onboarding.saving") : t("onboarding.status.resubmit")}
          </Button>
        )}
        {rejectedDocs.length > 0 && (
          <p className="text-caption self-end">{t("onboarding.status.fixFirst")}</p>
        )}
      </CardContent>
    </Card>
  );
}

/** Demo only (fleet_plan.md P6.7): DeliGo's decision without the admin. */
function DemoDecision() {
  const t = useTranslations("onboarding.demo");
  const router = useRouter();
  const queryClient = useQueryClient();
  const [reason, setReason] = useState(t("defaultReason"));
  const decide = useOnboardingMutation({
    mutationFn: (decision: "APPROVE" | "REJECT") =>
      demoDecide(decision, reason.trim() || undefined),
    onSuccess: (view) => {
      if (view.accountStatus === "APPROVED") {
        toast.success(t("approved"));
        queryClient.clear();
        router.replace("/dashboard");
      } else toast.success(t("rejected"));
    },
  });
  return (
    <Card className="border-dashed" data-testid="demo-decision">
      <CardHeader>
        <CardTitle className="text-card-title flex items-center gap-2">
          <FlaskConical aria-hidden className="size-4" />
          {t("title")}
          <Badge variant="neutral">{t("badge")}</Badge>
        </CardTitle>
        <CardDescription>{t("body")}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <label className="flex flex-col gap-1.5">
          <span className="text-dense font-medium">{t("reason")}</span>
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={2} />
        </label>
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            variant="outline"
            onClick={() => decide.mutate("REJECT")}
            disabled={decide.isPending}
          >
            <XCircle aria-hidden />
            {t("reject")}
          </Button>
          <Button onClick={() => decide.mutate("APPROVE")} disabled={decide.isPending}>
            <ClipboardCheck aria-hidden />
            {t("approve")}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function Summary({ view }: { view: OnboardingView }) {
  const t = useTranslations("onboarding.status.summary");
  const format = useFormat();
  const { business, location, bank, agreement } = view;
  const sent = view.documents.filter((d) => d.document).length;
  const rows: [string, React.ReactNode][] = [
    [
      t("company"),
      business.commercialName
        ? `${business.legalName} (${business.commercialName})`
        : business.legalName,
    ],
    [t("nif"), business.nif],
    [
      t("manager"),
      // Only the parts that exist, once each (with the real API the "name" is the e-mail).
      [
        `${view.personal.firstName} ${view.personal.lastName}`.trim(),
        view.email,
        view.personal.phone,
      ]
        .filter((part, i, all) => part && all.indexOf(part) === i)
        .join(" · "),
    ],
    [
      t("address"),
      `${location.street}, ${location.postalCode} ${location.city}, ${location.district}`,
    ],
    [
      t("tvde"),
      business.tvdeLicenceExpiresAt
        ? `${business.tvdeLicenceNumber} · ${format.date(business.tvdeLicenceExpiresAt)}`
        : business.tvdeLicenceNumber || "—",
    ],
    [
      t("bank"),
      `${bank.holder} · ${bank.iban.slice(0, 4)} •••• ${bank.iban.slice(-4)}${bank.bankName ? ` · ${bank.bankName}` : ""}`,
    ],
    [t("documents"), t("documentsCount", { sent, total: view.documents.length })],
    [
      t("agreement"),
      agreement.signedAt
        ? agreement.signatory?.role
          ? t("signedBy", {
              name: agreement.signatory.name,
              role: agreement.signatory.role,
              date: format.date(agreement.signedAt),
            })
          : t("signedByNoRole", {
              name: agreement.signatory?.name ?? "—",
              date: format.date(agreement.signedAt),
            })
        : "—",
    ],
  ];
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-card-title">{t("title")}</CardTitle>
        <CardDescription>
          <StatusBadge kind="fleetAccount" value={view.accountStatus} />
        </CardDescription>
      </CardHeader>
      <CardContent>
        <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
          {rows.map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dt className="text-caption">{label}</dt>
              <dd className="text-dense break-words">{value}</dd>
            </div>
          ))}
        </dl>
        {agreement.signatureUrl && (
          <SignatureImage url={agreement.signatureUrl} alt={t("signature")} />
        )}
      </CardContent>
    </Card>
  );
}

/**
 * The signature, or nothing when it can't be shown. The ride API's storage
 * refuses public reads (403, 6 Dec 2026), so a real signature doesn't load
 * until the backend serves its files; a broken image box is worse than none.
 */
function SignatureImage({ url, alt }: { url: string; alt: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- a data URL or a storage URL, not an optimisable asset
    <img
      src={url}
      alt={alt}
      onError={() => setFailed(true)}
      className="mt-4 h-16 w-auto rounded border bg-white p-1"
    />
  );
}
