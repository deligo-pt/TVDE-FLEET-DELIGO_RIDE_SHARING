import { Clock, Mail, MapPin, Phone } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ContactForm } from "@/components/public/contact-form";
import { CONTACT } from "@/components/public/links";
import { localeOf, publicMetadata } from "@/components/public/seo";
import { Container, PageHero } from "@/components/public/sections";

export async function generateMetadata({ params }: PageProps<"/[locale]/contact-us">) {
  const { locale } = await params;
  return publicMetadata(locale, "public.contact", "/contact-us");
}

export default async function ContactPage({ params }: PageProps<"/[locale]/contact-us">) {
  const { locale } = await params;
  setRequestLocale(localeOf(locale));
  const t = await getTranslations("public.contact");
  return (
    <>
      <PageHero eyebrow={t("eyebrow")} title={t("title")} intro={t("intro")} />
      <Container className="grid gap-8 py-16 lg:grid-cols-[1fr_340px]">
        <ContactForm />
        <aside className="h-fit rounded-2xl border bg-muted/30 p-6">
          <h2 className="text-lg font-semibold">{t("details.title")}</h2>
          <dl className="mt-5 space-y-5 text-sm">
            <div className="flex gap-3">
              <Mail className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
              <div>
                <dt className="font-medium">{t("details.email")}</dt>
                <dd>
                  <a
                    href={`mailto:${CONTACT.email}`}
                    className="text-muted-foreground hover:text-primary"
                  >
                    {CONTACT.email}
                  </a>
                </dd>
              </div>
            </div>
            <div className="flex gap-3">
              <Phone className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
              <div>
                <dt className="font-medium">{t("details.phone")}</dt>
                {CONTACT.phones.map((p) => (
                  <dd key={p.tel}>
                    <a href={`tel:${p.tel}`} className="text-muted-foreground hover:text-primary">
                      {p.label}
                    </a>
                  </dd>
                ))}
              </div>
            </div>
            <div className="flex gap-3">
              <Clock className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
              <div>
                <dt className="font-medium">{t("details.hours")}</dt>
                <dd className="text-muted-foreground">{t("details.hoursText")}</dd>
              </div>
            </div>
            <div className="flex gap-3">
              <MapPin className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
              <div>
                <dt className="font-medium">{t("details.address")}</dt>
                <dd className="text-muted-foreground">{t("details.addressText")}</dd>
              </div>
            </div>
          </dl>
        </aside>
      </Container>
    </>
  );
}
