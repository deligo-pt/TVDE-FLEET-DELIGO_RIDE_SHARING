import type { OnboardingStep } from "@/types/fleet";
import { ONBOARDING_STEPS } from "@/types/fleet";
import { isApiAuth } from "@/lib/api/config";
import { API_FLOW_STEPS } from "@/lib/api/onboarding-view";

/**
 * The steps shown, in order. Real sign-in (6 Dec 2026) follows the API, which
 * has no "Personal details" step; the demo keeps all nine.
 */
export const FLOW_STEPS: readonly OnboardingStep[] = isApiAuth()
  ? API_FLOW_STEPS
  : ONBOARDING_STEPS;

/** URL of each step (doc §5.1). Step 1 is `/onboarding` itself (sign-up). */
export const STEP_SLUG: Record<OnboardingStep, string> = {
  ACCOUNT: "",
  VERIFY_EMAIL: "verify-email",
  PERSONAL: "personal",
  BUSINESS: "business",
  LOCATION: "location",
  DOCUMENTS: "documents",
  BANK: "bank",
  AGREEMENT: "agreement",
  STATUS: "status",
};

export const stepHref = (step: OnboardingStep) =>
  STEP_SLUG[step] ? `/onboarding/${STEP_SLUG[step]}` : "/onboarding";

export function stepFromSlug(slug: string): OnboardingStep | null {
  return FLOW_STEPS.find((s) => STEP_SLUG[s] === slug && slug !== "") ?? null;
}

export const stepNumber = (step: OnboardingStep) => FLOW_STEPS.indexOf(step) + 1;

/** The step after this one (forms go there after saving). */
export function nextStep(step: OnboardingStep): OnboardingStep {
  return FLOW_STEPS[FLOW_STEPS.indexOf(step) + 1] ?? "STATUS";
}

/** The step before (the Back button). */
export function previousStep(step: OnboardingStep): OnboardingStep | null {
  const i = FLOW_STEPS.indexOf(step);
  return i > 1 ? (FLOW_STEPS[i - 1] ?? null) : null;
}
