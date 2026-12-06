"use client";

import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type MaskKind = "iban" | "nif" | "phone" | "email" | "text";

/** `•••• 1234` — the last few characters only (IBAN keeps "PT50" so the country shows). */
export function maskValue(value: string, kind: MaskKind) {
  const v = value.replace(/\s/g, "");
  if (kind === "email") {
    const [user = "", domain = ""] = value.split("@");
    return `${user.slice(0, 1)}•••@${domain}`;
  }
  if (kind === "iban") return `${v.slice(0, 4)} •••• ${v.slice(-4)}`;
  return `•••• ${v.slice(-(kind === "phone" ? 3 : 4))}`;
}

/** Group an IBAN in fours when shown in full. */
const pretty = (value: string, kind: MaskKind) =>
  kind === "iban"
    ? value
        .replace(/\s/g, "")
        .replace(/(.{4})/g, "$1 ")
        .trim()
    : value;

/**
 * Sensitive identifiers (NIF, IBAN, phone) masked by default (doc §11).
 * `revealable` adds a show/hide button — detail pages only, never in lists.
 */
export function MaskedValue({
  value,
  kind,
  label,
  revealable = false,
  className,
}: {
  value: string;
  kind: MaskKind;
  /** What it is ("IBAN"), for the button's accessible name. */
  label: string;
  revealable?: boolean;
  className?: string;
}) {
  const t = useTranslations("masked");
  const [shown, setShown] = useState(false);
  return (
    <span className={cn("inline-flex items-center gap-1", className)}>
      <span className="font-mono text-[0.95em] tabular-nums" data-masked={!shown}>
        {shown ? pretty(value, kind) : maskValue(value, kind)}
      </span>
      {revealable && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-7"
          aria-pressed={shown}
          aria-label={shown ? t("hideLabel", { label }) : t("revealLabel", { label })}
          onClick={() => setShown((s) => !s)}
        >
          {shown ? <EyeOff /> : <Eye />}
        </Button>
      )}
    </span>
  );
}
