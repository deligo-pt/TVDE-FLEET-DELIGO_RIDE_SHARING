"use client";

import { useEffect, useId, useRef, useState } from "react";
import Image from "next/image";
import { FileText, RefreshCw, UploadCloud, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { UPLOAD_EXTENSIONS, validateUpload } from "@/lib/validators";
import { cn } from "@/lib/utils";

const formatSize = (bytes: number) =>
  bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / 1024 / 1024).toFixed(1)} MB`;

/** The picked file plus an object URL for image previews. */
export type PickedFile = { file: File; previewUrl?: string };

/**
 * Drag & drop or pick one document (PDF/JPG/PNG ≤ 10 MB, §G). Checks type and
 * size before anything is sent, previews images, shows a PDF's name, and the
 * (simulated) upload progress. Controlled: the form owns `value`.
 */
export function FileUploadField({
  value,
  onChange,
  progress,
  error,
  disabled,
  label,
}: {
  value: PickedFile | null;
  onChange: (value: PickedFile | null) => void;
  /** 0–100 while uploading. */
  progress?: number;
  /** A server-side error (already translated). */
  error?: string;
  disabled?: boolean;
  label?: string;
}) {
  const t = useTranslations();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const shownError = localError ?? error;
  const uploading = progress !== undefined;

  // Release the preview URL when the file changes or the field unmounts.
  useEffect(() => {
    const url = value?.previewUrl;
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [value?.previewUrl]);

  const pick = (file: File | undefined) => {
    if (!file) return;
    const problem = validateUpload({ name: file.name, size: file.size, mimeType: file.type });
    if (problem) {
      setLocalError(t(`validation.${problem}`));
      return;
    }
    setLocalError(null);
    onChange({
      file,
      previewUrl: file.type.startsWith("image/") ? URL.createObjectURL(file) : undefined,
    });
  };

  const openPicker = () => input.current?.click();

  return (
    <div className="grid gap-2">
      <span id={`${id}-label`} className="text-sm font-medium">
        {label ?? t("documents.upload.label")}
      </span>
      <input
        ref={input}
        id={id}
        type="file"
        accept={UPLOAD_EXTENSIONS}
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        disabled={disabled || uploading}
        onChange={(e) => {
          pick(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      {value ? (
        <div
          className="flex items-center gap-3 rounded-lg border bg-card p-3"
          aria-describedby={shownError ? `${id}-error` : undefined}
        >
          {value.previewUrl ? (
            <Image
              src={value.previewUrl}
              alt=""
              width={56}
              height={56}
              unoptimized
              className="size-14 shrink-0 rounded-md border object-cover"
            />
          ) : (
            <span className="grid size-14 shrink-0 place-items-center rounded-md border bg-muted text-muted-foreground">
              <FileText className="size-6" aria-hidden />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{value.file.name}</p>
            <p className="text-caption text-muted-foreground">
              {formatSize(value.file.size)} ·{" "}
              {uploading
                ? t("documents.upload.uploading", { percent: Math.round(progress) })
                : t("documents.upload.ready")}
            </p>
            {uploading && (
              <Progress
                value={progress}
                className="mt-2 h-1.5"
                aria-label={t("documents.upload.uploading", { percent: Math.round(progress) })}
              />
            )}
          </div>
          {!uploading && (
            <div className="flex shrink-0 gap-1">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={openPicker}
                aria-label={t("documents.upload.replace")}
                disabled={disabled}
              >
                <RefreshCw />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => onChange(null)}
                aria-label={t("documents.upload.remove")}
                disabled={disabled}
              >
                <X />
              </Button>
            </div>
          )}
        </div>
      ) : (
        <button
          type="button"
          disabled={disabled}
          onClick={openPicker}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            pick(e.dataTransfer.files[0]);
          }}
          aria-labelledby={`${id}-label`}
          aria-describedby={`${id}-hint${shownError ? ` ${id}-error` : ""}`}
          className={cn(
            "flex flex-col items-center gap-2 rounded-lg border-2 border-dashed px-4 py-8 text-center transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-50",
            dragging
              ? "border-primary bg-brand-50 dark:bg-brand-950/40"
              : "border-input hover:border-primary/60 hover:bg-muted/50",
            shownError && "border-destructive",
          )}
        >
          <UploadCloud className="size-8 text-primary" aria-hidden />
          <span className="text-sm">
            {t("documents.upload.drop")}{" "}
            <span className="font-medium text-primary underline-offset-4 hover:underline">
              {t("documents.upload.browse")}
            </span>
          </span>
          <span id={`${id}-hint`} className="text-caption text-muted-foreground">
            {t("documents.upload.hint")}
          </span>
        </button>
      )}
      {shownError && (
        <p id={`${id}-error`} role="alert" className="text-sm text-destructive">
          {shownError}
        </p>
      )}
    </div>
  );
}
