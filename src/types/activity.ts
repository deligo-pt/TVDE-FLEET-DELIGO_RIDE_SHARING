import type { DateRange, ISODate, ListParams } from "./common";

/** What the fleet did in the panel (doc §7.17 activity log). Every mutation writes one (§D.4). */
export type ActivityAction =
  | "SIGNED_IN"
  | "SIGNED_OUT"
  | "ACCOUNT_CREATED"
  | "EMAIL_VERIFIED"
  | "ONBOARDING_UPDATED"
  | "ONBOARDING_SUBMITTED"
  | "DRIVER_CREATED"
  | "DRIVER_UPDATED"
  | "DRIVER_DEACTIVATED"
  | "DRIVER_REACTIVATED"
  | "VEHICLE_CREATED"
  | "VEHICLE_UPDATED"
  | "VEHICLE_ASSIGNED"
  | "VEHICLE_UNASSIGNED"
  | "DOCUMENT_UPLOADED"
  | "DOCUMENT_REPLACED"
  | "PAYOUT_CREATED"
  | "PAYOUT_UPDATED"
  | "DISCREPANCY_FLAGGED"
  | "SOS_ACKNOWLEDGED"
  | "SOS_NOTE_ADDED"
  | "SOS_VIEWED"
  | "PROFILE_CHANGE_REQUESTED"
  | "BANK_UPDATED"
  | "PASSWORD_CHANGED"
  | "AGREEMENT_SIGNED";

export type ActivityTargetType =
  "DRIVER" | "VEHICLE" | "DOCUMENT" | "PAYOUT" | "SETTLEMENT" | "SOS" | "ACCOUNT";

export type ActivityEntry = {
  id: string;
  fleetId: string;
  action: ActivityAction;
  targetType: ActivityTargetType;
  targetId: string;
  /** Changed fields only. */
  before?: Record<string, string | number | boolean | null>;
  after?: Record<string, string | number | boolean | null>;
  reason?: string;
  at: ISODate;
  /** "Chrome · macOS · Lisboa" — where it was done from. */
  device: string;
};

export type ActivityListParams = ListParams &
  DateRange & { action?: ActivityAction[]; targetType?: ActivityTargetType[]; targetId?: string };
