import { Car, FileCheck2, HandCoins, MapPinned, Receipt, Route, Siren, Users } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { SIGNUP_HREF } from "@/components/public/links";
import { localeOf, publicMetadata } from "@/components/public/seo";
import { Container, CtaBand, FeatureGrid, PageHero } from "@/components/public/sections";

export async function generateMetadata({ params }: PageProps<"/[locale]/learn-more">) {
  const { locale } = await params;
  return publicMetadata(locale, "public.learnMore", "/learn-more");
}

const FEATURES = [
  ["f1", Users],
  ["f2", Car],
  ["f3", Route],
  ["f4", MapPinned],
  ["f5", Receipt],
  ["f6", HandCoins],
  ["f7", FileCheck2],
  ["f8", Siren],
] as const;

export default async function LearnMorePage({ params }: PageProps<"/[locale]/learn-more">) {
  const { locale } = await params;
  setRequestLocale(localeOf(locale));
  const t = await getTranslations("public.learnMore");
  const nav = await getTranslations("public.nav");
  return (
    <>
      <PageHero eyebrow={t("eyebrow")} title={t("title")} intro={t("intro")} />
      <Container className="py-16">
        <FeatureGrid
          items={FEATURES.map(([k, icon]) => ({
            icon,
            title: t(`${k}.title`),
            text: t(`${k}.text`),
          }))}
        />
      </Container>
      <CtaBand
        title={t("ctaTitle")}
        text={t("ctaText")}
        primary={{ label: nav("becomePartner"), href: SIGNUP_HREF }}
        secondary={{ label: nav("contact"), href: "/contact-us" }}
      />
    </>
  );
}
