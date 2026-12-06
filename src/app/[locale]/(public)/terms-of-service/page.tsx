import { setRequestLocale } from "next-intl/server";
import { LegalPage } from "@/components/public/legal-page";
import { localeOf, publicMetadata } from "@/components/public/seo";

export async function generateMetadata({ params }: PageProps<"/[locale]/terms-of-service">) {
  const { locale } = await params;
  return publicMetadata(locale, "public.legal.terms", "/terms-of-service");
}

export default async function TermsPage({ params }: PageProps<"/[locale]/terms-of-service">) {
  const { locale } = await params;
  setRequestLocale(localeOf(locale));
  return <LegalPage page="terms" />;
}
