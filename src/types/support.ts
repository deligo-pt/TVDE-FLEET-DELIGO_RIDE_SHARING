import type { ISODate, ListParams } from "./common";

export type SupportThreadStatus = "OPEN" | "WAITING" | "RESOLVED";

export type SupportAttachment = { name: string; url: string; kind: "image" | "pdf" };

export type SupportMessage = {
  id: string;
  from: "FLEET" | "SUPPORT";
  /** Support agent's first name ("Marta, DeliGo") — no admin IDs. */
  authorName: string;
  text: string;
  attachments: SupportAttachment[];
  at: ISODate;
};

/** Chat with DeliGo support (doc §7.16). WAITING = waiting for the fleet's answer. */
export type SupportThread = {
  id: string;
  fleetId: string;
  subject: string;
  status: SupportThreadStatus;
  linked: { rideId?: string; settlementId?: string; driverId?: string };
  messages: SupportMessage[];
  createdAt: ISODate;
  updatedAt: ISODate;
};

export type SupportThreadListParams = ListParams & { status?: SupportThreadStatus[] };
