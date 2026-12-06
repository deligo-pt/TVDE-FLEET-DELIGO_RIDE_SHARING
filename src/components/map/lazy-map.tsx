"use client";

import { Component, useSyncExternalStore, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { MapPinOff } from "lucide-react";
import { useTranslations } from "next-intl";
import { Skeleton } from "@/components/ui/skeleton";
import type { PinMapProps } from "./pin-map";

/**
 * Maps load on demand (§G, as the admin): maplibre is heavy and no page needs
 * it for first paint. Use these wrappers, never import a map file directly.
 * Without WebGL (or if the map fails) a fallback card shows instead — the
 * form around it still works.
 */
const Loading = () => <Skeleton className="size-full min-h-64" aria-hidden />;
const PinMapInner = dynamic(() => import("./pin-map"), { ssr: false, loading: Loading });

function Fallback() {
  const t = useTranslations("map");
  return (
    <div className="grid size-full min-h-64 place-items-center bg-muted p-6 text-center">
      <span className="grid justify-items-center gap-2 text-muted-foreground">
        <MapPinOff aria-hidden className="size-8" />
        <span className="text-dense font-medium text-foreground">{t("unavailableTitle")}</span>
        <span className="text-caption max-w-xs">{t("unavailableBody")}</span>
      </span>
    </div>
  );
}

class MapBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? <Fallback /> : this.props.children;
  }
}

let webgl2: boolean | undefined;
function hasWebGL2() {
  if (webgl2 === undefined) {
    try {
      webgl2 = Boolean(document.createElement("canvas").getContext("webgl2"));
    } catch {
      webgl2 = false;
    }
  }
  return webgl2;
}
const subscribe = () => () => {};

/** A map with one pin the user places (onboarding location). */
export function PinMap(props: PinMapProps) {
  const supported = useSyncExternalStore(subscribe, hasWebGL2, () => true);
  if (!supported) return <Fallback />;
  return (
    <MapBoundary>
      <PinMapInner {...props} />
    </MapBoundary>
  );
}
