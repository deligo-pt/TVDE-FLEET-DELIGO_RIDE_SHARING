import type { ISODate, ListParams, Localized } from "./common";

/** What the fleet is told about (doc §7.15). */
export type NotificationType =
  | "SOS"
  | "DOCUMENT_EXPIRING"
  | "DOCUMENT_REJECTED"
  | "DOCUMENT_APPROVED"
  | "DRIVER_APPROVED"
  | "VEHICLE_APPROVED"
  | "VEHICLE_REJECTED"
  | "SETTLEMENT_PAID"
  | "SETTLEMENT_FAILED"
  | "AGREEMENT_NEW_VERSION"
  | "SUPPORT_REPLY";

export type Notification = {
  id: string;
  fleetId: string;
  type: NotificationType;
  title: Localized;
  body: Localized;
  /** Panel path to open, e.g. "/drivers/DRV-20411". */
  link?: string;
  read: boolean;
  createdAt: ISODate;
};

export type NotificationListParams = ListParams & { type?: NotificationType[]; unread?: boolean };
