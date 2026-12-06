import { getFormatter, getTranslations } from "next-intl/server";
import { PageHero, TextSections } from "./sections";

/** Placeholder legal text until DeliGo legal provides it (doc §7.0). */
const UPDATED = new Date("2026-11-23T00:00:00Z");

export async function LegalPage({ page }: { page: "privacy" | "terms" | "cookiesPolicy" }) {
  const t = await getTranslations("public.legal");
  const nav = await getTranslations("public.footer");
  const format = await getFormatter();
  return (
    <>
      <PageHero eyebrow={nav("legal")} title={t(`${page}.title`)} intro={t("placeholder")} />
      <TextSections
        updated={t("updated", { date: format.dateTime(UPDATED, { dateStyle: "long" }) })}
        sections={(["s1", "s2", "s3"] as const).map((s) => ({ title: t(`${page}.${s}.title`), text: t(`${page}.${s}.text`) }))}
      />
    </>
  );
}
