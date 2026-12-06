import type { LucideIcon } from "lucide-react";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

/** Building blocks shared by the public pages (server components, no client JS). */

export function Container({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={cn("mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8", className)}>{children}</div>;
}

/** Title band at the top of every inner page. */
export function PageHero({ eyebrow, title, intro }: { eyebrow: string; title: string; intro: string }) {
  return (
    <section className="relative overflow-hidden border-b bg-gradient-to-b from-brand-50 to-background dark:from-brand-950/40">
      <Container className="py-16 text-center md:py-20">
        <p className="text-sm font-semibold tracking-wider text-primary uppercase">{eyebrow}</p>
        <h1 className="mx-auto mt-3 max-w-3xl text-3xl font-extrabold tracking-tight text-balance sm:text-4xl md:text-5xl">{title}</h1>
        <p className="mx-auto mt-5 max-w-2xl text-lg text-pretty text-muted-foreground">{intro}</p>
      </Container>
    </section>
  );
}

export function SectionHeading({ title, text, id }: { title: string; text?: string; id?: string }) {
  return (
    <div className="mx-auto max-w-2xl text-center">
      <h2 id={id} className="text-3xl font-extrabold tracking-tight sm:text-4xl">
        {title}
      </h2>
      {text && <p className="mt-4 text-pretty text-muted-foreground">{text}</p>}
    </div>
  );
}

export type Feature = { icon: LucideIcon; title: string; text: string };

/** Icon cards in a grid (benefits, panel features, values, security). */
export function FeatureGrid({ items, columns = 4, numbered = false }: { items: Feature[]; columns?: 2 | 3 | 4; numbered?: boolean }) {
  return (
    <ul
      className={cn(
        "grid gap-6",
        columns === 2 && "sm:grid-cols-2",
        columns === 3 && "sm:grid-cols-2 lg:grid-cols-3",
        columns === 4 && "sm:grid-cols-2 lg:grid-cols-4",
      )}
    >
      {items.map(({ icon: Icon, title, text }, i) => (
        <li key={title} className="group relative flex flex-col rounded-2xl border bg-card p-6 shadow-sm transition-shadow hover:shadow-md">
          <div className="mb-4 flex items-center gap-3">
            <span className="flex size-12 items-center justify-center rounded-xl bg-brand-50 text-primary dark:bg-brand-950/60">
              <Icon className="size-6" aria-hidden />
            </span>
            {numbered && <span className="text-sm font-semibold text-muted-foreground tabular-nums">{String(i + 1).padStart(2, "0")}</span>}
          </div>
          <h3 className="text-lg font-semibold">{title}</h3>
          <p className="mt-2 text-sm text-muted-foreground">{text}</p>
        </li>
      ))}
    </ul>
  );
}

/** Pink call-to-action band (home, learn more). */
export function CtaBand({
  title,
  text,
  primary,
  secondary,
}: {
  title: string;
  text: string;
  primary: { label: string; href: string };
  secondary?: { label: string; href: string };
}) {
  return (
    <section className="py-16 md:py-20">
      <Container>
        <div className="relative overflow-hidden rounded-3xl bg-primary px-6 py-12 text-center text-primary-foreground shadow-lg sm:px-12">
          <div aria-hidden className="absolute -top-16 -left-16 size-56 rounded-full bg-white/10 blur-2xl" />
          <div aria-hidden className="absolute -right-10 -bottom-20 size-72 rounded-full bg-white/10 blur-2xl" />
          <h2 className="relative text-2xl font-extrabold tracking-tight text-balance sm:text-3xl">{title}</h2>
          <p className="relative mx-auto mt-3 max-w-xl opacity-90">{text}</p>
          <div className="relative mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            <Button asChild size="lg" variant="secondary">
              <Link href={primary.href}>
                {primary.label}
                <ArrowRight aria-hidden />
              </Link>
            </Button>
            {secondary && (
              <Button asChild size="lg" variant="outline" className="border-white/40 bg-transparent text-primary-foreground hover:bg-white/10 hover:text-primary-foreground">
                <Link href={secondary.href}>{secondary.label}</Link>
              </Button>
            )}
          </div>
        </div>
      </Container>
    </section>
  );
}

/** FAQ as native <details>: accessible, works without JavaScript. */
export function Faq({ items }: { items: { q: string; a: string }[] }) {
  return (
    <div className="mx-auto max-w-3xl divide-y rounded-2xl border bg-card">
      {items.map((item) => (
        <details key={item.q} className="group px-5 py-1 [&_summary::-webkit-details-marker]:hidden">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 font-medium outline-none focus-visible:text-primary">
            {item.q}
            <span aria-hidden className="text-xl leading-none text-primary transition-transform group-open:rotate-45">
              +
            </span>
          </summary>
          <p className="pb-5 text-sm text-muted-foreground">{item.a}</p>
        </details>
      ))}
    </div>
  );
}

/** Legal / text pages: numbered sections and a placeholder notice. */
export function TextSections({ notice, updated, sections }: { notice?: string; updated?: string; sections: { title: string; text: string }[] }) {
  return (
    <Container className="max-w-3xl py-14">
      {notice && <p className="mb-8 rounded-lg border border-warning/40 bg-warning-soft px-4 py-3 text-sm">{notice}</p>}
      {updated && <p className="mb-6 text-sm text-muted-foreground">{updated}</p>}
      <div className="space-y-8">
        {sections.map((s, i) => (
          <section key={s.title}>
            <h2 className="text-xl font-semibold">
              {i + 1}. {s.title}
            </h2>
            <p className="mt-2 text-muted-foreground">{s.text}</p>
          </section>
        ))}
      </div>
    </Container>
  );
}
