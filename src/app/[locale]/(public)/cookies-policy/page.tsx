import { setRequestLocale } from "next-intl/server";
import { LegalPage } from "@/components/public/legal-page";
import { localeOf, publicMetadata } from "@/components/public/seo";

export async function generateMetadata({ params }: PageProps<"/[locale]/cookies-policy">) {
  const { locale } = await params;
  return publicMetadata(locale, "public.legal.cookiesPolicy", "/cookies-policy");
}

export default async function CookiesPage({ params }: PageProps<"/[locale]/cookies-policy">) {
  const { locale } = await params;
  setRequestLocale(localeOf(locale));
  return <LegalPage page="cookiesPolicy" />;
}
