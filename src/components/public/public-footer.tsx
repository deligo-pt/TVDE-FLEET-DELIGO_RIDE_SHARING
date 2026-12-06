import { ExternalLink, Mail, Phone } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Logo } from "@/components/shell/logo";
import { Link } from "@/i18n/navigation";
import { CONTACT, LEGAL_LINKS, PUBLIC_NAV } from "./links";

/** Public website footer (doc §7.0): about, links, legal, contacts, social, complaints book. */
export async function PublicFooter() {
  const t = await getTranslations("public");
  const linkClass = "text-sm text-muted-foreground transition-colors hover:text-primary";
  return (
    <footer className="border-t bg-muted/40">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-2 lg:grid-cols-4 lg:px-8">
        <div className="space-y-4">
          <Logo />
          <p className="max-w-xs text-sm text-muted-foreground">{t("footer.about")}</p>
        </div>
        <nav aria-label={t("footer.quickLinks")}>
          <h2 className="mb-3 text-sm font-semibold">{t("footer.quickLinks")}</h2>
          <ul className="space-y-2">
            {PUBLIC_NAV.map((item) => (
              <li key={item.href}>
                <Link href={item.href} className={linkClass}>
                  {t(`nav.${item.key}`)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <nav aria-label={t("footer.legal")}>
          <h2 className="mb-3 text-sm font-semibold">{t("footer.legal")}</h2>
          <ul className="space-y-2">
            {LEGAL_LINKS.map((item) => (
              <li key={item.href}>
                <Link href={item.href} className={linkClass}>
                  {t(`footer.${item.key}`)}
                </Link>
              </li>
            ))}
            <li>
              <a href={CONTACT.complaintsBook} target="_blank" rel="noopener noreferrer" className={`${linkClass} inline-flex items-center gap-1`}>
                {t("footer.complaintsBook")}
                <ExternalLink className="size-3" aria-hidden />
                <span className="sr-only">{t("footer.newTab")}</span>
              </a>
            </li>
          </ul>
        </nav>
        <div>
          <h2 className="mb-3 text-sm font-semibold">{t("footer.contact")}</h2>
          <ul className="space-y-2 text-sm">
            <li className="flex items-center gap-2">
              <Mail className="size-4 text-primary" aria-hidden />
              <span className="sr-only">{t("footer.email")}:</span>
              <a href={`mailto:${CONTACT.email}`} className={linkClass}>
                {CONTACT.email}
              </a>
            </li>
            {CONTACT.phones.map((p) => (
              <li key={p.tel} className="flex items-center gap-2">
                <Phone className="size-4 text-primary" aria-hidden />
                <span className="sr-only">{t("footer.phone")}:</span>
                <a href={`tel:${p.tel}`} className={linkClass}>
                  {p.label}
                </a>
              </li>
            ))}
          </ul>
          <h2 className="mt-6 mb-3 text-sm font-semibold">{t("footer.followUs")}</h2>
          <ul className="flex flex-wrap gap-x-4 gap-y-2">
            {CONTACT.social.map((s) => (
              <li key={s.href}>
                <a href={s.href} target="_blank" rel="noopener noreferrer" className={linkClass}>
                  {s.name}
                  <span className="sr-only"> {t("footer.newTab")}</span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="border-t">
        <div className="mx-auto flex max-w-7xl flex-col gap-1 px-4 py-5 text-xs text-muted-foreground sm:flex-row sm:justify-between sm:px-6 lg:px-8">
          <p>{t("footer.rights", { year: new Date().getFullYear() })}</p>
          <p>{t("footer.tagline")}</p>
        </div>
      </div>
    </footer>
  );
}
