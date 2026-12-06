import { cookies } from "next/headers";
import { getTranslations } from "next-intl/server";
import { localeOf } from "@/components/public/seo";
import { SessionProvider } from "@/components/session/session-provider";
import { SessionWatcher } from "@/components/session/session-watcher";
import { AppSidebar } from "@/components/shell/app-sidebar";
import { Topbar } from "@/components/shell/topbar";
import { requireSession } from "@/lib/server-session";
import { SIDEBAR_COOKIE } from "@/lib/sidebar-cookie";

/**
 * The panel shell: sidebar + top bar around every fleet page. Only an
 * APPROVED fleet gets here (fleet_plan.md §E); other states go to their own
 * page (onboarding, status, blocked).
 */
export default async function FleetLayout({ children, params }: LayoutProps<"/[locale]">) {
  const session = await requireSession(localeOf((await params).locale), "/dashboard");
  // Read on the server so the sidebar renders at the remembered width — no flash.
  const store = await cookies();
  const t = await getTranslations("shell");
  const collapsed = store.get(SIDEBAR_COOKIE)?.value === "collapsed";

  return (
    <SessionProvider session={session}>
      <SessionWatcher />
      <div className="flex min-h-svh">
        <a
          href="#main"
          className="sr-only z-50 rounded-md bg-primary px-4 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
        >
          {t("skipToContent")}
        </a>
        <AppSidebar initialCollapsed={collapsed} />
        <div className="flex min-w-0 flex-1 flex-col">
          <Topbar />
          <main
            id="main"
            tabIndex={-1}
            className="mx-auto w-full max-w-[1600px] flex-1 px-4 py-6 outline-none sm:px-6 lg:px-8 lg:py-8"
          >
            {children}
          </main>
        </div>
      </div>
    </SessionProvider>
  );
}
