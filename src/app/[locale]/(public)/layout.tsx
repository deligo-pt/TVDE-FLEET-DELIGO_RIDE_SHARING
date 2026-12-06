import { getTranslations, setRequestLocale } from "next-intl/server";
import { CookieBanner } from "@/components/public/cookie-banner";
import { PublicFooter } from "@/components/public/public-footer";
import { PublicNavbar } from "@/components/public/public-navbar";
import { localeOf } from "@/components/public/seo";

/**
 * Public website (doc §7.0, plan P5W): its own navbar and footer, no sidebar.
 * Open to everyone; P5's gate keeps `(fleet)` and `(onboarding)` private.
 */
export default async function PublicLayout({ children, params }: LayoutProps<"/[locale]">) {
  const { locale } = await params;
  // Static rendering: the locale must be set before any translation is read.
  setRequestLocale(localeOf(locale));
  const t = await getTranslations("shell");
  return (
    <div className="flex min-h-svh flex-col bg-background">
      <a
        href="#main"
        className="sr-only z-50 rounded-md bg-primary px-4 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        {t("skipToContent")}
      </a>
      <PublicNavbar />
      <main id="main" tabIndex={-1} className="flex-1 outline-none">
        {children}
      </main>
      <PublicFooter />
      <CookieBanner />
    </div>
  );
}
