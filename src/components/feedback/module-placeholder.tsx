"use client";

import { Construction } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { findNavItem } from "@/config/nav";
import { usePathname } from "@/i18n/navigation";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";

/**
 * Stand-in for a page until its phase builds it. The menu entry (label, icon,
 * phase) comes from config/nav.ts and the URL, so a status page such as
 * `/drivers?status=pending` shows "Pending verification", not "All drivers".
 */
export function ModulePlaceholder() {
  const t = useTranslations();
  const found = findNavItem(usePathname(), useSearchParams());
  if (!found) return null;
  const { item, group } = found;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <p className="text-caption">{t(`nav.groups.${group.key}`)}</p>
        <h1 className="text-page-title">{t(`nav.items.${item.key}`)}</h1>
      </div>
      <Card className="border-dashed">
        <CardContent className="flex flex-col items-center gap-3 py-16 text-center">
          <span className="grid size-12 place-items-center rounded-full bg-accent text-accent-foreground">
            <item.icon aria-hidden className="size-6" />
          </span>
          <Badge variant="brand">
            <Construction aria-hidden />
            {t("placeholder.badge", { phase: item.phase })}
          </Badge>
          <p className="text-dense max-w-md text-muted-foreground">
            {t("placeholder.body", { phase: item.phase })}
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
