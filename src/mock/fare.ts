import type { Cents } from "@/types/common";
import type { FareBreakdown } from "@/types/ride";
import type { RideCategory } from "@/types/vehicle";

/**
 * The fare formula — DeliGo's (the fleet only reads fares). A simpler copy of
 * the admin's: one tariff per category, airport surcharge, surge, 6% VAT.
 *
 *   lines = base + km·perKm + min·perMinute + waiting + booking + zone
 *   surge = (base + distance + time) × (multiplier − 1)
 *   net   = max(lines + surge, minimum)
 *   total = net + VAT
 */
type Tariff = {
  base: Cents;
  perKm: Cents;
  perMinute: Cents;
  waitingPerMinute: Cents;
  booking: Cents;
  minimum: Cents;
};

const TARIFF: Record<RideCategory, Tariff> = {
  ECONOMY: { base: 150, perKm: 60, perMinute: 12, waitingPerMinute: 15, booking: 50, minimum: 400 },
  COMFORT: { base: 250, perKm: 80, perMinute: 15, waitingPerMinute: 20, booking: 50, minimum: 600 },
  PREMIUM: {
    base: 400,
    perKm: 120,
    perMinute: 25,
    waitingPerMinute: 30,
    booking: 80,
    minimum: 1000,
  },
};

export const AIRPORT_SURCHARGE: Cents = 250;
export const VAT_RATE = 0.06;

export type FareInput = {
  category: RideCategory;
  distanceKm: number;
  durationMin: number;
  waitingMin: number;
  surge: number;
  airport: boolean;
};

/** Breakdown plus `net` — the fare before VAT, what commission is charged on. */
export function computeFare(input: FareInput): FareBreakdown & { net: Cents } {
  const t = TARIFF[input.category];
  const distance = Math.round(input.distanceKm * t.perKm);
  const time = Math.round(input.durationMin * t.perMinute);
  const waiting = Math.round(input.waitingMin * t.waitingPerMinute);
  const zone = input.airport ? AIRPORT_SURCHARGE : 0;
  const surge = Math.round((t.base + distance + time) * (input.surge - 1));
  const lines = t.base + distance + time + waiting + t.booking + zone + surge;
  const net = Math.max(lines, t.minimum);
  // The minimum tops up the base line, so the lines always add up to `net`.
  const base = t.base + (net - lines);
  const vat = Math.round(net * VAT_RATE);
  return {
    base,
    distance,
    time,
    waiting,
    booking: t.booking,
    zone,
    surge,
    discount: 0,
    vatRate: VAT_RATE,
    vat,
    total: net + vat,
    net,
  };
}
