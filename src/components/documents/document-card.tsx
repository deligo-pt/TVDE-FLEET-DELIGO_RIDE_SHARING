"use client";

import { Eye, FileText, RefreshCw, Upload } from "lucide-react";
import { useTranslations } from "next-intl";
import type { DocumentStatus, DocumentType } from "@/types/document";
import { ExpiryBadge } from "@/components/badges/expiry-badge";
import { StatusBadge } from "@/components/badges/status-badge";
import { Button } from "@/components/ui/button";
import { useFormat } from "@/lib/use-format";
import { cn } from "@/lib/utils";

type CardDocument = {
  id: string;
  status: DocumentStatus;
  expiresAt?: string;
  submittedAt?: string;
  rejectionReason?: string;
};

/**
 * One required document of a driver, vehicle or the fleet (doc §7.11): type,
 * DeliGo's status, expiry with countdown, DeliGo's rejection reason and the
 * fleet's actions — Preview / Replace, or Upload when missing. No approve or
 * reject: reviewing is DeliGo's.
 */
export function DocumentCard({
  type,
  document,
  onPreview,
  onUpload,
  disabledReason,
}: {
  type: DocumentType;
  /** Absent = never sent. */
  document?: CardDocument;
  onPreview?: (id: string) => void;
  /** Upload (missing) or Replace (exists). */
  onUpload?: (type: DocumentType) => void;
  /** Why upload/replace is not allowed right now (shown instead of the button). */
  disabledReason?: string;
}) {
  const t = useTranslations();
  const f = useFormat();
  const attention = !document || document.status === "REJECTED" || document.status === "EXPIRED";

  return (
    <article
      className={cn(
        "flex flex-col gap-3 rounded-xl border bg-card p-4",
        attention && "border-warning/50",
        document?.status === "REJECTED" && "border-destructive/50",
      )}
      data-document-type={type}
    >
      <header className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
          <FileText className="size-4" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold">{t(`enums.documentType.${type}`)}</h3>
          <p className="text-caption text-muted-foreground">
            {document?.submittedAt
              ? t("documents.card.submitted", { date: f.date(document.submittedAt) })
              : !document
                ? t("documents.card.missing")
                : null}
          </p>
        </div>
        {document && <StatusBadge kind="document" value={document.status} />}
      </header>

      {document && (
        <div className="text-caption flex flex-wrap items-center gap-2 text-muted-foreground">
          {document.expiresAt ? (
            <>
              <span>{t("documents.card.expires", { date: f.date(document.expiresAt) })}</span>
              {/* Validity only means something once DeliGo approved it. */}
              {(document.status === "APPROVED" || document.status === "EXPIRED") && (
                <ExpiryBadge expiresAt={document.expiresAt} />
              )}
            </>
          ) : (
            <span>{t("documents.card.noExpiry")}</span>
          )}
        </div>
      )}

      {document?.status === "REJECTED" && document.rejectionReason && (
        <p className="rounded-md bg-danger-soft px-3 py-2 text-sm">
          <span className="font-medium">{t("documents.card.rejectedBy")}:</span>{" "}
          {document.rejectionReason}
        </p>
      )}

      <footer className="mt-auto flex flex-wrap items-center gap-2">
        {document && onPreview && (
          <Button type="button" variant="outline" size="sm" onClick={() => onPreview(document.id)}>
            <Eye aria-hidden />
            {t("documents.card.preview")}
          </Button>
        )}
        {onUpload &&
          (disabledReason ? (
            <span className="text-caption text-muted-foreground">{disabledReason}</span>
          ) : (
            <Button
              type="button"
              size="sm"
              variant={attention ? "default" : "ghost"}
              onClick={() => onUpload(type)}
            >
              {document ? <RefreshCw aria-hidden /> : <Upload aria-hidden />}
              {document ? t("documents.card.replace") : t("documents.card.upload")}
            </Button>
          ))}
      </footer>
    </article>
  );
}
