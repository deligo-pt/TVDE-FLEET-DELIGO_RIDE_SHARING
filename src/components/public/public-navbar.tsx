import { getTranslations } from "next-intl/server";
import { LanguageSwitcher } from "@/components/shell/language-switcher";
import { Logo } from "@/components/shell/logo";
import { ThemeToggle } from "@/components/shell/theme-toggle";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { AccountLink } from "./account-link";
import { SIGNUP_HREF } from "./links";
import { PublicMobileMenu } from "./public-mobile-menu";
import { PublicNavLinks } from "./public-nav-links";

/**
 * Public website navbar (doc §7.0). *Log in* becomes *Dashboard* when a
 * session exists (AccountLink).
 */
export async function PublicNavbar() {
  const t = await getTranslations("public.nav");
  return (
    <header className="sticky top-0 z-40 border-b bg-background/85 backdrop-blur supports-[backdrop-filter]:bg-background/70">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 sm:px-6 lg:px-8">
        <Link href="/" aria-label={t("homeLink")} className="shrink-0 rounded-md">
          <Logo />
        </Link>
        <nav aria-label={t("mainMenu")} className="hidden flex-1 justify-center lg:flex">
          <PublicNavLinks />
        </nav>
        <div className="ml-auto flex items-center gap-1 lg:ml-0">
          <LanguageSwitcher />
          <ThemeToggle />
          <AccountLink variant="ghost" className="hidden lg:inline-flex" />
          <Button asChild className="hidden sm:inline-flex">
            <Link href={SIGNUP_HREF}>{t("becomePartner")}</Link>
          </Button>
          <PublicMobileMenu />
        </div>
      </div>
    </header>
  );
}
