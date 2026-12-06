import { ArrowRight, BadgeCheck, CalendarCheck, Car, Euro, Users } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { LOGIN_HREF, SIGNUP_HREF } from "./links";
import { Container } from "./sections";

/** Home hero: title, two buttons, trust points and an illustrative fleet card (no food photos). */
export async function Hero() {
  const t = await getTranslations("public.home.hero");
  const stats = [
    { icon: Users, label: t("cardOnline"), value: "18 / 40" },
    { icon: Car, label: t("cardRides"), value: "126" },
    { icon: Euro, label: t("cardEarnings"), value: "€ 7 940" },
  ];
  return (
    <section className="relative overflow-hidden">
      <div aria-hidden className="absolute inset-0 -z-10">
        <div className="absolute -top-24 -left-24 size-80 rounded-full bg-brand-300/30 blur-3xl dark:bg-brand-700/20" />
        <div className="absolute -right-24 bottom-0 size-96 rounded-full bg-brand-200/40 blur-3xl dark:bg-brand-800/20" />
      </div>
      <Container className="grid items-center gap-12 py-16 md:py-24 lg:grid-cols-2">
        <div>
          <p className="inline-flex rounded-full bg-brand-50 px-3 py-1 text-sm font-semibold text-primary dark:bg-brand-950/60">{t("badge")}</p>
          <h1 className="mt-5 text-4xl font-extrabold tracking-tight text-balance sm:text-5xl lg:text-6xl">
            {t("titleStart")} <span className="text-primary">{t("titleHighlight")}</span> {t("titleEnd")}
          </h1>
          <p className="mt-6 max-w-xl text-lg text-pretty text-muted-foreground">{t("text")}</p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Button asChild size="lg">
              <Link href={SIGNUP_HREF}>
                {t("primary")}
                <ArrowRight aria-hidden />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href={LOGIN_HREF}>{t("secondary")}</Link>
            </Button>
          </div>
          <dl className="mt-10 grid gap-6 sm:grid-cols-2">
            {[
              { icon: CalendarCheck, title: t("trust1Title"), text: t("trust1Text") },
              { icon: BadgeCheck, title: t("trust2Title"), text: t("trust2Text") },
            ].map(({ icon: Icon, title, text }) => (
              <div key={title} className="flex items-start gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-50 text-primary dark:bg-brand-950/60">
                  <Icon className="size-5" aria-hidden />
                </span>
                <div>
                  <dt className="font-semibold">{title}</dt>
                  <dd className="text-sm text-muted-foreground">{text}</dd>
                </div>
              </div>
            ))}
          </dl>
        </div>

        {/* Illustrative panel card: a stylised route map + three numbers. */}
        <div className="relative mx-auto w-full max-w-lg">
          <div className="rounded-3xl border bg-card p-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <p className="font-semibold">{t("cardTitle")}</p>
              <span className="flex items-center gap-1.5 text-xs font-medium text-success">
                <span className="size-2 animate-pulse rounded-full bg-success" aria-hidden />
                {t("cardLive")}
              </span>
            </div>
            <svg viewBox="0 0 400 200" role="img" aria-label={t("cardTitle")} className="mt-4 h-auto w-full rounded-2xl bg-brand-50 dark:bg-brand-950/40">
              <g className="stroke-border" strokeWidth="10" strokeLinecap="round" fill="none">
                <path d="M0 150 H400" />
                <path d="M90 0 V200" />
                <path d="M280 0 V200" />
                <path d="M0 60 C120 70 200 20 400 40" />
              </g>
              <path d="M40 150 H90 V60 C150 62 220 30 280 36 V120" className="stroke-primary" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" fill="none" strokeDasharray="10 8" />
              <circle cx="40" cy="150" r="9" className="fill-primary" />
              <circle cx="280" cy="120" r="9" className="fill-background stroke-primary" strokeWidth="4" />
              {[
                [150, 150],
                [330, 50],
                [90, 30],
                [220, 150],
              ].map(([x, y]) => (
                <circle key={`${x}-${y}`} cx={x} cy={y} r="6" className="fill-success" />
              ))}
              <g transform="translate(190 22)">
                <rect width="44" height="22" rx="6" className="fill-primary" />
                <circle cx="11" cy="22" r="5" className="fill-foreground" />
                <circle cx="33" cy="22" r="5" className="fill-foreground" />
              </g>
            </svg>
            <dl className="mt-4 grid grid-cols-3 gap-3">
              {stats.map(({ icon: Icon, label, value }) => (
                <div key={label} className="flex flex-col rounded-xl bg-muted/60 p-3">
                  <Icon className="size-4 text-primary" aria-hidden />
                  <dt className="order-last text-xs text-muted-foreground">{label}</dt>
                  <dd className="mt-2 text-lg font-bold tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 text-center text-xs text-muted-foreground">{t("cardNote")}</p>
          </div>
        </div>
      </Container>
    </section>
  );
}
