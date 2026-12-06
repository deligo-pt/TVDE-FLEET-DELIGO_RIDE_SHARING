import type { DateRange, GeoPoint, ISODate, ListParams } from "./common";

/** Issue tags the driver picks in the app (food portal SOS, doc §7.13). */
export type SosTag = "ACCIDENT" | "MEDICAL" | "FIRE" | "CRIME" | "NATURAL_DISASTER" | "OTHER";

/** The fleet acknowledges; resolving is DeliGo's (admin §15). */
export type SosStatus = "OPEN" | "ACKNOWLEDGED" | "RESOLVED";

export type SosNote = { id: string; text: string; at: ISODate };

export type SosAlert = {
  id: string;
  fleetId: string;
  driverId: string;
  rideId?: string;
  tags: SosTag[];
  /** What the driver wrote — kept in their language. */
  note?: string;
  location: GeoPoint & { address: string };
  device: {
    battery: number;
    model: string;
    os: string;
    appVersion: string;
    network: "4G" | "5G" | "WIFI" | "3G";
  };
  status: SosStatus;
  acknowledgedAt?: ISODate;
  resolvedAt?: ISODate;
  /** DeliGo's outcome when resolved. */
  outcome?: string;
  fleetNotes: SosNote[];
  createdAt: ISODate;
};

export type SosListParams = ListParams &
  DateRange & { status?: SosStatus[]; tag?: SosTag[]; driverId?: string };
