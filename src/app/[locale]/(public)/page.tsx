import {
  Bell,
  ClipboardCheck,
  FileCheck2,
  LayoutDashboard,
  MapPinned,
  TrendingUp,
  UserPlus,
  Wallet,
} from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Hero } from "@/components/public/hero";
import { SIGNUP_HREF } from "@/components/public/links";
import { localeOf, publicMetadata } from "@/components/public/seo";
import { Container, CtaBand, Faq, FeatureGrid, SectionHeading } from "@/components/public/sections";

export async function generateMetadata({ params }: PageProps<"/[locale]">) {
  const { locale } = await params;
  return publicMetadata(locale, "public.home", "/");
}

const FAQ_KEYS = ["q1", "q2", "q3", "q4", "q5", "q6"] as const;

/** Public home (doc §7.0): hero, how it works, why join us, FAQ, CTA. */
export default async function HomePage({ params }: PageProps<"/[locale]">) {
  const { locale } = await params;
  setRequestLocale(localeOf(locale));
  const t = await getTranslations("public.home");

  return (
    <>
      <Hero />
      <section aria-labelledby="how" className="border-y bg-muted/30 py-16 md:py-24">
        <Container>
          <SectionHeading id="how" title={t("steps.title")} text={t("steps.text")} />
          <div className="mt-12">
            <FeatureGrid
              numbered
              items={[
                { icon: UserPlus, title: t("steps.s1.title"), text: t("steps.s1.text") },
                { icon: ClipboardCheck, title: t("steps.s2.title"), text: t("steps.s2.text") },
                { icon: FileCheck2, title: t("steps.s3.title"), text: t("steps.s3.text") },
                { icon: Wallet, title: t("steps.s4.title"), text: t("steps.s4.text") },
              ]}
            />
          </div>
        </Container>
      </section>
      <section aria-labelledby="why" className="py-16 md:py-24">
        <Container>
          <SectionHeading id="why" title={t("benefits.title")} text={t("benefits.text")} />
          <div className="mt-12">
            <FeatureGrid
              items={[
                { icon: TrendingUp, title: t("benefits.b1.title"), text: t("benefits.b1.text") },
                {
                  icon: LayoutDashboard,
                  title: t("benefits.b2.title"),
                  text: t("benefits.b2.text"),
                },
                { icon: Bell, title: t("benefits.b3.title"), text: t("benefits.b3.text") },
                { icon: MapPinned, title: t("benefits.b4.title"), text: t("benefits.b4.text") },
              ]}
            />
          </div>
        </Container>
      </section>
      <section aria-labelledby="faq" className="border-t bg-muted/30 py-16 md:py-24">
        <Container>
          <SectionHeading id="faq" title={t("faq.title")} text={t("faq.text")} />
          <div className="mt-10">
            <Faq items={FAQ_KEYS.map((k) => ({ q: t(`faq.${k}.q`), a: t(`faq.${k}.a`) }))} />
          </div>
        </Container>
      </section>
      <CtaBand
        title={t("cta.title")}
        text={t("cta.text")}
        primary={{ label: t("cta.primary"), href: SIGNUP_HREF }}
        secondary={{ label: t("cta.secondary"), href: "/contact-us" }}
      />
    </>
  );
}
