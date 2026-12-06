"use client";

import { useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";

/**
 * Accept / reject cookies (doc §7.0, matches the Cookies policy page). The
 * choice is kept in localStorage; nothing is tracked in the prototype either way.
 */
const KEY = "deligo-fleet:cookie-consent";
const listeners = new Set<() => void>();

function read() {
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return "unavailable"; // storage blocked: don't nag on every page
  }
}
function save(choice: "accepted" | "rejected") {
  try {
    window.localStorage.setItem(KEY, choice);
  } catch {
    // Private mode: the banner simply hides for this page view.
  }
  hidden = true;
  listeners.forEach((l) => l());
}
let hidden = false;
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function CookieBanner() {
  const t = useTranslations("public.cookies");
  // Server render and first paint: no banner (no layout shift on hydration mismatch).
  const visible = useSyncExternalStore(subscribe, () => !hidden && read() === null, () => false);
  if (!visible) return null;
  return (
    <section
      aria-label={t("label")}
      className="fixed inset-x-4 bottom-4 z-50 mx-auto flex max-w-3xl flex-col gap-3 rounded-xl border bg-card p-4 text-card-foreground shadow-lg sm:flex-row sm:items-center"
    >
      <p className="flex-1 text-sm">
        {t("text")}{" "}
        <Link href="/cookies-policy" className="font-medium text-primary underline-offset-4 hover:underline">
          {t("more")}
        </Link>
      </p>
      <div className="flex shrink-0 gap-2">
        <Button variant="outline" size="sm" onClick={() => save("rejected")}>
          {t("reject")}
        </Button>
        <Button size="sm" onClick={() => save("accepted")}>
          {t("accept")}
        </Button>
      </div>
    </section>
  );
}
