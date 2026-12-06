import type { City, GeoPoint } from "@/types/common";
import type { Zone } from "@/types/zone";
import { zoneId } from "../ids";
import { CITY_CENTRE } from "../places";

/** A rectangle around a point (closed ring). Same helper as the admin's catalog. */
function box(c: GeoPoint, dLat: number, dLng: number): GeoPoint[] {
  return [
    { lat: c.lat - dLat, lng: c.lng - dLng },
    { lat: c.lat - dLat, lng: c.lng + dLng },
    { lat: c.lat + dLat, lng: c.lng + dLng },
    { lat: c.lat + dLat, lng: c.lng - dLng },
    { lat: c.lat - dLat, lng: c.lng - dLng },
  ];
}

/**
 * DeliGo's zones — the admin's list with the same IDs (ZON-10…), so the fleet
 * sees what the admin configured. View-only (doc D3). No randomness.
 */
export function generateZones(): Zone[] {
  const zones: (Omit<Zone, "id"> & { city: City })[] = [
    {
      name: { pt: "Aeroporto de Lisboa", en: "Lisbon Airport" },
      city: "LISBOA",
      type: "SURCHARGE",
      polygon: box({ lat: 38.7742, lng: -9.1342 }, 0.006, 0.008),
    },
    {
      name: { pt: "Aeroporto do Porto", en: "Porto Airport" },
      city: "PORTO",
      type: "SURCHARGE",
      polygon: box({ lat: 41.2481, lng: -8.6814 }, 0.006, 0.008),
    },
    {
      name: { pt: "Aeroporto de Faro", en: "Faro Airport" },
      city: "FARO",
      type: "SURCHARGE",
      polygon: box({ lat: 37.0144, lng: -7.9659 }, 0.005, 0.007),
    },
    {
      name: { pt: "Baixa Pombalina (ZAAC)", en: "Baixa Pombalina (restricted access)" },
      city: "LISBOA",
      type: "RESTRICTED",
      polygon: box({ lat: 38.711, lng: -9.1375 }, 0.003, 0.003),
    },
    {
      name: { pt: "Lisboa — centro", en: "Lisbon — centre" },
      city: "LISBOA",
      type: "STANDARD",
      polygon: box(CITY_CENTRE.LISBOA, 0.05, 0.07),
    },
    {
      name: { pt: "Porto — centro", en: "Porto — centre" },
      city: "PORTO",
      type: "STANDARD",
      polygon: box(CITY_CENTRE.PORTO, 0.04, 0.06),
    },
    {
      name: { pt: "Faro — centro", en: "Faro — centre" },
      city: "FARO",
      type: "STANDARD",
      polygon: box(CITY_CENTRE.FARO, 0.03, 0.04),
    },
  ];
  return zones.map((z, i) => ({ id: zoneId(i), ...z }));
}
