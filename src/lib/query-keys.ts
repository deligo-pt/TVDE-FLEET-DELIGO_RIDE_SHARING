import type { DocumentOwnerType } from "@/types/document";

/**
 * React Query keys as factories (§D). Every key of a module starts with
 * `qk.<module>.all`, so a mutation invalidates the whole module with
 * `invalidate: [qk.documents.all]`. Modules add their keys in their phase.
 */
function moduleKeys<M extends string>(module: M) {
  const all = [module] as const;
  return {
    all,
    lists: () => [...all, "list"] as const,
    list: <P extends object>(params: P) => [...all, "list", params] as const,
    detail: (id: string) => [...all, "detail", id] as const,
  };
}

export const qk = {
  documents: {
    ...moduleKeys("documents"),
    counts: () => ["documents", "counts"] as const,
    requirements: (ownerType: DocumentOwnerType, ownerId: string) =>
      ["documents", "requirements", ownerType, ownerId] as const,
  },
  activity: moduleKeys("activity"),
  drivers: moduleKeys("drivers"),
  dashboard: {
    all: ["dashboard"] as const,
    stats: <P extends object>(range: P) => ["dashboard", "stats", range] as const,
    trends: <P extends object>(range: P) => ["dashboard", "trends", range] as const,
    topDrivers: <P extends object>(range: P) => ["dashboard", "topDrivers", range] as const,
    attention: () => ["dashboard", "attention"] as const,
  },
  onboarding: {
    all: ["onboarding"] as const,
    view: () => ["onboarding", "view"] as const,
  },
  auth: {
    all: ["auth"] as const,
    demoAccounts: () => ["auth", "demoAccounts"] as const,
    resetToken: (token: string) => ["auth", "resetToken", token] as const,
    accountState: () => ["auth", "accountState"] as const,
    devices: () => ["auth", "devices"] as const,
  },
};
