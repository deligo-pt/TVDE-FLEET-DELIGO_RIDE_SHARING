"use client";

import { useMemo } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Landmark } from "lucide-react";
import { useForm, useWatch } from "react-hook-form";
import { useTranslations } from "next-intl";
import * as z from "zod/mini";
import { FormField } from "@/components/forms/form-field";
import { Input } from "@/components/ui/input";
import { useOnboardingMutation } from "@/hooks/queries/onboarding";
import { isApiAuth } from "@/lib/api/config";
import { bankFromIban } from "@/lib/banks";
import { isValidNif, isValidNipc, isValidPtIban, zIban, zMobile } from "@/lib/validators";
import { LICENCE_NUMBER, saveBank, saveBusiness, savePersonal } from "@/services/onboarding";
import { FormProblem, SaveButton, useErrorText, useSaveErrors } from "./form-parts";
import type { StepProps } from "./step-page";

const required = () => z.string().check(z.trim(), z.minLength(1, "required"));
const todayIso = () => new Date().toISOString().slice(0, 10);

// ── Step 3 ──────────────────────────────────────────────────────────────
const personalSchema = z.object({
  firstName: required(),
  lastName: required(),
  phone: zMobile(),
});
type PersonalValues = z.infer<typeof personalSchema>;

export function PersonalStep({ view, onSaved }: StepProps) {
  const t = useTranslations("onboarding.fields");
  const text = useErrorText();
  const form = useForm<PersonalValues>({
    resolver: zodResolver(personalSchema),
    defaultValues: view.personal,
  });
  const errors = useSaveErrors<keyof PersonalValues>({
    firstName: ["firstName", "required"],
    lastName: ["lastName", "required"],
    phone: ["phone", "mobile"],
  });
  const save = useOnboardingMutation({
    mutationFn: savePersonal,
    onSuccess: onSaved,
    onError: (e) => errors.handle(e, (f, m) => form.setError(f, { message: m })),
  });
  const { register, formState } = form;

  return (
    <form
      noValidate
      onSubmit={form.handleSubmit((v) => {
        errors.setProblem(null);
        save.mutate(v);
      })}
      className="flex flex-col gap-4 py-4"
    >
      <FormProblem problem={errors.problem} />
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label={t("firstName")} error={text(formState.errors.firstName?.message)}>
          {(p) => <Input {...p} {...register("firstName")} autoComplete="given-name" />}
        </FormField>
        <FormField label={t("lastName")} error={text(formState.errors.lastName?.message)}>
          {(p) => <Input {...p} {...register("lastName")} autoComplete="family-name" />}
        </FormField>
      </div>
      <FormField label={t("email")} hint={t("emailHint")}>
        {(p) => <Input {...p} value={view.email} readOnly disabled />}
      </FormField>
      <FormField
        label={t("phone")}
        hint={t("phoneHint")}
        error={text(formState.errors.phone?.message)}
      >
        {(p) => (
          <Input
            {...p}
            {...register("phone")}
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="+351 912 345 678"
          />
        )}
      </FormField>
      <SaveButton pending={save.isPending} />
    </form>
  );
}

// ── Step 4 ──────────────────────────────────────────────────────────────
const businessSchema = z.object({
  legalName: required(),
  commercialName: z.string(),
  licenceNumber: z.string().check(
    z.trim(),
    z.minLength(1, "required"),
    z.refine((v) => LICENCE_NUMBER.test(v), "licenceNumber"),
  ),
  nif: z.string().check(
    z.trim(),
    z.minLength(1, "required"),
    z.refine((v) => isValidNipc(v) || isValidNif(v), "taxId"),
  ),
  tvdeLicenceNumber: required(),
  tvdeLicenceExpiresAt: z.string().check(
    z.minLength(1, "date"),
    z.refine((v) => v > todayIso(), "notExpired"),
  ),
});
type BusinessValues = z.infer<typeof businessSchema>;

/**
 * Real API (6 Dec 2026): it takes no certificate access code and no licence
 * expiry, so those fields are not asked; it does take a contact phone.
 */
const API_MODE = isApiAuth();
const apiBusinessSchema = z.object({
  ...businessSchema.shape,
  licenceNumber: z.string(),
  tvdeLicenceExpiresAt: z.string(),
  contactPhone: z.string().check(
    z.trim(),
    z.refine((v) => !v || /^\+?[0-9 ]{9,16}$/.test(v), "phone"),
  ),
});

export function BusinessStep({ view, onSaved }: StepProps) {
  const t = useTranslations("onboarding.fields");
  const text = useErrorText();
  const form = useForm<BusinessValues & { contactPhone?: string }>({
    resolver: zodResolver(API_MODE ? apiBusinessSchema : businessSchema),
    defaultValues: {
      ...view.business,
      tvdeLicenceExpiresAt: view.business.tvdeLicenceExpiresAt.slice(0, 10),
      contactPhone: view.personal.phone,
    },
  });
  const errors = useSaveErrors<keyof BusinessValues | "contactPhone">({
    contactPhone: ["contactPhone", "phone"],
    tradingName: ["commercialName", "required"],
    imtLicenceNumber: ["tvdeLicenceNumber", "required"],
    legalCompanyName: ["legalName", "required"],
    legalName: ["legalName", "required"],
    licenceNumber: ["licenceNumber", "licenceNumber"],
    nif: ["nif", "taxId"],
    tvdeLicenceNumber: ["tvdeLicenceNumber", "required"],
    tvdeLicenceExpiresAt: ["tvdeLicenceExpiresAt", "notExpired"],
  });
  const save = useOnboardingMutation({
    mutationFn: (v: BusinessValues & { contactPhone?: string }) =>
      saveBusiness({ ...v, tvdeLicenceExpiresAt: `${v.tvdeLicenceExpiresAt}T00:00:00.000Z` }),
    onSuccess: onSaved,
    onError: (e) => errors.handle(e, (f, m) => form.setError(f, { message: m })),
  });
  const { register, formState } = form;
  const e = formState.errors;

  return (
    <form
      noValidate
      onSubmit={form.handleSubmit((v) => {
        errors.setProblem(null);
        save.mutate(v);
      })}
      className="flex flex-col gap-4 py-4"
    >
      <FormProblem problem={errors.problem} />
      <FormField label={t("legalName")} error={text(e.legalName?.message)}>
        {(p) => <Input {...p} {...register("legalName")} autoComplete="organization" />}
      </FormField>
      <FormField label={t("commercialName")} hint={t("optional")}>
        {(p) => <Input {...p} {...register("commercialName")} />}
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        {!API_MODE && (
          <FormField
            label={t("licenceNumber")}
            hint={t("licenceNumberHint")}
            error={text(e.licenceNumber?.message)}
          >
            {(p) => (
              <Input
                {...p}
                {...register("licenceNumber")}
                inputMode="numeric"
                placeholder="0000-0000-0000"
              />
            )}
          </FormField>
        )}
        <FormField label={t("nif")} hint={t("nifHint")} error={text(e.nif?.message)}>
          {(p) => <Input {...p} {...register("nif")} inputMode="numeric" maxLength={11} />}
        </FormField>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          label={t("tvdeLicenceNumber")}
          hint={t("tvdeLicenceHint")}
          error={text(e.tvdeLicenceNumber?.message)}
        >
          {(p) => (
            <Input {...p} {...register("tvdeLicenceNumber")} placeholder="TVDE-OP-2026-00000" />
          )}
        </FormField>
        {API_MODE ? (
          <FormField
            label={t("contactPhone")}
            hint={t("contactPhoneHint")}
            error={text(e.contactPhone?.message)}
          >
            {(p) => (
              <Input
                {...p}
                {...register("contactPhone")}
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                placeholder="+351 211 234 567"
              />
            )}
          </FormField>
        ) : (
          <FormField
            label={t("tvdeLicenceExpiresAt")}
            error={text(e.tvdeLicenceExpiresAt?.message)}
          >
            {(p) => (
              <Input {...p} {...register("tvdeLicenceExpiresAt")} type="date" min={todayIso()} />
            )}
          </FormField>
        )}
      </div>
      <SaveButton pending={save.isPending} />
    </form>
  );
}

// ── Step 7 ──────────────────────────────────────────────────────────────
const bankSchema = z.object({ holder: required(), iban: zIban() });
type BankValues = z.infer<typeof bankSchema>;

export function BankStep({ view, onSaved }: StepProps) {
  const t = useTranslations("onboarding.fields");
  const text = useErrorText();
  const form = useForm<BankValues>({
    resolver: zodResolver(bankSchema),
    defaultValues: {
      holder: view.bank.holder || view.business.legalName,
      iban: view.bank.iban,
    },
  });
  const errors = useSaveErrors<keyof BankValues>({
    holder: ["holder", "required"],
    iban: ["iban", "iban"],
  });
  const save = useOnboardingMutation({
    mutationFn: saveBank,
    onSuccess: onSaved,
    onError: (e) => errors.handle(e, (f, m) => form.setError(f, { message: m })),
  });
  const iban = useWatch({ control: form.control, name: "iban" }) ?? "";
  const bank = useMemo(() => (isValidPtIban(iban) ? bankFromIban(iban) : null), [iban]);
  const { register, formState } = form;

  return (
    <form
      noValidate
      onSubmit={form.handleSubmit((v) => {
        errors.setProblem(null);
        save.mutate(v);
      })}
      className="flex flex-col gap-4 py-4"
    >
      <FormProblem problem={errors.problem} />
      <FormField
        label={t("holder")}
        hint={t("holderHint")}
        error={text(formState.errors.holder?.message)}
      >
        {(p) => <Input {...p} {...register("holder")} />}
      </FormField>
      <FormField label={t("iban")} error={text(formState.errors.iban?.message)}>
        {(p) => (
          <Input
            {...p}
            {...register("iban")}
            autoComplete="off"
            spellCheck={false}
            placeholder="PT50 0000 0000 0000 0000 0000 0"
            className="font-mono"
          />
        )}
      </FormField>
      <p className="text-dense flex items-center gap-2 text-muted-foreground" aria-live="polite">
        <Landmark aria-hidden className="size-4" />
        {bank ? t("bankName", { bank }) : isValidPtIban(iban) ? t("bankUnknown") : t("bankHint")}
      </p>
      <p className="text-caption">{t("ibanProofHint")}</p>
      <SaveButton pending={save.isPending} />
    </form>
  );
}
