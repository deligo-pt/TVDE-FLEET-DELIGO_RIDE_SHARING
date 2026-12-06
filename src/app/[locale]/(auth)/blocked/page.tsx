import { localeOf } from "@/components/public/seo";
import { SessionProvider } from "@/components/session/session-provider";
import { SessionWatcher } from "@/components/session/session-watcher";
import { BlockedView } from "@/features/auth/account-state-view";
import { authMetadata } from "@/features/auth/metadata";
import { BLOCKED_PATH } from "@/lib/account-gate";
import { requireSession } from "@/lib/server-session";

export const generateMetadata = authMetadata("auth.blocked");

/** Only a BLOCKED fleet opens this; every other page sends it here (§E). */
export default async function BlockedPage({ params }: PageProps<"/[locale]/blocked">) {
  const session = await requireSession(localeOf((await params).locale), BLOCKED_PATH);
  return (
    <SessionProvider session={session}>
      <SessionWatcher />
      <BlockedView />
    </SessionProvider>
  );
}
