import { Eye, FileLock2, History, KeyRound, LockKeyhole, ShieldAlert } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { localeOf, publicMetadata } from "@/components/public/seo";
import { Container, FeatureGrid, PageHero } from "@/components/public/sections";

export async function generateMetadata({ params }: PageProps<"/[locale]/security">) {
  const { locale } = await params;
  return publicMetadata(locale, "public.security", "/security");
}

const ITEMS = [
  ["s1", KeyRound],
  ["s2", FileLock2],
  ["s3", Eye],
  ["s4", LockKeyhole],
  ["s5", History],
  ["s6", ShieldAlert],
] as const;

export default async function SecurityPage({ params }: PageProps<"/[locale]/security">) {
  const { locale } = await params;
  setRequestLocale(localeOf(locale));
  const t = await getTranslations("public.security");
  return (
    <>
      <PageHero eyebrow={t("eyebrow")} title={t("title")} intro={t("intro")} />
      <Container className="py-16">
        <FeatureGrid
          columns={3}
          items={ITEMS.map(([k, icon]) => ({ icon, title: t(`${k}.title`), text: t(`${k}.text`) }))}
        />
      </Container>
    </>
  );
}
