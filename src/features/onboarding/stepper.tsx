"use client";

import { Check, Lock } from "lucide-react";
import { useTranslations } from "next-intl";
import type { OnboardingStep } from "@/types/fleet";
import { Progress } from "@/components/ui/progress";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { FLOW_STEPS, stepHref, stepNumber } from "./steps";

type StepState = "done" | "current" | "todo";

/**
 * Doc §5: done / current / still to do. Desktop: a vertical list beside the
 * form; phone: "Step 3 of 9" with a bar. Done steps the fleet may still change
 * are links.
 */
export function Stepper({
  current,
  completed,
  editable,
}: {
  current: OnboardingStep;
  completed: readonly OnboardingStep[];
  editable: readonly OnboardingStep[];
}) {
  const t = useTranslations();
  const state = (s: OnboardingStep): StepState =>
    s === current ? "current" : completed.includes(s) ? "done" : "todo";
  const total = FLOW_STEPS.length;
  const n = stepNumber(current);

  return (
    <>
      <div className="flex flex-col gap-2 lg:hidden">
        <p className="text-caption">
          {t("onboarding.stepOf", { n, total })} ·{" "}
          <span className="font-medium text-foreground">
            {t(`enums.onboardingStep.${current}`)}
          </span>
        </p>
        <Progress value={(completed.length / total) * 100} aria-label={t("onboarding.progress")} />
      </div>
      <nav aria-label={t("onboarding.progress")} className="hidden lg:block">
        <ol className="flex flex-col gap-1">
          {FLOW_STEPS.map((s) => {
            const st = state(s);
            const linked =
              st !== "current" && (editable.includes(s) || s === "STATUS") && completed.includes(s);
            const body = (
              <>
                <span
                  className={cn(
                    "grid size-7 shrink-0 place-items-center rounded-full border text-xs font-semibold",
                    st === "done" && "border-success bg-success text-white",
                    st === "current" && "border-primary bg-primary text-primary-foreground",
                    st === "todo" && "text-muted-foreground",
                  )}
                  aria-hidden
                >
                  {st === "done" ? <Check className="size-4" /> : stepNumber(s)}
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span
                    className={cn(
                      "text-dense truncate",
                      st === "current" ? "font-semibold" : st === "todo" && "text-muted-foreground",
                    )}
                  >
                    {t(`enums.onboardingStep.${s}`)}
                  </span>
                  <span className="sr-only">{t(`onboarding.state.${st}`)}</span>
                </span>
                {st === "done" && !linked && s !== "ACCOUNT" && (
                  <Lock aria-hidden className="size-3.5 text-muted-foreground" />
                )}
              </>
            );
            return (
              <li key={s}>
                {linked ? (
                  <Link
                    href={stepHref(s)}
                    className="flex items-center gap-3 rounded-lg px-2 py-1.5 transition-colors hover:bg-muted"
                  >
                    {body}
                  </Link>
                ) : (
                  <div
                    className={cn(
                      "flex items-center gap-3 rounded-lg px-2 py-1.5",
                      st === "current" && "bg-accent",
                    )}
                    aria-current={st === "current" ? "step" : undefined}
                  >
                    {body}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      </nav>
    </>
  );
}
