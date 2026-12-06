import { localeOf } from "@/components/public/seo";
import { CreateAccount, ResumeOnboarding } from "@/features/onboarding/create-account";
import { authMetadata } from "@/features/auth/metadata";
import { redirect } from "@/i18n/navigation";
import { SIGNUP_PATH, canOpen, homeFor } from "@/lib/account-gate";
import { readServerSession } from "@/lib/server-session";

export const generateMetadata = authMetadata("auth.onboarding");

/**
 * Step 1 for guests (create the account); a signed-in fleet resumes at its
 * first unfinished step (doc §5: "leave and come back").
 */
export default async function OnboardingPage({ params }: PageProps<"/[locale]/onboarding">) {
  const locale = localeOf((await params).locale);
  const session = await readServerSession();
  if (session && !canOpen(session.accountStatus, SIGNUP_PATH))
    redirect({ href: homeFor(session.accountStatus), locale });
  return session ? <ResumeOnboarding /> : <CreateAccount />;
}
