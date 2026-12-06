import { notFound } from "next/navigation";
import { localeOf } from "@/components/public/seo";
import { authMetadata } from "@/features/auth/metadata";
import { OnboardingStepPage } from "@/features/onboarding/step-page";
import { stepFromSlug, stepHref } from "@/features/onboarding/steps";
import { requireSession } from "@/lib/server-session";

export const generateMetadata = authMetadata("auth.onboarding");

/** Steps 2–8 (doc §5.1). The service decides which ones the fleet may open now. */
export default async function OnboardingStep({ params }: PageProps<"/[locale]/onboarding/[step]">) {
  const { locale, step: slug } = await params;
  const step = stepFromSlug(slug);
  if (!step || step === "STATUS") notFound();
  await requireSession(localeOf(locale), stepHref(step));
  return <OnboardingStepPage step={step} />;
}
