"use client";

import { useMemo, useRef, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, MonitorSmartphone } from "lucide-react";
import { useForm } from "react-hook-form";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import * as z from "zod/mini";
import type { DeviceLimitChallenge } from "@/types/auth";
import { InlineAlert } from "@/components/feedback/inline-alert";
import { FormField } from "@/components/forms/form-field";
import { PasswordInput } from "@/components/forms/password-input";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useServiceMutation } from "@/hooks/queries/use-service-mutation";
import { Link, useRouter } from "@/i18n/navigation";
import { SIGNUP_PATH, landingFor } from "@/lib/account-gate";
import { isServiceError } from "@/lib/service-error";
import { isApiAuth } from "@/lib/api/config";
import { writeSessionCookie, type Session } from "@/lib/session";
import { useFormat } from "@/lib/use-format";
import { useSecondTick } from "@/lib/use-ticker";
import { LOCK_MS, continueWithDeviceLimit, signIn } from "@/services/auth";
import { AuthHeading } from "./auth-heading";
import { DemoAccounts } from "./demo-accounts";

/** Banner from the URL: the session expired, or the password was just reset. */
export type LoginNotice = "expired" | "reset";

const DEMO_PASSWORD = "demo-password";

type Problem =
  | { kind: "credentials"; attemptsLeft: number }
  | { kind: "locked"; until: number }
  | { kind: "deviceExpired" }
  /** Real sign-in (api_plan.md A1): the API doesn't say how many tries are left. */
  | { kind: "apiCredentials" }
  /** A driver, customer or admin account: valid, but not for this panel. */
  | { kind: "wrongApp" }
  /** Suspended, deactivated or not active yet. */
  | { kind: "blocked" }
  /** Retry-After from the API, as the time it ends. */
  | { kind: "rateLimited"; until: number }
  | { kind: "other"; code: string };

/**
 * Login (doc §7.1): e-mail + password → (when the account is on too many
 * devices) pick one to sign out → session cookie → back to `next` if this
 * account state may open it, else the state's home (§E).
 */
export function LoginFlow({ next, notice }: { next: string | null; notice: LoginNotice | null }) {
  const t = useTranslations("auth");
  const router = useRouter();
  const queryClient = useQueryClient();
  const [challenge, setChallenge] = useState<DeviceLimitChallenge | null>(null);
  const [email, setEmail] = useState("");
  const [problem, setProblem] = useState<Problem | null>(null);

  const finish = (session: Session) => {
    writeSessionCookie(session);
    // A new manager starts with an empty cache (nothing from the previous session).
    queryClient.clear();
    toast.success(t("welcome", { name: session.name.split(" ")[0] ?? session.name }));
    router.replace(landingFor(session.accountStatus, next));
  };

  if (challenge) {
    return (
      <DeviceLimitStep
        challenge={challenge}
        onSignedIn={finish}
        onBack={(expired) => {
          setChallenge(null);
          setProblem(expired ? { kind: "deviceExpired" } : null);
        }}
      />
    );
  }

  return (
    <CredentialsStep
      defaultEmail={email}
      notice={notice}
      problem={problem}
      setProblem={setProblem}
      onSignedIn={finish}
      onDeviceLimit={(c, typed) => {
        setEmail(typed);
        setChallenge(c);
      }}
    />
  );
}

function CredentialsStep({
  defaultEmail,
  notice,
  problem,
  setProblem,
  onSignedIn,
  onDeviceLimit,
}: {
  defaultEmail: string;
  notice: LoginNotice | null;
  problem: Problem | null;
  setProblem: (p: Problem | null) => void;
  onSignedIn: (session: Session) => void;
  onDeviceLimit: (challenge: DeviceLimitChallenge, email: string) => void;
}) {
  const t = useTranslations();
  const submitRef = useRef<HTMLButtonElement>(null);
  const api = isApiAuth();
  const [remember, setRemember] = useState(false);

  const schema = useMemo(() => {
    const required = t("auth.login.errors.required");
    return z.object({
      email: z
        .string()
        .check(z.trim(), z.minLength(1, required), z.email(t("auth.login.errors.email"))),
      password: z.string().check(z.minLength(1, required)),
    });
  }, [t]);
  type Values = z.infer<typeof schema>;

  const { register, handleSubmit, setValue, getValues, clearErrors, formState } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { email: defaultEmail, password: "" },
  });

  const mutation = useServiceMutation({
    mutationFn: (v: Values) => signIn({ ...v, rememberMe: remember }),
    invalidate: [],
    onSuccess: (result, v) =>
      result.status === "SIGNED_IN"
        ? onSignedIn(result.session)
        : onDeviceLimit(result.challenge, v.email),
    onError: (error) => {
      setValue("password", "");
      if (isServiceError(error) && error.code === "RATE_LIMITED")
        return setProblem({
          kind: "rateLimited",
          until: Date.now() + Number(error.details?.retryAfter ?? 900) * 1000,
        });
      if (api && isServiceError(error) && error.field === "credentials")
        return setProblem({ kind: "apiCredentials" });
      if (isServiceError(error) && (error.field === "wrongApp" || error.field === "blocked"))
        return setProblem({ kind: error.field });
      if (isServiceError(error) && error.field === "credentials")
        return setProblem({
          kind: "credentials",
          attemptsLeft: Number(error.details?.attemptsLeft ?? 0),
        });
      if (isServiceError(error) && error.field === "locked")
        return setProblem({ kind: "locked", until: Number(error.details?.until ?? 0) });
      setProblem({ kind: "other", code: isServiceError(error) ? error.code : "UNKNOWN" });
    },
  });

  const fill = (email: string, password: string) => {
    setValue("email", email);
    setValue("password", password);
    clearErrors();
    setProblem(null);
    submitRef.current?.focus();
  };

  const pending = mutation.isPending;
  return (
    <>
      <AuthHeading title={t("auth.login.title")} subtitle={t("auth.login.subtitle")} />
      <form
        onSubmit={handleSubmit((v) => {
          setProblem(null);
          mutation.mutate(v);
        })}
        className="flex flex-col gap-4"
        noValidate
      >
        {notice && !problem && (
          <InlineAlert tone={notice === "reset" ? "success" : "info"}>
            {t(`auth.login.notices.${notice}`)}
          </InlineAlert>
        )}
        {problem && <ProblemAlert problem={problem} />}
        <FormField label={t("auth.login.email")} error={formState.errors.email?.message}>
          {(p) => (
            <Input
              {...p}
              {...register("email")}
              type="email"
              autoComplete="username"
              inputMode="email"
              autoFocus
              disabled={pending}
              className="h-10"
            />
          )}
        </FormField>
        <FormField label={t("auth.login.password")} error={formState.errors.password?.message}>
          {(p) => (
            <PasswordInput
              {...p}
              {...register("password")}
              autoComplete="current-password"
              disabled={pending}
              className="h-10"
            />
          )}
        </FormField>
        {api ? (
          // No forgot-password endpoint yet (api_plan.md D8): the link is hidden.
          <div className="flex items-center gap-2">
            <Checkbox
              id="remember"
              checked={remember}
              onCheckedChange={(v) => setRemember(v === true)}
              disabled={pending}
            />
            <Label htmlFor="remember" className="text-dense font-normal">
              {t("auth.login.remember")}
            </Label>
          </div>
        ) : (
          <Link
            href="/forgot-password"
            className="text-dense -mt-1 self-end font-medium text-primary hover:underline"
          >
            {t("auth.login.forgot")}
          </Link>
        )}
        <Button ref={submitRef} type="submit" size="lg" className="h-10" disabled={pending}>
          {pending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
          {pending ? t("auth.login.submitting") : t("auth.login.submit")}
        </Button>
        <p className="text-dense text-center text-muted-foreground">
          {t("auth.login.noAccount")}{" "}
          <Link href={SIGNUP_PATH} className="font-medium text-primary hover:underline">
            {t("auth.login.signUp")}
          </Link>
        </p>
      </form>
      {!api && (
        <DemoAccounts
          onPick={(email) => fill(email, DEMO_PASSWORD)}
          onWrongPassword={(password) => fill(getValues("email"), password)}
        />
      )}
    </>
  );
}

/** Wrong password (with tries left) or the 15-minute lock with a live countdown. */
function ProblemAlert({ problem }: { problem: Problem }) {
  const t = useTranslations();
  const format = useFormat();
  const now = useSecondTick();

  if (problem.kind === "rateLimited") {
    const left = now ? problem.until - now : 60_000;
    if (left <= 0) return null;
    return (
      <InlineAlert tone="danger">
        {t("auth.login.errors.rateLimited", { minutes: Math.max(1, Math.ceil(left / 60_000)) })}
      </InlineAlert>
    );
  }
  if (problem.kind === "locked") {
    // `now` is 0 only before the ticker starts: show the full lock until then.
    const left = now ? problem.until - now : LOCK_MS;
    // Lock over: the alert goes; the next try counts from zero.
    if (left <= 0) return null;
    return (
      <InlineAlert tone="danger">
        {t("auth.login.errors.locked", {
          time: format.time(problem.until),
          minutes: Math.max(1, Math.ceil(left / 60_000)),
        })}{" "}
        <Link href="/forgot-password" className="font-medium underline">
          {t("auth.login.forgot")}
        </Link>
      </InlineAlert>
    );
  }
  return (
    <InlineAlert tone="danger">
      {problem.kind === "credentials"
        ? t("auth.login.errors.credentials", { count: problem.attemptsLeft })
        : problem.kind === "apiCredentials" ||
            problem.kind === "wrongApp" ||
            problem.kind === "blocked"
          ? t(`auth.login.errors.${problem.kind}`)
          : problem.kind === "deviceExpired"
            ? t("auth.login.errors.deviceExpired")
            : t(`feedback.errors.${problem.code as "UNKNOWN"}`)}
    </InlineAlert>
  );
}

/** Doc §7.1 device limit: list the devices, suggest signing out the oldest. */
function DeviceLimitStep({
  challenge,
  onSignedIn,
  onBack,
}: {
  challenge: DeviceLimitChallenge;
  onSignedIn: (session: Session) => void;
  onBack: (expired: boolean) => void;
}) {
  const t = useTranslations();
  const format = useFormat();
  const [problem, setProblem] = useState<string | null>(null);
  const oldest = challenge.devices[0];

  const mutation = useServiceMutation({
    mutationFn: (deviceId: string) => continueWithDeviceLimit(challenge.id, deviceId),
    invalidate: [],
    onSuccess: onSignedIn,
    onError: (error) => {
      if (isServiceError(error) && error.field === "expired") return onBack(true);
      setProblem(t(`feedback.errors.${isServiceError(error) ? error.code : "UNKNOWN"}`));
    },
  });
  const pending = mutation.isPending;

  return (
    <>
      <span
        className="mb-4 grid size-12 place-items-center rounded-full bg-warning-soft text-warning"
        aria-hidden
      >
        <MonitorSmartphone className="size-6" />
      </span>
      <AuthHeading
        title={t("auth.devices.title")}
        subtitle={t("auth.devices.body", { limit: challenge.limit })}
      />
      {problem && (
        <InlineAlert tone="danger" className="mb-4">
          {problem}
        </InlineAlert>
      )}
      <ul className="flex flex-col divide-y rounded-xl border" aria-label={t("auth.devices.title")}>
        {challenge.devices.map((device) => (
          <li key={device.id} className="flex flex-wrap items-center gap-3 p-3">
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-dense flex items-center gap-2 font-medium">
                {device.label} · {device.location}
                {device.id === oldest?.id && (
                  <Badge variant="neutral" className="text-micro h-5">
                    {t("auth.devices.oldest")}
                  </Badge>
                )}
              </span>
              <span className="text-caption">
                {t("auth.devices.signedIn", { date: format.relative(device.signedInAt) })} ·{" "}
                {t("auth.devices.lastActive", { time: format.relative(device.lastActiveAt) })}
              </span>
            </span>
            <Button
              variant="ghost"
              size="sm"
              disabled={pending}
              onClick={() => mutation.mutate(device.id)}
            >
              {t("auth.devices.signOutThis")}
            </Button>
          </li>
        ))}
      </ul>
      <div className="mt-6 flex flex-col gap-2">
        <Button
          size="lg"
          className="h-10"
          disabled={pending || !oldest}
          onClick={() => oldest && mutation.mutate(oldest.id)}
          autoFocus
        >
          {pending ? t("auth.devices.continuing") : t("auth.devices.signOutOldest")}
        </Button>
        <Button variant="ghost" disabled={pending} onClick={() => onBack(false)}>
          {t("auth.devices.cancel")}
        </Button>
      </div>
    </>
  );
}
