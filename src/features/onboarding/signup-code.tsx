"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { MailCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { InlineAlert } from "@/components/feedback/inline-alert";
import { FormField } from "@/components/forms/form-field";
import { OtpInput } from "@/components/forms/otp-input";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useServiceMutation } from "@/hooks/queries/use-service-mutation";
import { useRouter } from "@/i18n/navigation";
import { landingFor } from "@/lib/account-gate";
import { isServiceError } from "@/lib/service-error";
import { useSecondTick } from "@/lib/use-ticker";
import {
  cancelSignup,
  resendSignupCode,
  verifySignupCode,
  type PendingSignup,
} from "@/services/auth";
import { Stepper } from "./stepper";
import { FLOW_STEPS } from "./steps";

const clock = (ms: number) => {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
};

/**
 * Step 2 of a real signup (api_plan.md A2): the 6-digit code the API e-mailed.
 * The code is valid 5 minutes; a new one 60 s after the last, at most 3; 5
 * wrong codes or 15 minutes end the signup (`onRestart`). The right code
 * creates the account and signs it in.
 */
export function SignupCodeStep({
  pending,
  onUpdate,
  onRestart,
}: {
  pending: PendingSignup;
  onUpdate: (next: PendingSignup) => void;
  /** Back to step 1; `expired` shows why. */
  onRestart: (expired: boolean) => void;
}) {
  const t = useTranslations("onboarding.signupCode");
  const tr = useTranslations();
  const router = useRouter();
  const queryClient = useQueryClient();
  const now = useSecondTick();
  const [code, setCode] = useState("");
  const [problem, setProblem] = useState<string | null>(null);

  const handleError = (error: unknown) => {
    setCode("");
    if (isServiceError(error)) {
      if (error.field === "restart") return onRestart(true);
      if (error.field === "code") return setProblem(t("wrong"));
      if (error.field === "expired") return setProblem(t("codeExpired"));
      if (error.field === "resendLimit") return setProblem(t("resendLimit"));
    }
    setProblem(tr(`feedback.errors.${isServiceError(error) ? error.code : "UNKNOWN"}`));
  };

  const verify = useServiceMutation({
    mutationFn: verifySignupCode,
    invalidate: [],
    onSuccess: (session) => {
      queryClient.clear();
      toast.success(t("created"));
      router.replace(landingFor(session.accountStatus, null));
    },
    onError: handleError,
  });
  const resend = useServiceMutation({
    mutationFn: () => resendSignupCode(),
    invalidate: [],
    onSuccess: (next) => {
      onUpdate(next);
      setProblem(null);
      setCode("");
      toast.success(t("resent", { email: next.maskedTarget }));
    },
    onError: handleError,
  });
  const cancel = useServiceMutation({
    mutationFn: () => cancelSignup(),
    invalidate: [],
    onSuccess: () => onRestart(false),
    onError: () => onRestart(false),
  });

  // `now` is 0 until the ticker starts: treat the timers as just started.
  const at = now || pending.codeExpiresAt - 5 * 60_000;
  const codeLeft = pending.codeExpiresAt - at;
  const resendLeft = pending.resendAt - at;
  const busy = verify.isPending || resend.isPending || cancel.isPending;

  const submit = (value: string) => {
    if (value.length < 6) return setProblem(tr("onboarding.verify.incomplete"));
    setProblem(null);
    verify.mutate(value);
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-10">
      <aside className="lg:sticky lg:top-6 lg:self-start">
        <Stepper current="VERIFY_EMAIL" completed={["ACCOUNT"]} editable={[]} />
      </aside>
      <section className="flex min-w-0 flex-col gap-4" aria-labelledby="step-title">
        <div className="flex flex-col gap-1">
          <p className="text-caption">
            {tr("onboarding.stepOf", { n: 2, total: FLOW_STEPS.length })}
          </p>
          <h1 id="step-title" className="text-page-title">
            {t("title")}
          </h1>
          <p className="text-dense text-muted-foreground">{tr("onboarding.intro.VERIFY_EMAIL")}</p>
        </div>
        <Card>
          <CardContent className="py-2">
            <form
              noValidate
              onSubmit={(e) => {
                e.preventDefault();
                submit(code);
              }}
              className="flex flex-col gap-4 py-4"
            >
              <p className="text-dense flex items-start gap-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-accent text-accent-foreground">
                  <MailCheck aria-hidden className="size-5" />
                </span>
                <span>
                  {t("body", { email: pending.maskedTarget })}{" "}
                  <span className="text-muted-foreground">{t("spam")}</span>
                </span>
              </p>
              {problem && <InlineAlert tone="danger">{problem}</InlineAlert>}
              <FormField
                label={tr("onboarding.verify.label")}
                hint={codeLeft > 0 ? t("validFor", { time: clock(codeLeft) }) : t("codeExpired")}
              >
                {(p) => (
                  <OtpInput
                    {...p}
                    aria-invalid={problem ? true : p["aria-invalid"]}
                    value={code}
                    autoFocus
                    disabled={busy}
                    onChange={(value) => {
                      setCode(value);
                      setProblem(null);
                      if (value.length === 6 && !verify.isPending) submit(value);
                    }}
                  />
                )}
              </FormField>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-col items-start">
                  <Button
                    type="button"
                    variant="link"
                    className="-ml-3"
                    onClick={() => resend.mutate(undefined)}
                    disabled={busy || resendLeft > 0 || pending.resendsLeft === 0}
                  >
                    {resendLeft > 0 && pending.resendsLeft > 0
                      ? tr("onboarding.verify.resendIn", { time: clock(resendLeft) })
                      : tr("onboarding.verify.resend")}
                  </Button>
                  <span className="text-caption">
                    {t("resendsLeft", { count: pending.resendsLeft })}
                  </span>
                </div>
                <Button type="submit" size="lg" className="h-10 max-sm:w-full" disabled={busy}>
                  {verify.isPending
                    ? tr("onboarding.verify.verifying")
                    : tr("onboarding.verify.submit")}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
        <p className="text-dense text-muted-foreground">
          <Button
            type="button"
            variant="link"
            className="h-auto p-0"
            onClick={() => cancel.mutate(undefined)}
            disabled={busy}
          >
            {t("otherEmail")}
          </Button>
        </p>
      </section>
    </div>
  );
}
