import type { ActivityAction, ActivityEntry, ActivityTargetType } from "@/types/activity";
import type { ComplianceDocument } from "@/types/document";
import type { DriverPayout, Settlement } from "@/types/finance";
import type { Localized } from "@/types/common";
import type { Notification, NotificationType } from "@/types/notification";
import type { Ride } from "@/types/ride";
import type { SosAlert, SosTag } from "@/types/safety";
import type { SupportMessage, SupportThread, SupportThreadStatus } from "@/types/support";
import type { DriverRecord, FleetRecord, VehicleRecord } from "../records";
import { DAY, HOUR, iso, now } from "../clock";
import {
  FLEETS,
  activityId,
  messageId,
  notificationId,
  sosId,
  threadId,
  type FleetSpec,
} from "../ids";
import { chance, int, pick, weighted, withSeed } from "../seed";
import { DISCREPANCIES } from "./finance";

/**
 * Everything around the fleet's work: SOS alerts, notifications, support
 * threads and the activity log. Generated last, from the other tables, so
 * every link points at a real record of the same fleet.
 */
export type ExtrasBundle = {
  sos: SosAlert[];
  notifications: Notification[];
  threads: SupportThread[];
  activity: ActivityEntry[];
};

type Input = {
  fleets: readonly FleetRecord[];
  drivers: readonly DriverRecord[];
  vehicles: readonly VehicleRecord[];
  documents: readonly ComplianceDocument[];
  rides: readonly Ride[];
  settlements: readonly Settlement[];
  payouts: readonly DriverPayout[];
};

const MINUTE = 60_000;

const SOS_NOTES: Partial<Record<SosTag, string[]>> = {
  ACCIDENT: ["Toque ligeiro num cruzamento, sem feridos.", "Colisão traseira na rotunda."],
  MEDICAL: ["Passageiro sentiu-se mal durante a viagem.", "Cliente desmaiou, chamei o 112."],
  CRIME: ["Cliente agressivo, recusou-se a sair do carro.", "Tentativa de assalto na paragem."],
  OTHER: ["Pneu furado na A2.", "Carro avariado na via rápida."],
};
const DEVICES = [
  { model: "Samsung Galaxy A54", os: "Android 15" },
  { model: "iPhone 13", os: "iOS 19" },
  { model: "Xiaomi Redmi Note 13", os: "Android 14" },
  { model: "iPhone 15", os: "iOS 19" },
];
const OUTCOMES = [
  "Situação resolvida no local; condutor e passageiro em segurança.",
  "PSP chamada ao local; ocorrência registada.",
  "Assistência em viagem enviada; viagem reembolsada ao cliente.",
  "INEM acompanhou o passageiro; sem consequências para o condutor.",
];

function sosFor(spec: FleetSpec, input: Input, nowMs: number): SosAlert[] {
  const rides = input.rides.filter((r) => r.fleetId === spec.id);
  const emergency = rides.find((r) => r.status === "EMERGENCY");
  const done = rides.filter((r) => r.status === "COMPLETED" && r.startedAt);
  const alerts: SosAlert[] = [];
  for (let k = 0; k < spec.sos; k++) {
    // 0–1 OPEN, 2–3 ACKNOWLEDGED, the rest RESOLVED (newest first).
    const status = k < 2 ? "OPEN" : k < 4 ? "ACKNOWLEDGED" : "RESOLVED";
    const ride = k === 0 && emergency ? emergency : pick(done);
    const at =
      k === 0 && emergency
        ? nowMs - 4 * MINUTE
        : k === 1
          ? nowMs - int(20, 50) * MINUTE
          : Math.min(
              Date.parse(ride.startedAt ?? ride.bookedAt) + int(3, 15) * MINUTE,
              nowMs - (k * 4 + 2) * DAY,
            );
    const tags = weighted<SosTag[]>([
      [["ACCIDENT"], 30],
      [["MEDICAL"], 20],
      [["CRIME"], 20],
      [["ACCIDENT", "MEDICAL"], 10],
      [["OTHER"], 20],
    ]);
    const device = pick(DEVICES);
    const ackAt = status === "OPEN" ? undefined : at + int(2, 9) * MINUTE;
    alerts.push({
      id: sosId(spec.slot, spec.sos - k),
      fleetId: spec.id,
      driverId: ride.driverId,
      // An SOS raised off-ride (k === 1) has no ride.
      rideId: k === 1 ? undefined : ride.id,
      tags,
      note: chance(0.8) ? pick(SOS_NOTES[tags[0]!] ?? SOS_NOTES.OTHER!) : undefined,
      location: { lat: ride.pickup.lat, lng: ride.pickup.lng, address: ride.pickup.address },
      device: {
        battery: int(8, 95),
        model: device.model,
        os: device.os,
        appVersion: pick(["3.4.1", "3.4.2", "3.5.0"]),
        network: pick(["4G", "5G", "4G", "WIFI"] as const),
      },
      status,
      acknowledgedAt: ackAt === undefined ? undefined : iso(ackAt),
      resolvedAt: status === "RESOLVED" ? iso(at + int(30, 240) * MINUTE) : undefined,
      outcome: status === "RESOLVED" ? pick(OUTCOMES) : undefined,
      fleetNotes:
        ackAt === undefined
          ? []
          : [
              {
                id: `${sosId(spec.slot, spec.sos - k)}-N1`,
                text: "Liguei ao condutor, está em segurança.",
                at: iso(ackAt + 3 * MINUTE),
              },
            ],
      createdAt: iso(at),
    });
  }
  return alerts;
}

type Template = {
  type: NotificationType;
  title: Localized;
  body: Localized;
  link?: string;
  at: number;
};

function notificationsFor(
  spec: FleetSpec,
  input: Input,
  sos: SosAlert[],
  nowMs: number,
): Notification[] {
  const drivers = input.drivers.filter((d) => d.fleetId === spec.id);
  const vehicles = input.vehicles.filter((v) => v.fleetId === spec.id);
  const docs = input.documents.filter((d) => d.fleetId === spec.id);
  const settlements = input.settlements.filter((s) => s.fleetId === spec.id);
  const name = (driverId: string) => {
    const d = drivers.find((x) => x.id === driverId);
    return d ? `${d.firstName} ${d.lastName}` : driverId;
  };
  const items: Template[] = [];

  for (const a of sos)
    items.push({
      type: "SOS",
      title: { pt: `SOS de ${name(a.driverId)}`, en: `SOS from ${name(a.driverId)}` },
      body: {
        pt: "Um condutor pediu ajuda. Abra o alerta para ver a localização.",
        en: "A driver asked for help. Open the alert to see the location.",
      },
      link: `/safety/${a.id}`,
      at: Date.parse(a.createdAt),
    });
  for (const d of drivers) {
    for (const [cred, pt, en] of [
      [d.licence, "carta de condução", "driving licence"],
      [d.tvde, "certificado TVDE", "TVDE certificate"],
    ] as const) {
      if (cred.status !== "EXPIRING_SOON" && cred.status !== "EXPIRED") continue;
      const expired = cred.status === "EXPIRED";
      items.push({
        type: "DOCUMENT_EXPIRING",
        title: expired
          ? { pt: `${pt} caducou`, en: `${en} expired` }
          : { pt: `${pt} a caducar`, en: `${en} expiring` },
        body: {
          pt: `${name(d.id)} — renove para continuar a conduzir.`,
          en: `${name(d.id)} — renew it to keep driving.`,
        },
        link: `/drivers/${d.id}`,
        at: expired ? Date.parse(cred.expiresAt) : Date.parse(cred.expiresAt) - 30 * DAY,
      });
    }
    if (d.verification === "APPROVED" && Date.parse(d.joinedAt) > nowMs - 400 * DAY)
      items.push({
        type: "DRIVER_APPROVED",
        title: { pt: "Condutor aprovado", en: "Driver approved" },
        body: { pt: `A DeliGo aprovou ${name(d.id)}.`, en: `DeliGo approved ${name(d.id)}.` },
        link: `/drivers/${d.id}`,
        at: Date.parse(d.statusHistory.find((s) => s.status === "APPROVED")?.at ?? d.joinedAt),
      });
  }
  for (const v of vehicles) {
    if (v.approval === "REJECTED")
      items.push({
        type: "VEHICLE_REJECTED",
        title: { pt: `Viatura ${v.plate} recusada`, en: `Vehicle ${v.plate} rejected` },
        body: {
          pt: "Veja o motivo e envie os documentos corrigidos.",
          en: "See the reason and send corrected documents.",
        },
        link: `/vehicles/${v.id}`,
        at: Date.parse(v.statusHistory[v.statusHistory.length - 1]!.at),
      });
  }
  for (const d of docs.filter((x) => x.status === "REJECTED"))
    items.push({
      type: "DOCUMENT_REJECTED",
      title: { pt: "Documento recusado", en: "Document rejected" },
      body: {
        pt: d.rejectionReason ?? "Documento recusado.",
        en: "DeliGo rejected a document. Open it to see why.",
      },
      link: `/documents/${d.id}`,
      at: Date.parse(d.history[d.history.length - 1]!.at),
    });
  for (const s of settlements) {
    if (s.status === "COMPLETED" && s.paidAt)
      items.push({
        type: "SETTLEMENT_PAID",
        title: { pt: "Liquidação paga", en: "Settlement paid" },
        body: {
          pt: `A DeliGo transferiu a liquidação ${s.id}.`,
          en: `DeliGo sent settlement ${s.id}.`,
        },
        link: `/earnings/settlements/${s.id}`,
        at: Date.parse(s.paidAt),
      });
    if (s.status === "FAILED")
      items.push({
        type: "SETTLEMENT_FAILED",
        title: { pt: "Liquidação falhou", en: "Settlement failed" },
        body: { pt: "Verifique o IBAN da frota.", en: "Check the fleet's IBAN." },
        link: `/earnings/settlements/${s.id}`,
        at: Date.parse(s.createdAt) + 2 * DAY,
      });
  }
  items.push({
    type: "AGREEMENT_NEW_VERSION",
    title: { pt: "Contrato atualizado", en: "Agreement updated" },
    body: {
      pt: "A versão 2026.2 do contrato de parceria está disponível.",
      en: "Version 2026.2 of the partner agreement is available.",
    },
    link: "/account/agreement",
    at: nowMs - 70 * DAY,
  });

  // Fill up to the target with support replies; keep the newest N.
  while (items.length < spec.notifications)
    items.push({
      type: "SUPPORT_REPLY",
      title: { pt: "Nova resposta do suporte", en: "New reply from support" },
      body: {
        pt: "O suporte DeliGo respondeu ao seu pedido.",
        en: "DeliGo support replied to your request.",
      },
      link: spec.threads ? `/support/${threadId(spec.slot, int(0, spec.threads - 1))}` : "/support",
      at: nowMs - int(1, 80 * 24) * HOUR,
    });
  const kept = items
    .filter((t) => t.at <= nowMs)
    .sort((a, b) => b.at - a.at)
    .slice(0, spec.notifications);
  return kept.map((t, i) => ({
    id: notificationId(spec.slot, kept.length - i),
    fleetId: spec.id,
    type: t.type,
    title: t.title,
    body: t.body,
    link: t.link,
    // The newest third is unread.
    read: i >= Math.ceil(kept.length / 3),
    createdAt: iso(t.at),
  }));
}

const SUBJECTS = [
  "Dúvida sobre a comissão da semana",
  "Condutor não consegue entrar na app",
  "Pedido de alteração do IBAN da frota",
  "Viatura nova à espera de aprovação há 3 dias",
  "Cliente deixou objeto perdido na viatura",
  "Reembolso de portagem",
  "Erro no registo criminal enviado",
  "Como adicionar um segundo gestor?",
  "Seguro renovado — atualizar apólice",
  "Pagamento da liquidação em atraso",
  "Avaliação injusta de um cliente",
  "Zona do aeroporto sem suplemento",
  "Alterar categoria de uma viatura para Comfort",
  "Fatura da DeliGo em falta",
  "Condutor suspenso sem aviso",
];
const AGENTS = ["Marta", "Tiago", "Inês", "Rui"];
const FLEET_LINES = [
  "Bom dia, podem verificar por favor?",
  "Obrigado. Junto o comprovativo.",
  "Ainda não está resolvido do nosso lado.",
  "Perfeito, obrigado pela ajuda.",
];
const SUPPORT_LINES = [
  "Olá! Já estamos a analisar e voltamos ao contacto em breve.",
  "Pode enviar uma fotografia do documento, por favor?",
  "Confirmámos o problema e já foi corrigido.",
  "Fechamos este pedido. Se precisar, responda aqui.",
];

function threadsFor(spec: FleetSpec, input: Input, nowMs: number): SupportThread[] {
  const settlements = input.settlements.filter((s) => s.fleetId === spec.id);
  const drivers = input.drivers.filter((d) => d.fleetId === spec.id);
  const threads: SupportThread[] = [];
  for (let k = 0; k < spec.threads; k++) {
    const id = threadId(spec.slot, k);
    const disc = DISCREPANCIES.find((d) => d.thread === k);
    const settlement = disc
      ? settlements.find((s) => s.discrepancies.some((x) => x.threadId === id))
      : undefined;
    const flagged = settlement?.discrepancies.find((x) => x.threadId === id);
    const status: SupportThreadStatus = flagged
      ? flagged.status === "OPEN"
        ? "OPEN"
        : "RESOLVED"
      : weighted<SupportThreadStatus>([
          ["OPEN", 25],
          ["WAITING", 25],
          ["RESOLVED", 50],
        ]);
    const created = flagged
      ? Date.parse(flagged.createdAt)
      : nowMs - int(1, 85) * DAY - int(0, 20) * HOUR;
    const agent = pick(AGENTS);
    const count = int(2, 6);
    const messages: SupportMessage[] = [];
    let t = created;
    for (let m = 0; m < count; m++) {
      // OPEN ends with the fleet, WAITING with support (waiting for the fleet), RESOLVED with support.
      const fromFleet =
        m === 0 || (status === "OPEN" && m === count - 1)
          ? true
          : (status === "WAITING" || status === "RESOLVED") && m === count - 1
            ? false
            : m % 2 === 0;
      messages.push({
        id: messageId(id, m),
        from: fromFleet ? "FLEET" : "SUPPORT",
        authorName: fromFleet ? "" : `${agent}, DeliGo`,
        text:
          m === 0
            ? (flagged?.note ?? `${SUBJECTS[k % SUBJECTS.length]}. ${pick(FLEET_LINES)}`)
            : fromFleet
              ? pick(FLEET_LINES)
              : pick(SUPPORT_LINES),
        attachments:
          m === 0 && chance(0.3) ? [{ name: "comprovativo.pdf", url: "", kind: "pdf" }] : [],
        at: iso(t),
      });
      t = Math.min(t + int(1, 30) * HOUR, nowMs - (count - m) * 10 * MINUTE);
    }
    threads.push({
      id,
      fleetId: spec.id,
      subject: flagged
        ? `Discrepância na liquidação ${settlement!.id}`
        : SUBJECTS[k % SUBJECTS.length]!,
      status,
      linked: flagged
        ? { settlementId: settlement!.id, rideId: flagged.rideId }
        : k % 5 === 1 && drivers.length
          ? { driverId: pick(drivers).id }
          : {},
      messages,
      createdAt: iso(created),
      updatedAt: messages[messages.length - 1]!.at,
    });
  }
  return threads.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
}

const BROWSERS = [
  "Chrome · macOS · Lisboa",
  "Safari · iOS · Lisboa",
  "Chrome · Windows · Amadora",
  "Edge · Windows · Lisboa",
  "Firefox · Ubuntu · Porto",
];

function activityFor(
  spec: FleetSpec,
  input: Input,
  sos: SosAlert[],
  nowMs: number,
): ActivityEntry[] {
  const drivers = input.drivers.filter((d) => d.fleetId === spec.id);
  const vehicles = input.vehicles.filter((v) => v.fleetId === spec.id);
  const docs = input.documents.filter((d) => d.fleetId === spec.id && d.ownerType !== "FLEET");
  const payouts = input.payouts.filter((p) => p.fleetId === spec.id);
  const device = pick(BROWSERS);
  const entries: Omit<ActivityEntry, "id">[] = [];
  const add = (
    action: ActivityAction,
    targetType: ActivityTargetType,
    targetId: string,
    at: number,
    extra: Partial<ActivityEntry> = {},
  ) =>
    entries.push({
      fleetId: spec.id,
      action,
      targetType,
      targetId,
      at: iso(at),
      device: chance(0.8) ? device : pick(BROWSERS),
      ...extra,
    });

  // Real events first: their dates come from the records.
  for (const d of drivers) {
    add("DRIVER_CREATED", "DRIVER", d.id, Date.parse(d.joinedAt));
    if (d.deactivation)
      add("DRIVER_DEACTIVATED", "DRIVER", d.id, Date.parse(d.deactivation.at), {
        reason: d.deactivation.reason,
        before: { accountStatus: "ACTIVE" },
        after: { accountStatus: "DEACTIVATED" },
      });
  }
  for (const v of vehicles) {
    add("VEHICLE_CREATED", "VEHICLE", v.id, Date.parse(v.registeredAt));
    for (const a of v.assignmentHistory) {
      add("VEHICLE_ASSIGNED", "VEHICLE", v.id, Date.parse(a.from), {
        after: { driverId: a.driverId },
      });
      if (a.to)
        add("VEHICLE_UNASSIGNED", "VEHICLE", v.id, Date.parse(a.to), {
          before: { driverId: a.driverId },
        });
    }
  }
  for (const d of docs)
    add("DOCUMENT_UPLOADED", "DOCUMENT", d.id, Date.parse(d.submittedAt), {
      after: { type: d.type },
    });
  for (const p of payouts)
    add("PAYOUT_CREATED", "PAYOUT", p.id, Date.parse(p.createdAt), {
      after: { amountCents: p.amountCents, method: p.method },
    });
  for (const a of sos)
    if (a.acknowledgedAt) add("SOS_ACKNOWLEDGED", "SOS", a.id, Date.parse(a.acknowledgedAt));
  for (const s of input.settlements.filter((x) => x.fleetId === spec.id))
    for (const x of s.discrepancies)
      add("DISCREPANCY_FLAGGED", "SETTLEMENT", s.id, Date.parse(x.createdAt), {
        after: { rideId: x.rideId ?? null },
      });

  // Keep the last 120 days, then sign-ins fill the rest of the log.
  const recent = entries.filter(
    (e) => Date.parse(e.at) <= nowMs && Date.parse(e.at) >= nowMs - 120 * DAY,
  );
  entries.length = 0;
  entries.push(...recent);
  while (entries.length < spec.activity) {
    const at = nowMs - int(0, 90 * 24) * HOUR - int(0, 59) * MINUTE;
    add(chance(0.9) ? "SIGNED_IN" : "SIGNED_OUT", "ACCOUNT", spec.id, at);
  }
  const kept = entries.sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, spec.activity);
  return kept.map((e, i) => ({ id: activityId(spec.slot, kept.length - i), ...e }));
}

export function generateExtras(input: Input): ExtrasBundle {
  const nowMs = now();
  const bundle: ExtrasBundle = { sos: [], notifications: [], threads: [], activity: [] };
  for (const spec of FLEETS) {
    const part = withSeed(`extras-${spec.id}`, () => {
      const sos = sosFor(spec, input, nowMs);
      return {
        sos,
        notifications: notificationsFor(spec, input, sos, nowMs),
        threads: threadsFor(spec, input, nowMs),
        activity: activityFor(spec, input, sos, nowMs),
      };
    });
    bundle.sos.push(...part.sos);
    bundle.notifications.push(...part.notifications);
    bundle.threads.push(...part.threads);
    bundle.activity.push(...part.activity);
  }
  return bundle;
}
