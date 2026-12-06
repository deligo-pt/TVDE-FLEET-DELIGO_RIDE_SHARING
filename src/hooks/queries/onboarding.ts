"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { qk } from "@/lib/query-keys";
import { readSessionCookie, writeSessionCookie } from "@/lib/session";
import { getOnboarding, type OnboardingView } from "@/services/onboarding";

export function useOnboarding() {
  return useQuery({ queryKey: qk.onboarding.view(), queryFn: getOnboarding });
}

/**
 * Keep the session cookie in step with the account: the name after step 3,
 * the company after step 4, and the state after submit / DeliGo's decision —
 * the proxy and layouts route by the cookie (§E). Returns whether the state
 * changed (the caller then moves to the new state's page).
 */
export function syncSession(view: OnboardingView): boolean {
  const session = readSessionCookie();
  if (!session || session.fleetId !== view.fleetId) return false;
  const name = `${view.personal.firstName} ${view.personal.lastName}`.trim() || session.name;
  const company = view.business.commercialName || view.business.legalName || session.company;
  const changed = session.accountStatus !== view.accountStatus;
  if (changed || name !== session.name || company !== session.company)
    writeSessionCookie({ ...session, name, company, accountStatus: view.accountStatus });
  return changed;
}

/**
 * An onboarding mutation: the service answers the whole view, which replaces
 * the cache (no refetch) and updates the cookie.
 */
export function useOnboardingMutation<TVars>(options: {
  mutationFn: (vars: TVars) => Promise<OnboardingView>;
  onSuccess?: (view: OnboardingView, stateChanged: boolean) => void;
  onError?: (error: unknown) => void;
}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: options.mutationFn,
    onSuccess: (view) => {
      queryClient.setQueryData(qk.onboarding.view(), view);
      void queryClient.invalidateQueries({ queryKey: qk.documents.all });
      options.onSuccess?.(view, syncSession(view));
    },
    onError: options.onError,
  });
}
