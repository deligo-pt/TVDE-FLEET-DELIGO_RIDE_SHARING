"use client";

import { useState } from "react";
import { Menu } from "lucide-react";
import { useTranslations } from "next-intl";
import { Logo } from "@/components/shell/logo";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Link } from "@/i18n/navigation";
import { AccountLink } from "./account-link";
import { SIGNUP_HREF } from "./links";
import { PublicNavLinks } from "./public-nav-links";

/** Below 1024 px the navbar links move into a drawer. */
export function PublicMobileMenu() {
  const t = useTranslations("public.nav");
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" className="lg:hidden" aria-label={t("menu")}>
          <Menu />
        </Button>
      </SheetTrigger>
      <SheetContent side="right" className="w-[300px] gap-0 p-0">
        <SheetHeader className="h-16 justify-center border-b px-4">
          <SheetTitle asChild>
            <div>
              <Logo />
            </div>
          </SheetTitle>
          <SheetDescription className="sr-only">{t("mainMenu")}</SheetDescription>
        </SheetHeader>
        <nav aria-label={t("mainMenu")} className="p-3">
          <PublicNavLinks vertical onNavigate={close} />
        </nav>
        <div className="mt-auto grid gap-2 border-t p-4">
          <AccountLink variant="outline" onClick={close} />
          <Button asChild>
            <Link href={SIGNUP_HREF} onClick={close}>
              {t("becomePartner")}
            </Link>
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
