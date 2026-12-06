"use client";

import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Check, Copy, KeyRound, Mail, UserPlus } from "lucide-react";
import { Controller, useForm } from "react-hook-form";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import * as z from "zod/mini";
import type { CreatedDriver } from "@/types/driver";
import { DetailHeader } from "@/components/detail/detail-parts";
import { InlineAlert } from "@/components/feedback/inline-alert";
import { FormField } from "@/components/forms/form-field";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useErrorText } from "@/features/onboarding/form-parts";
import { useCreateDriver } from "@/hooks/queries/drivers";
import { Link } from "@/i18n/navigation";
import { isServiceError } from "@/lib/service-error";
import { useFormat } from "@/lib/use-format";
import { zMobile } from "@/lib/validators";

const name = (max: number) =>
  z.string().check(z.trim(), z.minLength(1, "required"), z.maxLength(max, "required"));

const schema = z.object({
  firstName: name(60),
  lastName: name(80),
  email: z.string().check(z.trim(), z.minLength(1, "required"), z.email("email")),
  phone: zMobile(),
  sendEmail: z.boolean(),
});
type Values = z.infer<typeof schema>;

const EMPTY: Values = { firstName: "", lastName: "", email: "", phone: "", sendEmail: true };

/**
 * Add driver — doc §7.3, plan P8 (food portal: e-mail + password creates the
 * account, then the profile is completed). Step 1 creates the login; the
 * temporary password is shown once, then the fleet opens the driver page to
 * fill the profile and send the documents (P9).
 * ⚑ Q5: if drivers sign up themselves, this becomes "Invite driver" (e-mail only).
 */
export function AddDriver() {
  const t = useTranslations();
  const [created, setCreated] = useState<CreatedDriver | null>(null);

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <DetailHeader
        backHref="/drivers"
        backLabel={t("drivers.new.back")}
        title={t("nav.items.driversNew")}
        subtitle={t("drivers.new.subtitle")}
      />
      {created ? (
        <CreatedCard created={created} onAnother={() => setCreated(null)} />
      ) : (
        <AddDriverForm onCreated={setCreated} />
      )}
    </div>
  );
}

function AddDriverForm({ onCreated }: { onCreated: (created: CreatedDriver) => void }) {
  const t = useTranslations();
  const text = useErrorText();
  const [problem, setProblem] = useState<string | null>(null);
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: EMPTY });
  const { register, formState } = form;

  const create = useCreateDriver();
  const submit = form.handleSubmit((values) => {
    setProblem(null);
    create.mutate(values, {
      onSuccess: (result) => {
        toast.success(t("drivers.new.created", { name: `${values.firstName} ${values.lastName}` }));
        onCreated(result);
      },
      onError: (e) => {
        if (isServiceError(e) && (e.field === "email" || e.field === "phone")) {
          const key =
            e.code === "CONFLICT"
              ? e.field === "email"
                ? "drivers.new.errors.emailTaken"
                : "drivers.new.errors.phoneTaken"
              : e.field === "email"
                ? "validation.email"
                : "validation.mobile";
          return form.setError(e.field, { type: "server", message: t(key) });
        }
        if (isServiceError(e) && (e.field === "firstName" || e.field === "lastName"))
          return form.setError(e.field, { type: "server", message: t("validation.required") });
        setProblem(t(`feedback.errors.${isServiceError(e) ? e.code : "UNKNOWN"}`));
      },
    });
  });
  // Server errors arrive translated; zod's are message keys.
  const error = (field: keyof Values) => {
    const e = formState.errors[field];
    return e?.type === "server" ? e.message : text(e?.message);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("drivers.new.loginTitle")}</CardTitle>
        <CardDescription>{t("drivers.new.loginHint")}</CardDescription>
      </CardHeader>
      <CardContent>
        <form noValidate onSubmit={submit} className="flex flex-col gap-4" data-testid="add-driver">
          {problem && <InlineAlert tone="danger">{problem}</InlineAlert>}
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label={t("drivers.new.firstName")} error={error("firstName")}>
              {(p) => <Input {...p} {...register("firstName")} autoComplete="off" autoFocus />}
            </FormField>
            <FormField label={t("drivers.new.lastName")} error={error("lastName")}>
              {(p) => <Input {...p} {...register("lastName")} autoComplete="off" />}
            </FormField>
          </div>
          <FormField
            label={t("drivers.new.email")}
            hint={t("drivers.new.emailHint")}
            error={error("email")}
          >
            {(p) => (
              <Input
                {...p}
                {...register("email")}
                type="email"
                inputMode="email"
                autoComplete="off"
              />
            )}
          </FormField>
          <FormField
            label={t("drivers.new.phone")}
            hint={t("drivers.new.phoneHint")}
            error={error("phone")}
          >
            {(p) => (
              <Input
                {...p}
                {...register("phone")}
                type="tel"
                inputMode="tel"
                autoComplete="off"
                placeholder="+351 912 345 678"
              />
            )}
          </FormField>
          <Controller
            control={form.control}
            name="sendEmail"
            render={({ field }) => (
              <Label className="flex items-start gap-3 rounded-lg border p-3 font-normal">
                <Switch checked={field.value} onCheckedChange={field.onChange} className="mt-0.5" />
                <span className="flex flex-col gap-0.5">
                  <span className="text-dense font-medium">{t("drivers.new.sendEmail")}</span>
                  <span className="text-caption">{t("drivers.new.sendEmailHint")}</span>
                </span>
              </Label>
            )}
          />
          <InlineAlert tone="info">{t("drivers.new.nextStep")}</InlineAlert>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button asChild variant="outline">
              <Link href="/drivers">{t("common.cancel")}</Link>
            </Button>
            <Button type="submit" disabled={create.isPending}>
              <UserPlus aria-hidden />
              {create.isPending ? t("drivers.new.creating") : t("drivers.new.submit")}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

/** The login, once: e-mail and the temporary password, with copy and next steps. */
function CreatedCard({ created, onAnother }: { created: CreatedDriver; onAnother: () => void }) {
  const t = useTranslations();
  const f = useFormat();
  const [copied, setCopied] = useState(false);
  const { driver } = created;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(
        `${t("drivers.new.email")}: ${driver.email}\n${t("drivers.new.password")}: ${created.temporaryPassword}`,
      );
      setCopied(true);
      toast.success(t("drivers.new.copied"));
    } catch {
      toast.error(t("drivers.new.copyFailed"));
    }
  };

  return (
    <Card data-testid="driver-created">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <span className="grid size-8 place-items-center rounded-full bg-success-soft text-success">
            <Check aria-hidden className="size-4" />
          </span>
          {t("drivers.new.doneTitle", { name: `${driver.firstName} ${driver.lastName}` })}
        </CardTitle>
        <CardDescription>
          {driver.id} · {f.phone(driver.phone)}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <dl className="grid gap-3 rounded-lg border bg-muted/40 p-4 sm:grid-cols-[auto_1fr] sm:gap-x-6">
          <dt className="text-caption flex items-center gap-1.5">
            <Mail aria-hidden className="size-3.5" />
            {t("drivers.new.email")}
          </dt>
          <dd className="text-dense font-medium break-all">{driver.email}</dd>
          <dt className="text-caption flex items-center gap-1.5">
            <KeyRound aria-hidden className="size-3.5" />
            {t("drivers.new.password")}
          </dt>
          <dd
            className="font-mono text-base font-semibold tracking-wide"
            data-testid="temp-password"
          >
            {created.temporaryPassword}
          </dd>
        </dl>
        <InlineAlert tone={created.emailSent ? "success" : "warning"}>
          {created.emailSent
            ? t("drivers.new.emailSent", { email: driver.email })
            : t("drivers.new.handOver")}
        </InlineAlert>
        <p className="text-caption">{t("drivers.new.onceOnly")}</p>
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:justify-end">
          <Button variant="outline" onClick={copy}>
            {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
            {t("drivers.new.copy")}
          </Button>
          <Button variant="outline" onClick={onAnother}>
            <UserPlus aria-hidden />
            {t("drivers.new.another")}
          </Button>
          <Button asChild>
            <Link href={`/drivers/${driver.id}`}>{t("drivers.new.completeProfile")}</Link>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
