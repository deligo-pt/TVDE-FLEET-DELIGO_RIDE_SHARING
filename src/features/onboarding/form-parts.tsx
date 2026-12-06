"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { InlineAlert } from "@/components/feedback/inline-alert";
import { Button } from "@/components/ui/button";
import { isApiAuth } from "@/lib/api/config";
import { isServiceError } from "@/lib/service-error";

/**
 * The message keys (`validation.*`) forms use. zod checks return these keys;
 * the service's VALIDATION errors are mapped to them by field.
 */
export type ErrorKey =
  | "required"
  | "nif"
  | "nipc"
  | "taxId"
  | "iban"
  | "postalCode"
  | "mobile"
  | "phone"
  | "email"
  | "emailTaken"
  | "passwordWeak"
  | "terms"
  | "licenceNumber"
  | "date"
  | "notExpired"
  | "district"
  | "pinRequired"
  | "pinOutside"
  | "pinFar"
  | "signature"
  | "accept"
  | "fileType"
  | "fileSize"
  | "fileEmpty";

/** `validation.<key>` for a zod message, which is always an ErrorKey. */
export function useErrorText() {
  const t = useTranslations("validation");
  return (message: string | undefined) => (message ? t(message as ErrorKey) : undefined);
}

/**
 * Turns a failed save into a field error (when the service named a field this
 * form has) or a banner. `fields` maps service field → message key.
 */
export function useSaveErrors<F extends string>(fields: Partial<Record<string, [F, ErrorKey]>>) {
  const t = useTranslations();
  const [problem, setProblem] = useState<string | null>(null);
  const handle = (error: unknown, setError: (field: F, message: ErrorKey) => void) => {
    if (isServiceError(error) && error.field && fields[error.field]) {
      const [field, key] = fields[error.field]!;
      return setError(field, key);
    }
    // Real API: its own message says what is wrong (e.g. "NIF already
    // registered", a 409 that is not the demo's "step not editable").
    if (
      isApiAuth() &&
      isServiceError(error) &&
      ["VALIDATION", "CONFLICT", "FORBIDDEN"].includes(error.code)
    )
      return setProblem(error.message);
    if (isServiceError(error) && error.code === "CONFLICT") {
      toast.error(t("onboarding.errors.notEditable"));
      return setProblem(t("onboarding.errors.notEditable"));
    }
    setProblem(t(`feedback.errors.${isServiceError(error) ? error.code : "UNKNOWN"}`));
  };
  return { problem, setProblem, handle };
}

export function FormProblem({ problem }: { problem: string | null }) {
  return problem ? <InlineAlert tone="danger">{problem}</InlineAlert> : null;
}

/** "Save and continue" — the same button closes every step form. */
export function SaveButton({ pending, label }: { pending: boolean; label?: string }) {
  const t = useTranslations("onboarding");
  return (
    <Button type="submit" size="lg" className="h-10 self-end max-sm:w-full" disabled={pending}>
      {pending ? t("saving") : (label ?? t("saveContinue"))}
    </Button>
  );
}
