import { getTranslations } from "next-intl/server";
import { localeOf } from "@/components/public/seo";
import { SessionProvider } from "@/components/session/session-provider";
import { SessionWatcher } from "@/components/session/session-watcher";
import { LanguageSwitcher } from "@/components/shell/language-switcher";
import { Logo } from "@/components/shell/logo";
import { ThemeToggle } from "@/components/shell/theme-toggle";
import { SignOutButton } from "@/features/auth/account-state-view";
import { Link, redirect } from "@/i18n/navigation";
import { homeFor } from "@/lib/account-gate";
import { readServerSession } from "@/lib/server-session";

/**
 * Onboarding (doc §5): open to guests (sign-up starts at `/onboarding`) and to
 * fleets that are not approved yet (§E). APPROVED and BLOCKED fleets are sent
 * to their home. Each page brings its own stepper (features/onboarding).
 */
export default async function OnboardingLayout({ children, params }: LayoutProps<"/[locale]">) {
  const locale = localeOf((await params).locale);
  const session = await readServerSession();
  if (session && (session.accountStatus === "APPROVED" || session.accountStatus === "BLOCKED"))
    redirect({ href: homeFor(session.accountStatus), locale });
  const t = await getTranslations("auth.onboarding");

  const frame = (
    <div className="flex min-h-svh flex-col">
      <header className="flex h-16 items-center justify-between gap-2 border-b px-4 sm:px-8">
        <Link href="/" className="rounded-md">
          <Logo />
        </Link>
        <div className="flex items-center gap-1">
          <LanguageSwitcher />
          <ThemeToggle />
          {/* No "Sample data" badge: onboarding is real since 6 Dec 2026. */}
          {session && <SignOutButton variant="ghost" />}
        </div>
      </header>
      {session && (
        <p className="text-caption px-4 pt-4 text-center sm:px-8">
          {session.company
            ? t("signedInAs", { name: session.name, company: session.company })
            : t("signedInAsName", { name: session.name })}
        </p>
      )}
      <main id="main" className="flex flex-1 justify-center px-4 py-6 sm:px-8 sm:py-10">
        <div className="w-full max-w-5xl">{children}</div>
      </main>
    </div>
  );

  return session ? (
    <SessionProvider session={session}>
      <SessionWatcher />
      {frame}
    </SessionProvider>
  ) : (
    frame
  );
}
