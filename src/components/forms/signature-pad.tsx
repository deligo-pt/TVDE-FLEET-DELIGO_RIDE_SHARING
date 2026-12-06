"use client";

import { useEffect, useRef, useState } from "react";
import { Eraser } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Draw a signature with mouse, pen or finger (onboarding step 8). Calls
 * `onChange` with a PNG data URL after each stroke, or null when cleared.
 * Keyboard and screen-reader users sign by uploading an image instead (the
 * form offers both).
 */
export function SignaturePad({
  onChange,
  invalid,
  label,
  className,
}: {
  onChange: (dataUrl: string | null) => void;
  invalid?: boolean;
  label: string;
  className?: string;
}) {
  const t = useTranslations("signature");
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const last = useRef<{ x: number; y: number } | null>(null);
  const [empty, setEmpty] = useState(true);

  // Match the canvas to its CSS size × device pixels, so strokes stay sharp.
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const ratio = window.devicePixelRatio || 1;
    const { width, height } = el.getBoundingClientRect();
    el.width = Math.round(width * ratio);
    el.height = Math.round(height * ratio);
    const ctx = el.getContext("2d");
    if (!ctx) return;
    ctx.scale(ratio, ratio);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = "#1c1917";
  }, []);

  const point = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const clear = () => {
    const el = canvas.current;
    el?.getContext("2d")?.clearRect(0, 0, el.width, el.height);
    setEmpty(true);
    onChange(null);
  };

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <div
        className={cn(
          "relative h-40 overflow-hidden rounded-xl border-2 border-dashed bg-white",
          invalid && "border-destructive",
        )}
      >
        <canvas
          ref={canvas}
          role="img"
          aria-label={label}
          className="size-full touch-none cursor-crosshair"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            drawing.current = true;
            last.current = point(e);
          }}
          onPointerMove={(e) => {
            if (!drawing.current || !last.current) return;
            const ctx = e.currentTarget.getContext("2d");
            const p = point(e);
            ctx?.beginPath();
            ctx?.moveTo(last.current.x, last.current.y);
            ctx?.lineTo(p.x, p.y);
            ctx?.stroke();
            last.current = p;
            if (empty) setEmpty(false);
          }}
          onPointerUp={(e) => {
            if (!drawing.current) return;
            drawing.current = false;
            last.current = null;
            if (!empty) onChange(e.currentTarget.toDataURL("image/png"));
          }}
        />
        {empty && (
          <span className="text-caption pointer-events-none absolute inset-x-0 bottom-3 text-center text-stone-500">
            {t("hint")}
          </span>
        )}
        <span className="pointer-events-none absolute inset-x-6 bottom-10 border-b border-stone-300" />
      </div>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="self-end"
        onClick={clear}
        disabled={empty}
      >
        <Eraser aria-hidden />
        {t("clear")}
      </Button>
    </div>
  );
}
