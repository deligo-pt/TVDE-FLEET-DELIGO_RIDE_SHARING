import type { FleetAccountStatus } from "@/types/fleet";

/**
 * The fleet's account state from the API (api_plan.md §D), and which sample
 * fleet a real account is shown (D5: identity is real, data stays sample).
 *
 * 6 Dec 2026: the API's fleet is the TVDE Operator. Its state comes from
 * `GET /operator/onboarding/status`. A Fleet Manager acts for an Operator,
 * signs in only with an ACTIVE membership, and has no onboarding (that route
 * answers it 403), so a signed-in Fleet Manager is always approved.
 */
export type ApiOnboardingStatus = {
  operator: {
    tradingName: string | null;
    legalCompanyName: string | null;
    /** `DRAFT` seen live (6 Dec 2026); the other names are assumed. */
    status: string | null;
    rejectionReason: string | null;
    suspensionReason: string | null;
    submittedAt: string | null;
    reviewedAt: string | null;
    updatedAt: string;
  };
  completedSteps: {
    business: boolean;
    location: boolean;
    bank: boolean;
    documents: boolean;
    submitted: boolean;
  };
};

export const OPERATOR_STATUS_PATH = "/operator/onboarding/status";

/** Roles the `operator` portal admits. */
export const FLEET_MANAGER_ROLE = "FLEET_MANAGER";

/**
 * Anything unknown is treated as "submitted": read-only, the safest place.
 */
export function fleetStateFromApi(status: ApiOnboardingStatus): FleetAccountStatus {
  const value = (status.operator.status ?? "").toUpperCase();
  if (["APPROVED", "VERIFIED", "ACTIVE"].includes(value)) return "APPROVED";
  if (value === "REJECTED") return "REJECTED";
  if (["SUSPENDED", "BLOCKED", "DEACTIVATED"].includes(value)) return "BLOCKED";
  if (!status.completedSteps.submitted && ["DRAFT", "PENDING_VERIFICATION", ""].includes(value))
    return "PENDING";
  return "SUBMITTED";
}

/** The company name to show: trading name first, then the legal one. */
export const companyOf = (status: ApiOnboardingStatus) =>
  status.operator.tradingName || status.operator.legalCompanyName || "";

/** The sample fleet each state's screens use (mock/ids.ts: one demo fleet per state). */
export const SAMPLE_FLEET_FOR: Record<FleetAccountStatus, string> = {
  APPROVED: "FLT-301",
  PENDING: "FLT-303",
  SUBMITTED: "FLT-304",
  REJECTED: "FLT-305",
  BLOCKED: "FLT-306",
};
