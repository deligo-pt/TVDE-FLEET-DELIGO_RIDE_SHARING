"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import type { DocumentType } from "@/types/document";
import { DocumentPreviewDialog } from "@/components/detail/document-preview-dialog";
import { DocumentCard } from "@/components/documents/document-card";
import {
  UploadDocumentDialog,
  type UploadTarget,
} from "@/components/documents/upload-document-dialog";
import { useOnboardingMutation } from "@/hooks/queries/onboarding";
import { isApiAuth } from "@/lib/api/config";
import { qk } from "@/lib/query-keys";
import { isServiceError } from "@/lib/service-error";
import { completeDocuments, uploadOnboardingDocument } from "@/services/onboarding";
import { FormProblem, SaveButton } from "./form-parts";
import type { StepProps } from "./step-page";

/**
 * Step 6 (doc §5.3): every company document, each uploaded on its own
 * (PDF/JPG/PNG ≤ 10 MB, preview before sending, expiry where it applies).
 * After a rejection only the documents DeliGo refused can be replaced.
 */
export function DocumentsStep({ view, onSaved }: StepProps) {
  const t = useTranslations("onboarding.documents");
  const [target, setTarget] = useState<UploadTarget | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  // "missing" is drawn from the live count, so it follows each upload.
  const [problem, setProblem] = useState<"missing" | "error" | null>(null);
  const queryClient = useQueryClient();
  const api = isApiAuth();
  // Real API: the file goes to the API; its answer (the whole view) replaces
  // the cache, so the card shows the new copy at once.
  const send = async (type: DocumentType, file: File) =>
    queryClient.setQueryData(qk.onboarding.view(), await uploadOnboardingDocument(type, file));
  // Real API: no Preview for now. The API's storage refuses public reads (403,
  // 6 Dec 2026) and has no file endpoint, so it would open an error page.
  // Bring it back (window.open(document.fileUrl)) once the backend serves files.
  const openPreview = api ? undefined : setPreview;
  const rejected = view.accountStatus === "REJECTED";
  const missing = view.documents.filter(
    (d) => !d.document || d.document.status === "REJECTED",
  ).length;

  const done = useOnboardingMutation({
    mutationFn: () => completeDocuments(),
    onSuccess: onSaved,
    onError: (e) => setProblem(isServiceError(e) && e.field === "documents" ? "missing" : "error"),
  });

  const upload = (type: DocumentType) =>
    setTarget({
      ownerType: "FLEET",
      ownerId: view.fleetId,
      type,
      replacing: view.documents.some((d) => d.type === type && d.document),
    });

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setProblem(null);
        if (missing) return setProblem("missing");
        done.mutate(undefined);
      }}
      className="flex flex-col gap-4 py-4"
    >
      <p className="text-dense text-muted-foreground" aria-live="polite">
        {missing ? t("remaining", { count: missing }) : t("allSent")}
      </p>
      {rejected && <p className="text-dense">{t("lockedAfterReview")}</p>}
      <FormProblem
        problem={
          problem === "missing"
            ? missing
              ? t("missing", { count: missing })
              : null
            : problem && t("error")
        }
      />
      <div className="grid gap-3 sm:grid-cols-2">
        {view.documents.map(({ type, document }) => {
          const locked = rejected && document && document.status !== "REJECTED";
          return (
            <DocumentCard
              key={type}
              type={type}
              document={document}
              onPreview={openPreview}
              onUpload={upload}
              disabledReason={locked ? t("notReopened") : undefined}
            />
          );
        })}
      </div>
      <SaveButton pending={done.isPending} />
      <UploadDocumentDialog
        target={target}
        onOpenChange={(open) => !open && setTarget(null)}
        send={api ? send : undefined}
      />
      <DocumentPreviewDialog
        documentId={preview}
        onOpenChange={(open) => !open && setPreview(null)}
      />
    </form>
  );
}
