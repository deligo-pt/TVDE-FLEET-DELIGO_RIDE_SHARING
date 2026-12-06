import type { ComplianceDocument } from "@/types/document";
import type { FleetRecord } from "./records";

/**
 * The one part of the sample data that survives a page reload: fleets created
 * or changed by onboarding (P6) and their company documents. Everything else
 * is regenerated on load, but a sign-up that vanished on reload would break
 * the flow (the session cookie would point at a fleet that no longer exists).
 *
 * `db.ts` applies this overlay when it builds the fleets and documents
 * tables; onboarding services call `persistFleet` after each change. Kept in
 * localStorage (memory in scripts or with blocked storage).
 */
const KEY = "deligo-fleet:onboarding";

export type Overlay = {
  fleets: Record<string, FleetRecord>;
  /** Company (FLEET-owned) documents of the overlaid fleets — replace the generated ones. */
  documents: Record<string, ComplianceDocument[]>;
};

let memory: Overlay | null = null;
const empty = (): Overlay => ({ fleets: {}, documents: {} });

export function readOverlay(): Overlay {
  if (typeof window !== "undefined") {
    try {
      const raw = window.localStorage.getItem(KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<Overlay>;
        return { fleets: parsed.fleets ?? {}, documents: parsed.documents ?? {} };
      }
      return memory ?? empty();
    } catch {
      return memory ?? empty();
    }
  }
  return memory ?? empty();
}

function writeOverlay(overlay: Overlay) {
  memory = overlay;
  try {
    if (typeof window !== "undefined") window.localStorage.setItem(KEY, JSON.stringify(overlay));
  } catch {
    // Blocked storage: kept for this page only.
  }
}

/** Save a fleet and its current company documents (call after every onboarding change). */
export function saveFleet(fleet: FleetRecord, documents: ComplianceDocument[]) {
  const overlay = readOverlay();
  overlay.fleets[fleet.id] = fleet;
  overlay.documents[fleet.id] = documents;
  writeOverlay(overlay);
}

/** Demo reset: forget every sign-up and onboarding change. */
export function clearOverlay() {
  writeOverlay(empty());
}

/** Highest number used by a persisted ID with this prefix ("FLT-", "DOC-"), so new IDs never collide. */
export function maxPersistedId(prefix: "FLT-" | "DOC-"): number {
  const overlay = readOverlay();
  const ids =
    prefix === "FLT-"
      ? Object.keys(overlay.fleets)
      : Object.values(overlay.documents).flatMap((docs) => docs.map((d) => d.id));
  return ids.reduce((max, id) => {
    const n = id.startsWith(prefix) ? Number(id.slice(prefix.length)) : NaN;
    return Number.isFinite(n) ? Math.max(max, n) : max;
  }, 0);
}
