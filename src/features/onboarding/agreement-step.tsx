"use client";

import { useState } from "react";
import { FileSignature, PenLine, Upload } from "lucide-react";
import { useTranslations } from "next-intl";
import { InlineAlert } from "@/components/feedback/inline-alert";
import { FileUploadField, type PickedFile } from "@/components/forms/file-upload-field";
import { FormField } from "@/components/forms/form-field";
import { SignaturePad } from "@/components/forms/signature-pad";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useOnboardingMutation } from "@/hooks/queries/onboarding";
import { isApiAuth } from "@/lib/api/config";
import { fileToDataUrl } from "@/lib/file-data-url";
import { isServiceError } from "@/lib/service-error";
import { useFormat } from "@/lib/use-format";
import { signAndSubmit, type SignInput } from "@/services/onboarding";
import { SaveButton, type ErrorKey } from "./form-parts";
import type { StepProps } from "./step-page";

type Errors = Partial<Record<"name" | "role" | "signature" | "stamp" | "accept", ErrorKey>>;
const IMAGE = ["image/png", "image/jpeg"];

const groupIban = (iban: string) => iban.replace(/(.{4})/g, "$1 ").trim();

/**
 * Real API (6 Dec 2026): the signer is the signed-in account (`MYSELF`); the
 * API takes no representative, role or company stamp, so those are hidden.
 */
const API_MODE = isApiAuth();

/**
 * Step 8 (doc §5.1): review the agreement generated from steps 3–7, choose
 * who signs (self or an authorised representative), sign by drawing or by
 * uploading an image, optionally add the company stamp — *Sign & submit*
 * sends the onboarding to DeliGo (→ SUBMITTED).
 */
export function AgreementStep({ view, onSaved }: StepProps) {
  const t = useTranslations("onboarding.agreement");
  const tv = useTranslations("validation");
  const tr = useTranslations();
  const format = useFormat();
  const managerName = `${view.personal.firstName} ${view.personal.lastName}`.trim();
  const [signatory, setSignatory] = useState<SignInput["signatoryType"]>("SELF");
  const [name, setName] = useState("");
  const [role, setRole] = useState("Gerente");
  const [method, setMethod] = useState<SignInput["method"]>("DRAWN");
  const [drawing, setDrawing] = useState<string | null>(null);
  const [upload, setUpload] = useState<PickedFile | null>(null);
  const [stamp, setStamp] = useState<PickedFile | null>(null);
  const [accept, setAccept] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [problem, setProblem] = useState<string | null>(null);

  const sign = useOnboardingMutation({
    mutationFn: signAndSubmit,
    onSuccess: onSaved,
    onError: (e) => {
      const field = isServiceError(e) ? e.field : undefined;
      if (field === "signatoryName") return setErrors({ name: "required" });
      if (field === "signatoryRole") return setErrors({ role: "required" });
      if (field === "signature") return setErrors({ signature: "signature" });
      if (field === "stamp") return setErrors({ stamp: "fileType" });
      if (field === "accept") return setErrors({ accept: "accept" });
      // Real API: its message names what is missing ("400 … missing fields").
      setProblem(
        API_MODE && isServiceError(e) && e.code !== "NETWORK"
          ? e.message
          : tr(`feedback.errors.${isServiceError(e) ? e.code : "UNKNOWN"}`),
      );
    },
  });

  const signerName = signatory === "SELF" ? managerName : name.trim();
  const { business, location, bank } = view;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setProblem(null);
    const next: Errors = {};
    if (!API_MODE && signatory === "AUTHORIZED_REPRESENTATIVE" && !name.trim())
      next.name = "required";
    if (!API_MODE && !role.trim()) next.role = "required";
    if (method === "DRAWN" && !drawing) next.signature = "signature";
    if (method === "UPLOADED" && (!upload || !IMAGE.includes(upload.file.type)))
      next.signature = upload ? "fileType" : "signature";
    if (stamp && !IMAGE.includes(stamp.file.type)) next.stamp = "fileType";
    if (!accept) next.accept = "accept";
    setErrors(next);
    if (Object.keys(next).length) return;
    const asInput = async (picked: PickedFile) => ({
      name: picked.file.name,
      size: picked.file.size,
      mimeType: picked.file.type,
      previewUrl: await fileToDataUrl(picked.file),
    });
    sign.mutate({
      signatoryType: signatory,
      signatoryName: signatory === "SELF" ? undefined : name,
      signatoryRole: role,
      method,
      drawing: method === "DRAWN" ? (drawing ?? undefined) : undefined,
      file: method === "UPLOADED" && upload ? await asInput(upload) : undefined,
      stamp: stamp ? await asInput(stamp) : undefined,
      accept,
    });
  };

  const summary: [string, string][] = [
    [t("legalName"), business.legalName],
    [t("nif"), business.nif],
    [t("commercialName"), business.commercialName || "—"],
    [t("address"), `${location.street}, ${location.postalCode} ${location.city}`],
    [t("country"), location.country],
    [
      t("representative"),
      API_MODE ? view.email : signerName ? `${signerName} · ${role || "—"}` : "—",
    ],
    [t("iban"), groupIban(bank.iban)],
  ];

  return (
    <form noValidate onSubmit={(e) => void submit(e)} className="flex flex-col gap-6 py-4">
      {problem && <InlineAlert tone="danger">{problem}</InlineAlert>}

      {/* The generated agreement (the PDF comes from DeliGo once the backend exists). */}
      <section
        aria-labelledby="agreement-doc"
        className="rounded-xl border bg-muted/40 p-4 sm:p-6"
        data-testid="agreement-preview"
      >
        <div className="mb-4 flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-accent text-accent-foreground">
            <FileSignature aria-hidden className="size-5" />
          </span>
          <div>
            <h2 id="agreement-doc" className="text-card-title">
              {t("docTitle")}
            </h2>
            <p className="text-caption">
              {t("docMeta", { id: view.agreement.id, version: view.agreement.version })}
            </p>
          </div>
        </div>
        <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
          {summary.map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dt className="text-caption">{label}</dt>
              <dd className="text-dense break-words font-medium">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="text-caption mt-4 border-t pt-3">
          {t("pdfNote", { date: format.date(new Date()) })}
        </p>
      </section>

      {!API_MODE && (
        <fieldset className="flex flex-col gap-3">
          <legend className="text-dense mb-2 font-semibold">{t("whoSigns")}</legend>
          <RadioGroup
            value={signatory}
            onValueChange={(v) => setSignatory(v as SignInput["signatoryType"])}
            className="grid gap-2 sm:grid-cols-2"
          >
            {(["SELF", "AUTHORIZED_REPRESENTATIVE"] as const).map((value) => (
              <Label
                key={value}
                className="flex cursor-pointer items-start gap-3 rounded-lg border p-3 font-normal has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-accent/50"
              >
                <RadioGroupItem value={value} className="mt-0.5" />
                <span className="flex flex-col gap-0.5">
                  <span className="text-dense font-medium">{t(`signatory.${value}`)}</span>
                  <span className="text-caption">{t(`signatoryHint.${value}`)}</span>
                </span>
              </Label>
            ))}
          </RadioGroup>
          <div className="grid gap-4 sm:grid-cols-2">
            {signatory === "SELF" ? (
              <FormField label={t("signerName")}>
                {(p) => <Input {...p} value={managerName} readOnly disabled />}
              </FormField>
            ) : (
              <FormField label={t("repName")} error={errors.name && tv(errors.name)}>
                {(p) => (
                  <Input
                    {...p}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    autoComplete="name"
                  />
                )}
              </FormField>
            )}
            <FormField
              label={t("role")}
              hint={t("roleHint")}
              error={errors.role && tv(errors.role)}
            >
              {(p) => <Input {...p} value={role} onChange={(e) => setRole(e.target.value)} />}
            </FormField>
          </div>
        </fieldset>
      )}

      <fieldset className="flex flex-col gap-3">
        <legend className="text-dense mb-2 font-semibold">{t("signature")}</legend>
        <Tabs value={method} onValueChange={(v) => setMethod(v as SignInput["method"])}>
          <TabsList>
            <TabsTrigger value="DRAWN">
              <PenLine aria-hidden />
              {t("draw")}
            </TabsTrigger>
            <TabsTrigger value="UPLOADED">
              <Upload aria-hidden />
              {t("upload")}
            </TabsTrigger>
          </TabsList>
          <TabsContent value="DRAWN" className="pt-2">
            <SignaturePad
              label={t("padLabel")}
              invalid={Boolean(errors.signature)}
              onChange={(url) => {
                setDrawing(url);
                if (url) setErrors((x) => ({ ...x, signature: undefined }));
              }}
            />
          </TabsContent>
          <TabsContent value="UPLOADED" className="pt-2">
            <FileUploadField
              label={t("uploadLabel")}
              value={upload}
              onChange={(v) => {
                setUpload(v);
                setErrors((x) => ({ ...x, signature: undefined }));
              }}
            />
            <p className="text-caption mt-1">{t("imageOnly")}</p>
          </TabsContent>
        </Tabs>
        {errors.signature && (
          <p className="text-caption text-destructive" role="alert">
            {tv(errors.signature)}
          </p>
        )}
      </fieldset>

      {!API_MODE && (
        <fieldset className="flex flex-col gap-2">
          <legend className="text-dense mb-2 font-semibold">
            {t("stamp")}{" "}
            <span className="font-normal text-muted-foreground">({t("optional")})</span>
          </legend>
          <FileUploadField
            label={t("stampLabel")}
            value={stamp}
            onChange={setStamp}
            error={errors.stamp && tv(errors.stamp)}
          />
        </fieldset>
      )}

      <div className="flex flex-col gap-1">
        <Label className="flex items-start gap-3 font-normal">
          <Checkbox
            checked={accept}
            onCheckedChange={(v) => {
              setAccept(v === true);
              setErrors((x) => ({ ...x, accept: undefined }));
            }}
            aria-invalid={errors.accept ? true : undefined}
            className="mt-0.5"
          />
          <span className="text-dense">
            {API_MODE
              ? t("acceptApi", { company: business.legalName })
              : t("accept", { company: business.legalName, name: signerName || "—" })}
          </span>
        </Label>
        {errors.accept && (
          <p className="text-caption text-destructive" role="alert">
            {tv(errors.accept)}
          </p>
        )}
      </div>

      <SaveButton pending={sign.isPending} label={t("submit")} />
    </form>
  );
}
