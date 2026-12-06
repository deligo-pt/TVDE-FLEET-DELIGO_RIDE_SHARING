import type { ISODate } from "./common";
import type { FleetAccountStatus, OnboardingStep } from "./fleet";
import type { Session } from "@/lib/session";

export type SignInInput = {
  email: string;
  password: string;
  /** Real sign-in: keep the session for 30 days instead of 1 (the demo ignores it). */
  rememberMe?: boolean;
};

/** A browser the fleet manager is signed in on (doc §7.1 device limit). */
export type Device = {
  id: string;
  /** "Chrome · macOS" */
  label: string;
  /** Approximate place from the IP, e.g. "Lisboa". */
  location: string;
  signedInAt: ISODate;
  lastActiveAt: ISODate;
  /** This browser. */
  current: boolean;
};

/** Too many devices: the manager picks one to sign out (the oldest is suggested). */
export type DeviceLimitChallenge = { id: string; limit: number; devices: Device[] };

export type SignInResult =
  | { status: "SIGNED_IN"; session: Session }
  | { status: "DEVICE_LIMIT"; challenge: DeviceLimitChallenge };

/** Demo only: the accounts on the login page, one per account state. */
export type DemoAccount = {
  fleetId: string;
  name: string;
  email: string;
  company: string;
  accountStatus: FleetAccountStatus;
  /** What the account shows off: the main demo fleet, the device-limit case, or an account state. */
  role: "main" | "deviceLimit" | "state";
};

export type PasswordResetRequest = {
  /** Demo only — the real API answers 202 with no body and e-mails the link. */
  demoResetToken?: string;
};

export type ResetTokenInfo = { sentTo: string; expiresAt: ISODate };

/** What the blocked and registration-status pages show (any account state may read it). */
export type AccountState = {
  fleetId: string;
  company: string;
  accountStatus: FleetAccountStatus;
  block?: { reason: string; at: ISODate };
  rejection?: { reason: string; steps: OnboardingStep[]; at: ISODate };
  submittedAt?: ISODate;
};
