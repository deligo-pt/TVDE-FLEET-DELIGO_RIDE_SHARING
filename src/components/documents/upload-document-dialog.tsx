"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import type { DocumentOwnerType, DocumentType } from "@/types/document";
import { FileUploadField, type PickedFile } from "@/components/forms/file-upload-field";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useUploadDocument } from "@/hooks/queries/documents";
import { isServiceError } from "@/lib/service-error";

/** Types that need an expiry date (same list as the service). */
const NEEDS_EXPIRY: readonly DocumentType[] = [
  "DRIVING_LICENCE",
  "TVDE_CERTIFICATE",
  "ID_CARD",
  "RESIDENCE_PERMIT",
  "CRIMINAL_RECORD",
  "INSURANCE",
  "INSPECTION",
  "COMPANY_CERTIFICATE",
  "TVDE_OPERATOR_LICENCE",
];

export type UploadTarget = {
  ownerType: DocumentOwnerType;
  ownerId: string;
  type: DocumentType;
  replacing: boolean;
};

/**
 * Upload or replace one document: file + expiry date → `uploadDocument`
 * (validated again by the service), with a simulated progress bar.
 */
export function UploadDocumentDialog({
  target,
  onOpenChange,
  send,
}: {
  target: UploadTarget | null;
  onOpenChange: (open: boolean) => void;
  /**
   * Real API (6 Dec 2026): sends the file itself instead of the sample
   * `uploadDocument`. No expiry date is asked (the API takes none).
   */
  send?: (type: DocumentType, file: File) => Promise<unknown>;
}) {
  return (
    <Dialog open={target !== null} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        {target && (
          <UploadForm
            key={`${target.ownerId}-${target.type}`}
            target={target}
            send={send}
            onDone={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function UploadForm({
  target,
  onDone,
  send,
}: {
  target: UploadTarget;
  onDone: () => void;
  send?: (type: DocumentType, file: File) => Promise<unknown>;
}) {
  const t = useTranslations();
  const [file, setFile] = useState<PickedFile | null>(null);
  const [expiresAt, setExpiresAt] = useState("");
  const [progress, setProgress] = useState<number | undefined>();
  const [missing, setMissing] = useState(false);
  const demo = useUploadDocument(onDone);
  const real = useMutation({
    mutationFn: (picked: File) => send!(target.type, picked),
    onSuccess: () => {
      toast.success(t("documents.upload.sent"));
      onDone();
    },
  });
  const upload = send ? real : demo;
  const needsExpiry = !send && NEEDS_EXPIRY.includes(target.type);
  const typeLabel = t(`enums.documentType.${target.type}`);
  const serverError = isServiceError(upload.error) ? upload.error : null;
  const today = new Date().toISOString().slice(0, 10);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file || (needsExpiry && !expiresAt)) {
      setMissing(true);
      return;
    }
    // Simulated progress while the request runs (a server action reports none);
    // slower for a real upload, which takes seconds, not a fake 0.5 s.
    setProgress(5);
    const timer = window.setInterval(
      () => setProgress((p) => Math.min(90, (p ?? 0) + (send ? 5 : 15))),
      send ? 400 : 120,
    );
    try {
      if (send) await real.mutateAsync(file.file);
      else
        await demo.mutateAsync({
          ownerType: target.ownerType,
          ownerId: target.ownerId,
          type: target.type,
          file: {
            name: file.file.name,
            size: file.file.size,
            mimeType: file.file.type,
            previewUrl: file.previewUrl,
          },
          expiresAt: needsExpiry ? new Date(`${expiresAt}T23:59:59Z`).toISOString() : undefined,
        });
      setProgress(100);
    } catch {
      setProgress(undefined);
    } finally {
      window.clearInterval(timer);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="grid gap-5">
      <DialogHeader>
        <DialogTitle>
          {t(target.replacing ? "documents.upload.replaceTitle" : "documents.upload.uploadTitle", {
            type: typeLabel,
          })}
        </DialogTitle>
        <DialogDescription>{t("documents.upload.description")}</DialogDescription>
      </DialogHeader>
      <FileUploadField
        value={file}
        onChange={setFile}
        progress={upload.isPending ? progress : undefined}
        disabled={upload.isPending}
        error={
          serverError?.field === "file"
            ? t("validation.fileType")
            : missing && !file
              ? t("validation.required")
              : undefined
        }
      />
      {needsExpiry && (
        <div className="grid gap-2">
          <Label htmlFor="doc-expires">{t("documents.upload.expiresAt")}</Label>
          <Input
            id="doc-expires"
            type="date"
            min={today}
            value={expiresAt}
            disabled={upload.isPending}
            onChange={(e) => setExpiresAt(e.target.value)}
            aria-invalid={(missing && !expiresAt) || serverError?.field === "expiresAt"}
          />
          {((missing && !expiresAt) || serverError?.field === "expiresAt") && (
            <p className="text-sm text-destructive">{t("validation.required")}</p>
          )}
        </div>
      )}
      {serverError && !serverError.field && (
        <p className="text-sm text-destructive">{serverError.message}</p>
      )}
      <DialogFooter>
        <Button type="submit" disabled={upload.isPending}>
          {upload.isPending ? t("dialogs.working") : t("documents.upload.submit")}
        </Button>
      </DialogFooter>
    </form>
  );
}
