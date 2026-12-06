import type {
  DriverPayout,
  DriverPayoutStatus,
  Settlement,
  SettlementAdjustment,
  SettlementStatus,
} from "@/types/finance";
import type { Ride } from "@/types/ride";
import type { DriverRecord } from "../records";
import { DAY, HOUR, iso, now } from "../clock";
import {
  FLEETS,
  SETTLED_WEEKS,
  adjustmentId,
  payoutId,
  settlementId,
  threadId,
  type FleetSpec,
} from "../ids";
import { chance, digits, float, int, pick, withSeed } from "../seed";
import { settlementWeeks } from "./rides";

export type FinanceBundle = { settlements: Settlement[]; payouts: DriverPayout[] };

/**
 * Weeks whose settlement has a flagged discrepancy, and the support thread it
 * opened (support.ts creates those threads with the same IDs and links).
 */
export const DISCREPANCIES = [
  { week: SETTLED_WEEKS - 3, thread: 0, open: true },
  { week: SETTLED_WEEKS - 6, thread: 1, open: false },
] as const;

/** The status of week `w`: last PENDING, the one before PROCESSING, one FAILED, the rest paid. */
function weekStatus(w: number): SettlementStatus {
  if (w === SETTLED_WEEKS - 1) return "PENDING";
  if (w === SETTLED_WEEKS - 2) return "PROCESSING";
  if (w === SETTLED_WEEKS - 8) return "FAILED";
  return "COMPLETED";
}

const ADJUSTMENT_REASONS = [
  { cents: -1500, reason: "Reembolso a cliente — viagem RIDE cobrada em duplicado." },
  { cents: 2500, reason: 'Bónus de campanha "Fim de semana no aeroporto".' },
  { cents: -800, reason: "Taxa de portagem não justificada." },
  { cents: 1200, reason: "Correção de tarifa: suplemento de aeroporto em falta." },
];

function generateFleetFinance(
  spec: FleetSpec,
  rides: readonly Ride[],
  drivers: readonly DriverRecord[],
  nowMs: number,
): FinanceBundle {
  const { starts } = settlementWeeks(nowMs);
  const byWeek = new Map<string, Ride[]>();
  for (const r of rides) {
    if (r.fleetId !== spec.id || r.status !== "COMPLETED" || !r.settlementId) continue;
    const list = byWeek.get(r.settlementId);
    if (list) list.push(r);
    else byWeek.set(r.settlementId, [r]);
  }

  let adj = 0;
  const settlements: Settlement[] = [];
  for (let w = 0; w < SETTLED_WEEKS; w++) {
    const id = settlementId(spec.slot, w);
    const weekRides = byWeek.get(id) ?? [];
    const periodTo = starts[w + 1]!;
    const status = weekStatus(w);
    const grossCents = weekRides.reduce(
      (n, r) => n + (r.fareBreakdown.total - r.fareBreakdown.vat),
      0,
    );
    const commissionCents = weekRides.reduce((n, r) => n + r.commissionCents, 0);
    const adjustments: SettlementAdjustment[] = [];
    if (w % 4 === 1 && weekRides.length) {
      const a = pick(ADJUSTMENT_REASONS);
      adjustments.push({
        id: adjustmentId(spec.slot, adj++),
        amountCents: a.cents,
        reason: a.reason.replace("RIDE", pick(weekRides).id),
        createdAt: iso(periodTo + int(2, 20) * HOUR),
      });
    }
    const discrepancy = DISCREPANCIES.find((d) => d.week === w && spec.threads > d.thread);
    const flaggedRide = discrepancy ? pick(weekRides) : undefined;
    settlements.push({
      id,
      fleetId: spec.id,
      periodFrom: iso(starts[w]!),
      periodTo: iso(periodTo),
      rideIds: weekRides.map((r) => r.id),
      grossCents,
      commissionCents,
      adjustments,
      netCents: grossCents - commissionCents + adjustments.reduce((n, a) => n + a.amountCents, 0),
      status,
      payoutRef:
        status === "COMPLETED" || status === "PROCESSING" ? `SEPA-DLG-${digits(10)}` : undefined,
      paidAt:
        status === "COMPLETED" ? iso(periodTo + int(2, 3) * DAY + int(8, 12) * HOUR) : undefined,
      failureReason:
        status === "FAILED"
          ? "Transferência devolvida pelo banco: IBAN do beneficiário inválido (AC01)."
          : undefined,
      discrepancies:
        discrepancy && flaggedRide
          ? [
              {
                id: `${id}-D1`,
                rideId: flaggedRide.id,
                note: "A comissão desta viagem parece estar calculada sobre o valor com IVA.",
                threadId: threadId(spec.slot, discrepancy.thread),
                status: discrepancy.open ? "OPEN" : "RESOLVED",
                createdAt: iso(periodTo + 3 * DAY + 10 * HOUR),
              },
            ]
          : [],
      createdAt: iso(periodTo + int(1, 6) * HOUR),
    });
  }

  // Driver payouts: every two settled weeks, 60–75% of what each driver earned
  // (the fleet keeps its share). The PENDING week isn't paid out yet.
  const payouts: DriverPayout[] = [];
  const driverById = new Map(drivers.map((d) => [d.id, d]));
  let p = 0;
  for (let w = 0; w + 1 < SETTLED_WEEKS - 1; w += 2) {
    const from = starts[w]!;
    const to = starts[w + 2]!;
    const earned = new Map<string, number>();
    for (const id of [settlementId(spec.slot, w), settlementId(spec.slot, w + 1)])
      for (const r of byWeek.get(id) ?? [])
        earned.set(r.driverId, (earned.get(r.driverId) ?? 0) + r.fleetEarningCents);
    const latest = w + 2 >= SETTLED_WEEKS - 2;
    for (const [driverId, cents] of [...earned].sort(([a], [b]) => a.localeCompare(b))) {
      const d = driverById.get(driverId);
      if (!d || cents <= 0) continue;
      const cash = chance(0.12);
      const status: DriverPayoutStatus = latest
        ? pick(["PENDING", "PROCESSING", "PAID"] as const)
        : chance(0.03)
          ? "REJECTED"
          : "PAID";
      const created = to + int(1, 3) * DAY + int(9, 18) * HOUR;
      payouts.push({
        id: payoutId(spec.slot, p++),
        fleetId: spec.id,
        driverId,
        amountCents: Math.floor((cents * float(0.6, 0.75)) / 100) * 100,
        method: cash ? "CASH" : "BANK_TRANSFER",
        status,
        bankReference: !cash && status !== "PENDING" ? `TRF${digits(12)}` : undefined,
        remarks:
          status === "REJECTED"
            ? "Banco recusou: nome do titular não coincide."
            : cash
              ? "Pago em mão no escritório."
              : undefined,
        bankSnapshot: cash ? undefined : { holder: d.bank.holder, iban: d.bank.iban },
        period: { from: iso(from), to: iso(to) },
        createdAt: iso(Math.min(created, nowMs - HOUR)),
        updatedAt: iso(
          Math.min(created + (status === "PENDING" ? 0 : int(2, 30) * HOUR), nowMs - 30 * 60_000),
        ),
      });
    }
  }

  settlements.reverse();
  payouts.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  return { settlements, payouts };
}

export function generateFinance(input: {
  rides: readonly Ride[];
  drivers: readonly DriverRecord[];
}): FinanceBundle {
  const nowMs = now();
  const bundle: FinanceBundle = { settlements: [], payouts: [] };
  for (const spec of FLEETS) {
    if (!spec.rides) continue;
    const part = withSeed(`finance-${spec.id}`, () =>
      generateFleetFinance(
        spec,
        input.rides,
        input.drivers.filter((d) => d.fleetId === spec.id),
        nowMs,
      ),
    );
    bundle.settlements.push(...part.settlements);
    bundle.payouts.push(...part.payouts);
  }
  return bundle;
}
