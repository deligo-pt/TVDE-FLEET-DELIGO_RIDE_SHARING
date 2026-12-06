import type { City, GeoPoint, Localized } from "./common";

/** The admin's zone types. Zones belong to DeliGo: the fleet only views them (doc D3). */
export type ZoneType = "STANDARD" | "SURCHARGE" | "RESTRICTED";

export type Zone = {
  id: string;
  name: Localized;
  city: City;
  type: ZoneType;
  /** Closed ring of points (first = last). */
  polygon: GeoPoint[];
};
