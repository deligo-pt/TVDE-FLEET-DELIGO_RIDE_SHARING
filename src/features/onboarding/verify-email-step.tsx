"use client";

import { useState } from "react";
import { MailCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { InlineAlert } from "@/components/feedback/inline-alert";
import { FormField } from "@/components/forms/form-field";
import { OtpInput } from "@/components/forms/otp-input";
import { Button } from "@/components/ui/button";
import { useOnboardingMutation } from "@/hooks/queries/onboarding";
import { useServiceMutation } from "@/hooks/queries/use-service-mutation";
import { qk } from "@/lib/query-keys";
import { isServiceError } from "@/lib/service-error";
import { useFormat } from "@/lib/use-format";
import { useSecondTick } from "@/lib/use-ticker";
import { DEMO_EMAIL_CODE, resendEmailCode, verifyEmail } from "@/services/onboarding";
import type { StepProps } from "./step-page";

const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

/**
 * Step 2 (doc §5.1): the 6-digit code sent to the e-mail. "Resend" opens 60 s
 * after the last code; 5 wrong codes pause for 15 minutes.
 */
export function VerifyEmailStep({ view, onSaved }: StepProps) {
  const t = useTranslations("onboarding.verify");
  const tr = useTranslations();
  const format = useFormat();
  const now = useSecondTick();
  const [code, setCode] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [pausedUntil, setPausedUntil] = useState<number | null>(
    view.emailCode.pausedUntil ? Date.parse(view.emailCode.pausedUntil) : null,
  );
  const [resendAt, setResendAt] = useState(Date.parse(view.emailCode.resendAt));

  const handleError = (error: unknown) => {
    setCode("");
    if (isServiceError(error)) {
      if (error.field === "code")
        return setProblem(t("wrong", { count: Number(error.details?.attemptsLeft ?? 0) }));
      if (error.field === "paused") {
        setProblem(null);
        return setPausedUntil(Number(error.details?.until ?? 0));
      }
      if (error.field === "tooSoon") return;
    }
    setProblem(tr(`feedback.errors.${isServiceError(error) ? error.code : "UNKNOWN"}`));
  };

  const verify = useOnboardingMutation({
    mutationFn: verifyEmail,
    onSuccess: onSaved,
    onError: handleError,
  });
  const resend = useServiceMutation({
    mutationFn: () => resendEmailCode(),
    invalidate: [qk.onboarding.all],
    onSuccess: (state) => {
      setResendAt(Date.parse(state.resendAt));
      setProblem(null);
      toast.success(t("resent", { email: view.email }));
    },
    onError: handleError,
  });

  const current = now || 0;
  const paused = pausedUntil !== null && current > 0 && pausedUntil > current;
  const resendIn = current ? Math.max(0, Math.ceil((resendAt - current) / 1000)) : 60;
  const submit = (value: string) => {
    if (value.length < 6) return setProblem(t("incomplete"));
    setProblem(null);
    verify.mutate(value);
  };

  return (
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
        <span>{t("body", { email: view.email })}</span>
      </p>
      {paused && (
        <InlineAlert tone="danger">
          {t("paused", {
            time: format.time(pausedUntil),
            minutes: Math.max(1, Math.ceil((pausedUntil - current) / 60_000)),
          })}
        </InlineAlert>
      )}
      {problem && !paused && <InlineAlert tone="danger">{problem}</InlineAlert>}
      <FormField label={t("label")} hint={t("demoCode", { code: DEMO_EMAIL_CODE })}>
        {(p) => (
          <OtpInput
            {...p}
            aria-invalid={problem ? true : p["aria-invalid"]}
            value={code}
            autoFocus
            disabled={verify.isPending || paused}
            onChange={(value) => {
              setCode(value);
              setProblem(null);
              if (value.length === 6 && !verify.isPending) submit(value);
            }}
          />
        )}
      </FormField>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button
          type="button"
          variant="link"
          className="-ml-3"
          onClick={() => resend.mutate(undefined)}
          disabled={resend.isPending || resendIn > 0 || paused}
        >
          {resendIn > 0 ? t("resendIn", { time: clock(resendIn) }) : t("resend")}
        </Button>
        <Button
          type="submit"
          size="lg"
          className="h-10 max-sm:w-full"
          disabled={verify.isPending || paused}
        >
          {verify.isPending ? t("verifying") : t("submit")}
        </Button>
      </div>
    </form>
  );
}
