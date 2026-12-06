import type { CredentialStatus } from "@/types/common";

/**
 * Expiry rules shared by screens and the fake backend (mock/derive.ts
 * re-exports them): warn this many days before a licence, certificate or
 * policy expires (doc §7.3).
 */
export const EXPIRY_WARNING_DAYS = 30;
const DAY_MS = 86_400_000;

export function credentialStatus(expiresAt: string | undefined, nowMs: number): CredentialStatus {
  if (!expiresAt) return "MISSING";
  const left = Date.parse(expiresAt) - nowMs;
  if (left < 0) return "EXPIRED";
  if (left < EXPIRY_WARNING_DAYS * DAY_MS) return "EXPIRING_SOON";
  return "VALID";
}

/** Whole days until `expiresAt` (negative once it has passed), counted in calendar days. */
export function daysUntil(expiresAt: string, nowMs: number) {
  return Math.floor((Date.parse(expiresAt) - nowMs) / DAY_MS);
}
