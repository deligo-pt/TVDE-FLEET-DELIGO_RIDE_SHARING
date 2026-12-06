import { Compass, Globe2, HeartHandshake, ShieldCheck, Target } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { localeOf, publicMetadata } from "@/components/public/seo";
import { Container, FeatureGrid, PageHero, SectionHeading } from "@/components/public/sections";

export async function generateMetadata({ params }: PageProps<"/[locale]/about-us">) {
  const { locale } = await params;
  return publicMetadata(locale, "public.about", "/about-us");
}

export default async function AboutPage({ params }: PageProps<"/[locale]/about-us">) {
  const { locale } = await params;
  setRequestLocale(localeOf(locale));
  const t = await getTranslations("public.about");
  return (
    <>
      <PageHero eyebrow={t("eyebrow")} title={t("title")} intro={t("intro")} />
      <Container className="py-16">
        <FeatureGrid
          columns={2}
          items={[
            { icon: Target, title: t("mission.title"), text: t("mission.text") },
            { icon: Compass, title: t("vision.title"), text: t("vision.text") },
          ]}
        />
      </Container>
      <section aria-labelledby="values" className="border-t bg-muted/30 py-16">
        <Container>
          <SectionHeading id="values" title={t("values.title")} />
          <div className="mt-10">
            <FeatureGrid
              columns={3}
              items={[
                { icon: HeartHandshake, title: t("values.v1.title"), text: t("values.v1.text") },
                { icon: Globe2, title: t("values.v2.title"), text: t("values.v2.text") },
                { icon: ShieldCheck, title: t("values.v3.title"), text: t("values.v3.text") },
              ]}
            />
          </div>
        </Container>
      </section>
    </>
  );
}
