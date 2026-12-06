import { setRequestLocale } from "next-intl/server";
import { LegalPage } from "@/components/public/legal-page";
import { localeOf, publicMetadata } from "@/components/public/seo";

export async function generateMetadata({ params }: PageProps<"/[locale]/privacy-policy">) {
  const { locale } = await params;
  return publicMetadata(locale, "public.legal.privacy", "/privacy-policy");
}

export default async function PrivacyPage({ params }: PageProps<"/[locale]/privacy-policy">) {
  const { locale } = await params;
  setRequestLocale(localeOf(locale));
  return <LegalPage page="privacy" />;
}
