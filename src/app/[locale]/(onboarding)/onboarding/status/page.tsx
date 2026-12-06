import { localeOf } from "@/components/public/seo";
import { authMetadata } from "@/features/auth/metadata";
import { StatusView } from "@/features/onboarding/status-view";
import { STATUS_PATH } from "@/lib/account-gate";
import { requireSession } from "@/lib/server-session";

export const generateMetadata = authMetadata("auth.onboarding");

/** Step 9 — registration status (doc §5.2). SUBMITTED and REJECTED fleets land here (§E). */
export default async function RegistrationStatusPage({
  params,
}: PageProps<"/[locale]/onboarding/status">) {
  await requireSession(localeOf((await params).locale), STATUS_PATH);
  return <StatusView />;
}
