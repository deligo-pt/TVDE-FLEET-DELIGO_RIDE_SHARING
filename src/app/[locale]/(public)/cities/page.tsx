import { MapPin, Plane } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { localeOf, publicMetadata } from "@/components/public/seo";
import { Container, PageHero } from "@/components/public/sections";

export async function generateMetadata({ params }: PageProps<"/[locale]/cities">) {
  const { locale } = await params;
  return publicMetadata(locale, "public.cities", "/cities");
}

/** Sample list (doc §7.0): the three cities the sample data uses are live. */
const CITIES = [
  { key: "lisboa", live: true },
  { key: "porto", live: true },
  { key: "faro", live: true },
  { key: "braga", live: false },
  { key: "coimbra", live: false },
  { key: "setubal", live: false },
] as const;

export default async function CitiesPage({ params }: PageProps<"/[locale]/cities">) {
  const { locale } = await params;
  setRequestLocale(localeOf(locale));
  const t = await getTranslations("public.cities");
  return (
    <>
      <PageHero eyebrow={t("eyebrow")} title={t("title")} intro={t("intro")} />
      <Container className="py-16">
        <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {CITIES.map(({ key, live }) => (
            <li
              key={key}
              className={`rounded-2xl border bg-card p-6 shadow-sm ${live ? "" : "opacity-75"}`}
            >
              <div className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-2 text-lg font-semibold">
                  <MapPin className="size-5 text-primary" aria-hidden />
                  {t(`${key}.name`)}
                </span>
                <Badge variant={live ? "default" : "secondary"}>
                  {live ? t("active") : t("soon")}
                </Badge>
              </div>
              <p className="mt-3 flex items-start gap-2 text-sm text-muted-foreground">
                {live && <Plane className="mt-0.5 size-4 shrink-0" aria-hidden />}
                {t(`${key}.text`)}
              </p>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-xs text-muted-foreground">{t("sample")}</p>
        <div className="mt-12 flex flex-col items-center rounded-2xl border border-dashed p-8 text-center">
          <h2 className="text-xl font-semibold">{t("missingTitle")}</h2>
          <p className="mt-2 max-w-md text-muted-foreground">{t("missingText")}</p>
          <Button asChild className="mt-6">
            <Link href="/contact-us">{t("missingCta")}</Link>
          </Button>
        </div>
      </Container>
    </>
  );
}
