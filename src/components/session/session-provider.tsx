"use client";

import { createContext, use, useCallback, useEffect, useMemo } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { useRouter } from "@/i18n/navigation";
import { clearSessionCookie, type Session } from "@/lib/session";
import { signOut as signOutService } from "@/services/auth";
import { setSessionStatus } from "@/stores/session-status";
import { isApiAuth } from "@/lib/api/config";

type SessionValue = {
  session: Session;
  /** Log out: log it, drop the cookie, go to the login page. */
  signOut: () => void;
};

const SessionContext = createContext<SessionValue | null>(null);

/**
 * The signed-in fleet manager for every client component under `(fleet)`,
 * `(onboarding)` and `/blocked`. The layout reads the session cookie on the
 * server and passes it in, so the first render already shows the right name
 * (no flash, no mismatch). One login = one fleet: no role switcher (doc D5).
 */
export function SessionProvider({
  session,
  children,
}: {
  session: Session;
  children: React.ReactNode;
}) {
  const t = useTranslations("auth");
  const router = useRouter();
  const queryClient = useQueryClient();

  useEffect(() => setSessionStatus("active"), [session.signedInAt]);

  const signOut = useCallback(() => {
    setSessionStatus("signingOut");
    const leave = () => {
      clearSessionCookie();
      queryClient.clear();
      toast.success(t("signedOut"));
      router.replace("/login");
    };
    // Real sign-in: wait for our sign-out action before leaving — the session
    // cookie must still be there while it runs (the proxy lets the call
    // through and may refresh first), and a navigation racing it could replay
    // a rotated refresh token. The action answers at once (the API logout runs
    // after its response). A failed call never keeps anyone signed in.
    if (isApiAuth()) {
      void signOutService("user")
        .catch(() => undefined)
        .finally(leave);
      return;
    }
    // Demo: sent before the cookie goes (it knows who signs out).
    void signOutService("user").catch(() => undefined);
    leave();
  }, [router, t, queryClient]);

  const value = useMemo(() => ({ session, signOut }), [session, signOut]);
  return <SessionContext value={value}>{children}</SessionContext>;
}

export function useSession(): SessionValue {
  const value = use(SessionContext);
  if (!value) throw new Error("useSession() must be used inside a signed-in layout");
  return value;
}
