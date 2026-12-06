import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { findNavItem, NAV_ITEMS, splitHref, type NavKey } from "@/config/nav";
import { routing } from "@/i18n/routing";

type MetadataProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/**
 * `export const generateMetadata = moduleMetadata("drivers")` — the tab title
 * is the page's translated menu label. A preset filter in the URL picks its own
 * entry, so `/drivers?status=pending` is titled "Pending verification".
 */
export function moduleMetadata(key: NavKey) {
  return async ({ params, searchParams }: MetadataProps): Promise<Metadata> => {
    const { locale } = await params;
    const t = await getTranslations({
      locale: hasLocale(routing.locales, locale) ? locale : routing.defaultLocale,
      namespace: "nav.items",
    });
    const base = NAV_ITEMS.find((item) => item.key === key);
    if (!base) return { title: t(key) };

    const search = new URLSearchParams();
    for (const [name, value] of Object.entries(await searchParams)) {
      if (typeof value === "string") search.set(name, value);
    }
    const found = findNavItem(splitHref(base.href).path, search);
    return { title: t(found?.item.key ?? key) };
  };
}
