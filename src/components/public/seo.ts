import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { routing, type AppLocale } from "@/i18n/routing";

/** Public pages are indexable, unlike the panel (root layout sets noindex). */
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

/** The `[locale]` param, typed (the layout already 404s on unknown locales). */
export const localeOf = (locale: string): AppLocale => (hasLocale(routing.locales, locale) ? locale : routing.defaultLocale);

/** Every public page's message namespace has `meta.title` and `meta.description`. */
type PublicNamespace =
  | "public.home"
  | "public.about"
  | "public.learnMore"
  | "public.cities"
  | "public.contact"
  | "public.security"
  | "public.legal.privacy"
  | "public.legal.terms"
  | "public.legal.cookiesPolicy";

/**
 * Title, description, Open Graph and hreflang for one public page.
 * `namespace` holds `meta.title` / `meta.description`; `path` is unprefixed ("/about-us").
 */
export async function publicMetadata(locale: string, namespace: PublicNamespace, path: string): Promise<Metadata> {
  // All namespaces share the `meta` shape; one member is enough for the key types.
  const t = await getTranslations({ locale: localeOf(locale), namespace: namespace as "public.home" });
  const suffix = path === "/" ? "" : path;
  const title = t("meta.title");
  const description = t("meta.description");
  return {
    metadataBase: new URL(SITE_URL),
    title,
    description,
    robots: { index: true, follow: true },
    alternates: {
      canonical: `/${locale}${suffix}`,
      languages: Object.fromEntries([
        ...routing.locales.map((l) => [l === "pt" ? "pt-PT" : "en", `/${l}${suffix}`]),
        ["x-default", `/${routing.defaultLocale}${suffix}`],
      ]),
    },
    openGraph: {
      type: "website",
      siteName: "DeliGo Fleet",
      title,
      description,
      url: `/${locale}${suffix}`,
      locale: locale === "pt" ? "pt_PT" : "en_GB",
    },
  };
}
