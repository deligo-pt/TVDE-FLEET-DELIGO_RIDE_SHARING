"use client";

import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2, Loader2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useForm } from "react-hook-form";
import * as z from "zod/mini";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

/** Error messages are translation keys under `public.contact.form`. */
const schema = z.object({
  name: z.string().check(z.trim(), z.minLength(1, "required")),
  email: z.string().check(z.trim(), z.minLength(1, "required"), z.email("invalidEmail")),
  phone: z.string().check(z.trim(), z.refine((v) => v === "" || /^\+?[\d\s()-]{9,17}$/.test(v), "invalidPhone")),
  company: z.string().check(z.trim()),
  message: z.string().check(z.trim(), z.minLength(1, "required"), z.minLength(10, "tooShort")),
});
type Values = z.infer<typeof schema>;
type ErrorKey = "required" | "invalidEmail" | "invalidPhone" | "tooShort";
const EMPTY: Values = { name: "", email: "", phone: "", company: "", message: "" };

/** Contact form (doc §7.0) — validates, then shows a success message. Demo: nothing is sent. */
export function ContactForm() {
  const t = useTranslations("public.contact.form");
  const [sent, setSent] = useState<{ name: string; email: string } | null>(null);
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: EMPTY, mode: "onTouched" });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = async (values: Values) => {
    await new Promise((r) => setTimeout(r, 600));
    setSent({ name: values.name, email: values.email });
    form.reset(EMPTY);
  };

  if (sent)
    return (
      <div role="status" className="flex flex-col items-center rounded-2xl border bg-card p-8 text-center">
        <CheckCircle2 className="size-12 text-success" aria-hidden />
        <h2 className="mt-4 text-xl font-semibold">{t("successTitle")}</h2>
        <p className="mt-2 text-muted-foreground">{t("successText", sent)}</p>
        <p className="mt-1 text-xs text-muted-foreground">{t("demoNote")}</p>
        <Button variant="outline" className="mt-6" onClick={() => setSent(null)}>
          {t("again")}
        </Button>
      </div>
    );

  const field = (name: keyof Values, label: string, props: React.ComponentProps<typeof Input> = {}) => {
    const error = errors[name]?.message;
    const id = `contact-${name}`;
    return (
      <div className="grid gap-2">
        <Label htmlFor={id}>{label}</Label>
        <Input id={id} aria-invalid={Boolean(error)} aria-describedby={error ? `${id}-error` : undefined} {...props} {...form.register(name)} />
        {error && (
          <p id={`${id}-error`} className="text-sm text-destructive">
            {t(error as ErrorKey)}
          </p>
        )}
      </div>
    );
  };
  const messageError = errors.message?.message;

  return (
    <form noValidate onSubmit={form.handleSubmit(onSubmit)} className="grid gap-5 rounded-2xl border bg-card p-6 shadow-sm sm:p-8">
      <h2 className="text-xl font-semibold">{t("title")}</h2>
      <div className="grid gap-5 sm:grid-cols-2">
        {field("name", t("name"), { autoComplete: "name" })}
        {field("email", t("email"), { type: "email", autoComplete: "email" })}
        {field("phone", t("phone"), { type: "tel", autoComplete: "tel" })}
        {field("company", t("company"), { autoComplete: "organization" })}
      </div>
      <div className="grid gap-2">
        <Label htmlFor="contact-message">{t("message")}</Label>
        <Textarea
          id="contact-message"
          rows={5}
          aria-invalid={Boolean(messageError)}
          aria-describedby={messageError ? "contact-message-error" : undefined}
          {...form.register("message")}
        />
        {messageError && (
          <p id="contact-message-error" className="text-sm text-destructive">
            {t(messageError as ErrorKey)}
          </p>
        )}
      </div>
      <Button type="submit" size="lg" disabled={isSubmitting} className="sm:justify-self-start">
        {isSubmitting && <Loader2 className="animate-spin" aria-hidden />}
        {isSubmitting ? t("sending") : t("submit")}
      </Button>
    </form>
  );
}
