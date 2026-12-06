"use client";

import { useEffect, useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Check, Circle, RotateCw } from "lucide-react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { useTranslations } from "next-intl";
import * as z from "zod/mini";
import { FormField } from "@/components/forms/form-field";
import { PasswordInput } from "@/components/forms/password-input";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { SignOutButton } from "@/features/auth/account-state-view";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useOnboarding } from "@/hooks/queries/onboarding";
import { useServiceMutation } from "@/hooks/queries/use-service-mutation";
import { Link, useRouter } from "@/i18n/navigation";
import {
  PASSWORD_MIN_LENGTH,
  meetsPasswordRules,
  passwordRules,
  type PasswordRule,
} from "@/lib/password";
import { isServiceError } from "@/lib/service-error";
import { writeSessionCookie } from "@/lib/session";
import { cn } from "@/lib/utils";
import { signUp } from "@/services/onboarding";
import { getPendingSignup, resetAuthDemo, startSignup, type PendingSignup } from "@/services/auth";
import { useSession } from "@/components/session/session-provider";
import { isApiAuth } from "@/lib/api/config";
import { InlineAlert } from "@/components/feedback/inline-alert";
import { SignupCodeStep } from "./signup-code";
import { FormProblem, SaveButton, useErrorText } from "./form-parts";
import { StepSkeleton } from "./step-page";
import { Stepper } from "./stepper";
import { FLOW_STEPS, stepHref } from "./steps";

const RULES: PasswordRule[] = ["length", "cases", "number", "symbol"];

const schema = z.object({
  email: z.string().check(z.trim(), z.minLength(1, "required"), z.email("email")),
  password: z.string().check(z.refine(meetsPasswordRules, "passwordWeak")),
  acceptTerms: z.boolean().check(z.refine((v) => v, "terms")),
});
type Values = z.infer<typeof schema>;

/**
 * Step 1 (doc §5.1): e-mail, strong password, accept the terms → the
 * account is created (PENDING) and signed in; step 2 asks for the e-mail code.
 *
 * Real signup (api_plan.md A2): the API creates the account only once the
 * e-mailed code is verified, so step 2 is `SignupCodeStep` on this same page
 * (guest), and a reload comes back to it while the signup is alive.
 */
export function CreateAccount() {
  const api = isApiAuth();
  const pendingQuery = useQuery({
    queryKey: ["signup", "pending"],
    queryFn: getPendingSignup,
    enabled: api,
    staleTime: Infinity,
  });
  // `undefined` = nothing chosen here yet; follow what the server remembers.
  const [chosen, setChosen] = useState<PendingSignup | null | undefined>(undefined);
  const [restarted, setRestarted] = useState(false);
  const pending = chosen !== undefined ? chosen : (pendingQuery.data ?? null);

  if (api && pendingQuery.isPending && chosen === undefined) return <StepSkeleton />;
  if (api && pending)
    return (
      <SignupCodeStep
        pending={pending}
        onUpdate={setChosen}
        onRestart={(expired) => {
          setRestarted(expired);
          setChosen(null);
        }}
      />
    );
  return <AccountForm onPending={setChosen} restarted={restarted} />;
}

function AccountForm({
  onPending,
  restarted,
}: {
  onPending: (pending: PendingSignup) => void;
  restarted: boolean;
}) {
  const api = isApiAuth();
  const t = useTranslations();
  const text = useErrorText();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [problem, setProblem] = useState<string | null>(null);
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { email: "", password: "", acceptTerms: false },
  });
  const password = useWatch({ control: form.control, name: "password" }) ?? "";
  const rules = useMemo(() => passwordRules(password), [password]);

  const create = useServiceMutation({
    mutationFn: async (v: Values) =>
      api
        ? ({ kind: "pending", pending: await startSignup(v) } as const)
        : ({ kind: "session", session: await signUp(v) } as const),
    invalidate: [],
    onSuccess: (result) => {
      if (result.kind === "pending") return onPending(result.pending);
      writeSessionCookie(result.session);
      queryClient.clear();
      router.replace(stepHref("VERIFY_EMAIL"));
    },
    onError: (e) => {
      if (isServiceError(e) && e.field === "email")
        return form.setError("email", {
          message: e.code === "CONFLICT" ? "emailTaken" : "email",
        });
      if (isServiceError(e) && e.field === "password")
        return form.setError("password", { message: "passwordWeak" });
      setProblem(t(`feedback.errors.${isServiceError(e) ? e.code : "UNKNOWN"}`));
    },
  });
  const { register, formState } = form;

  return (
    <div className="grid gap-6 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-10">
      <aside className="lg:sticky lg:top-6 lg:self-start">
        <Stepper current="ACCOUNT" completed={[]} editable={[]} />
      </aside>
      <section className="flex min-w-0 flex-col gap-4" aria-labelledby="step-title">
        <div className="flex flex-col gap-1">
          <p className="text-caption">
            {t("onboarding.stepOf", { n: 1, total: FLOW_STEPS.length })}
          </p>
          <h1 id="step-title" className="text-page-title">
            {t("onboarding.create.title")}
          </h1>
          <p className="text-dense text-muted-foreground">{t("onboarding.intro.ACCOUNT")}</p>
        </div>
        <Card>
          <CardContent className="py-2">
            <form
              noValidate
              onSubmit={form.handleSubmit((v) => {
                setProblem(null);
                create.mutate(v);
              })}
              className="flex flex-col gap-4 py-4"
            >
              {restarted && !problem && (
                <InlineAlert tone="info">{t("onboarding.signupCode.restart")}</InlineAlert>
              )}
              <FormProblem problem={problem} />
              <FormField
                label={t("onboarding.fields.email")}
                error={text(formState.errors.email?.message)}
              >
                {(p) => (
                  <Input
                    {...p}
                    {...register("email")}
                    type="email"
                    autoComplete="email"
                    inputMode="email"
                    autoFocus
                  />
                )}
              </FormField>
              <FormField
                label={t("onboarding.fields.password")}
                error={text(formState.errors.password?.message)}
              >
                {(p) => (
                  <PasswordInput {...p} {...register("password")} autoComplete="new-password" />
                )}
              </FormField>
              <ul className="grid gap-1 sm:grid-cols-2" aria-label={t("auth.reset.rulesTitle")}>
                {RULES.map((rule) => (
                  <li
                    key={rule}
                    className={cn(
                      "text-caption flex items-center gap-2",
                      rules[rule] && "text-success",
                    )}
                  >
                    {rules[rule] ? (
                      <Check aria-hidden className="size-3.5" />
                    ) : (
                      <Circle aria-hidden className="size-3.5" />
                    )}
                    {t(`auth.reset.rules.${rule}`, { min: PASSWORD_MIN_LENGTH })}
                  </li>
                ))}
              </ul>
              <div className="flex flex-col gap-1">
                <Controller
                  control={form.control}
                  name="acceptTerms"
                  render={({ field }) => (
                    <Label className="flex items-start gap-3 font-normal">
                      <Checkbox
                        checked={field.value}
                        onCheckedChange={(v) => field.onChange(v === true)}
                        aria-invalid={formState.errors.acceptTerms ? true : undefined}
                        className="mt-0.5"
                      />
                      <span className="text-dense">
                        {t.rich("onboarding.create.terms", {
                          terms: (chunks) => (
                            <Link
                              href="/terms-of-service"
                              target="_blank"
                              className="font-medium text-primary underline"
                            >
                              {chunks}
                            </Link>
                          ),
                          privacy: (chunks) => (
                            <Link
                              href="/privacy-policy"
                              target="_blank"
                              className="font-medium text-primary underline"
                            >
                              {chunks}
                            </Link>
                          ),
                        })}
                      </span>
                    </Label>
                  )}
                />
                {formState.errors.acceptTerms && (
                  <p className="text-caption text-destructive" role="alert">
                    {text(formState.errors.acceptTerms.message)}
                  </p>
                )}
              </div>
              <SaveButton pending={create.isPending} label={t("onboarding.create.submit")} />
            </form>
          </CardContent>
        </Card>
        <p className="text-dense text-muted-foreground">
          {t("onboarding.create.haveAccount")}{" "}
          <Link href="/login" className="font-medium text-primary hover:underline">
            {t("auth.login.submit")}
          </Link>
        </p>
      </section>
    </div>
  );
}

/** A signed-in fleet opening `/onboarding`: go to the first unfinished step. */
export function ResumeOnboarding() {
  const t = useTranslations("onboarding");
  const tc = useTranslations("common");
  const router = useRouter();
  const queryClient = useQueryClient();
  const { session } = useSession();
  const onboarding = useOnboarding();
  const step = onboarding.data?.step;
  const state = onboarding.data?.accountStatus;
  // Real sign-in borrows a sample registration (api_plan.md D5). When that
  // sample has moved to another state in this browser, the pages it points to
  // are closed to this account and the redirects would go round forever.
  const outOfStep = !!state && state !== session.accountStatus;
  const [resetting, setResetting] = useState(false);
  useEffect(() => {
    if (step && !outOfStep) router.replace(stepHref(state === "PENDING" ? step : "STATUS"));
  }, [step, state, outOfStep, router]);

  if (!onboarding.isError && !outOfStep) return <StepSkeleton />;
  const resetSample = async () => {
    setResetting(true);
    await resetAuthDemo();
    await queryClient.resetQueries();
    setResetting(false);
  };
  return (
    <Card className="mx-auto max-w-md">
      <CardContent className="flex flex-col items-center gap-3 py-8 text-center">
        <AlertTriangle aria-hidden className="size-8 text-destructive" />
        <h1 className="text-card-title">{t("loadErrorTitle")}</h1>
        <p role="alert" className="text-dense text-muted-foreground">
          {t(outOfStep ? "outOfStepBody" : "loadErrorBody")}
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          {outOfStep ? (
            <Button onClick={() => void resetSample()} disabled={resetting}>
              <RotateCw aria-hidden />
              {t("resetSample")}
            </Button>
          ) : (
            <Button variant="outline" onClick={() => void onboarding.refetch()}>
              <RotateCw aria-hidden />
              {tc("retry")}
            </Button>
          )}
          <SignOutButton variant="outline" />
        </div>
      </CardContent>
    </Card>
  );
}
