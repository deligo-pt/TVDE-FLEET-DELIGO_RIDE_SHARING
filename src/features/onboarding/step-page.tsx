"use client";

import { useEffect } from "react";
import { ArrowLeft } from "lucide-react";
import { useTranslations } from "next-intl";
import type { OnboardingStep } from "@/types/fleet";
import { ErrorState } from "@/components/feedback/states";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { InlineAlert } from "@/components/feedback/inline-alert";
import { Skeleton } from "@/components/ui/skeleton";
import { useOnboarding } from "@/hooks/queries/onboarding";
import { Link, useRouter } from "@/i18n/navigation";
import type { OnboardingView } from "@/services/onboarding";
import { AgreementStep } from "./agreement-step";
import { DocumentsStep } from "./documents-step";
import { LocationStep } from "./location-step";
import { BankStep, BusinessStep, PersonalStep } from "./simple-steps";
import { Stepper } from "./stepper";
import { FLOW_STEPS, nextStep, previousStep, stepHref, stepNumber } from "./steps";
import { VerifyEmailStep } from "./verify-email-step";

export type StepProps = {
  view: OnboardingView;
  /** Saved: go on (next step, or the status page for a reopened step). */
  onSaved: (view: OnboardingView) => void;
};

const FORMS: Partial<Record<OnboardingStep, (props: StepProps) => React.ReactNode>> = {
  VERIFY_EMAIL: VerifyEmailStep,
  PERSONAL: PersonalStep,
  BUSINESS: BusinessStep,
  LOCATION: LocationStep,
  DOCUMENTS: DocumentsStep,
  BANK: BankStep,
  AGREEMENT: AgreementStep,
};

/** Where a fleet that can't open `step` belongs instead (null = it can). */
function redirectFor(view: OnboardingView, step: OnboardingStep): OnboardingStep | null {
  if (view.accountStatus !== "PENDING" && view.accountStatus !== "REJECTED") return "STATUS";
  if (view.editableSteps.includes(step)) return null;
  return view.accountStatus === "PENDING" ? view.step : "STATUS";
}

/** One onboarding step: stepper beside the form; wrong-step URLs go to the right one. */
export function OnboardingStepPage({ step }: { step: OnboardingStep }) {
  const t = useTranslations();
  const router = useRouter();
  const onboarding = useOnboarding();
  const view = onboarding.data;
  const target = view ? redirectFor(view, step) : null;

  useEffect(() => {
    if (target) router.replace(stepHref(target));
  }, [target, router]);

  if (onboarding.isError)
    return <ErrorState error={onboarding.error} onRetry={() => void onboarding.refetch()} />;
  if (!view || target) return <StepSkeleton />;

  const Form = FORMS[step];
  const back = previousStep(step);
  const canGoBack = back && view.editableSteps.includes(back);
  const onSaved = (saved: OnboardingView) => {
    if (saved.accountStatus === "PENDING") {
      const next = nextStep(step);
      router.push(stepHref(saved.editableSteps.includes(next) ? next : saved.step));
    } else router.push(stepHref("STATUS"));
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-10">
      <aside className="lg:sticky lg:top-6 lg:self-start">
        <Stepper current={step} completed={view.completedSteps} editable={view.editableSteps} />
      </aside>
      <section className="flex min-w-0 flex-col gap-4" aria-labelledby="step-title">
        <div className="flex flex-col gap-1">
          <p className="text-caption">
            {t("onboarding.stepOf", { n: stepNumber(step), total: FLOW_STEPS.length })}
          </p>
          <h1 id="step-title" className="text-page-title">
            {t(`enums.onboardingStep.${step}`)}
          </h1>
          <p className="text-dense text-muted-foreground">{t(`onboarding.intro.${step}`)}</p>
        </div>
        {view.accountStatus === "PENDING" && (
          <InlineAlert tone="info" className="py-3">
            <p className="font-semibold">{t("onboarding.pendingTitle")}</p>
            <p className="text-muted-foreground">{t("onboarding.pendingBody")}</p>
          </InlineAlert>
        )}
        {view.accountStatus === "REJECTED" && view.rejection && (
          <p className="text-dense rounded-xl border border-destructive/30 bg-danger-soft p-3">
            <span className="font-semibold text-destructive">
              {t("onboarding.status.reason")}:{" "}
            </span>
            {view.rejection.reason}
          </p>
        )}
        <Card>
          <CardContent className="py-2">
            {Form && <Form key={step} view={view} onSaved={onSaved} />}
          </CardContent>
        </Card>
        {canGoBack && (
          <Button variant="ghost" asChild className="self-start">
            <Link href={stepHref(back)}>
              <ArrowLeft aria-hidden />
              {t("onboarding.back")}
            </Link>
          </Button>
        )}
      </section>
    </div>
  );
}

export function StepSkeleton() {
  return (
    <div className="grid gap-6 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-10" aria-busy>
      <div className="hidden flex-col gap-2 lg:flex">
        {Array.from({ length: FLOW_STEPS.length }, (_, i) => (
          <Skeleton key={i} className="h-9" />
        ))}
      </div>
      <div className="flex flex-col gap-4">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-9 w-2/3" />
        <Skeleton className="h-72" />
      </div>
    </div>
  );
}
