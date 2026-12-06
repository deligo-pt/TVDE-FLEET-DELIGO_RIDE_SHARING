import type { GeoPoint } from "@/types/common";

/**
 * Portuguese districts and autonomous regions with their capital — the
 * onboarding location step's district list, "find on map" and the check
 * that the pin agrees with the address (doc §5.1 step 5). Pure data, usable
 * by services and screens.
 */
export const DISTRICTS = [
  { name: "Aveiro", lat: 40.6405, lng: -8.6538 },
  { name: "Beja", lat: 38.0151, lng: -7.8632 },
  { name: "Braga", lat: 41.5454, lng: -8.4265 },
  { name: "Bragança", lat: 41.8061, lng: -6.7567 },
  { name: "Castelo Branco", lat: 39.8222, lng: -7.4909 },
  { name: "Coimbra", lat: 40.2033, lng: -8.4103 },
  { name: "Évora", lat: 38.5714, lng: -7.9135 },
  { name: "Faro", lat: 37.0194, lng: -7.9322 },
  { name: "Guarda", lat: 40.5373, lng: -7.2676 },
  { name: "Leiria", lat: 39.7436, lng: -8.8071 },
  { name: "Lisboa", lat: 38.7223, lng: -9.1393 },
  { name: "Portalegre", lat: 39.2967, lng: -7.4285 },
  { name: "Porto", lat: 41.1579, lng: -8.6291 },
  { name: "Santarém", lat: 39.2362, lng: -8.6859 },
  { name: "Setúbal", lat: 38.5244, lng: -8.8882 },
  { name: "Viana do Castelo", lat: 41.6932, lng: -8.8329 },
  { name: "Vila Real", lat: 41.3006, lng: -7.7441 },
  { name: "Viseu", lat: 40.661, lng: -7.9097 },
  { name: "Região Autónoma dos Açores", lat: 37.7412, lng: -25.6756 },
  { name: "Região Autónoma da Madeira", lat: 32.6669, lng: -16.9241 },
] as const;

export type DistrictName = (typeof DISTRICTS)[number]["name"];

export const districtByName = (name: string) => DISTRICTS.find((d) => d.name === name);

/** Kilometres between two points (haversine). */
export function distanceKm(a: GeoPoint, b: GeoPoint): number {
  const rad = (x: number) => (x * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

export function nearestDistrict(point: GeoPoint) {
  return DISTRICTS.reduce((best, d) => (distanceKm(point, d) < distanceKm(point, best) ? d : best));
}

/** A pin further than this from the district capital doesn't agree with the address. */
export const PIN_MAX_DISTANCE_KM = 90;

/** Mainland Portugal plus the islands — a pin outside is refused. */
export function isInPortugal({ lat, lng }: GeoPoint) {
  const mainland = lat >= 36.9 && lat <= 42.2 && lng >= -9.6 && lng <= -6.1;
  const azores = lat >= 36.8 && lat <= 39.8 && lng >= -31.4 && lng <= -24.9;
  const madeira = lat >= 32.3 && lat <= 33.2 && lng >= -17.4 && lng <= -16.2;
  return mainland || azores || madeira;
}
