import type { AccountStatus, City, StatusChange } from "@/types/common";
import type { ComplianceDocument, DocumentStatus, DocumentType } from "@/types/document";
import type { DriverVerification, Gender } from "@/types/driver";
import type {
  RideCategory,
  VehicleApproval,
  VehicleAssignment,
  VehicleColour,
  VehicleOperational,
  VehicleType,
} from "@/types/vehicle";
import type { DriverRecord, VehicleRecord } from "../records";
import { DAY, HOUR, iso, lisbonParts, now } from "../clock";
import { credentialStatus } from "../derive";
import { FLEETS, driverId, vehicleId, type FleetSpec } from "../ids";
import { nearCentre } from "../places";
import {
  INSURERS,
  iban,
  licenceNumber,
  mobile,
  nif,
  plate,
  policyNumber,
  postalCode,
  tvdeNumber,
} from "../pt";
import {
  chance,
  digits,
  emailFor,
  faker,
  float,
  int,
  personName,
  pick,
  weighted,
  withSeed,
} from "../seed";
import { expiryFrom, makeDocument, pickReason } from "./documents";
import { generateZones } from "./zones";

export type PeopleBundle = {
  drivers: DriverRecord[];
  vehicles: VehicleRecord[];
  documents: ComplianceDocument[];
};

/** What makes one driver special in the demo (fleet_plan.md §D "Sample data sizes"). */
type DriverRole = {
  verification: DriverVerification;
  accountStatus: AccountStatus;
  /** Credential ending in 3–28 days. */
  expiring?: "LICENCE" | "TVDE";
  /** Credential already ended. */
  expired?: { which: "LICENCE" | "TVDE"; daysAgo: number };
  rejectedDoc?: DocumentType;
  /** Deactivated by the fleet (with a reason). */
  deactivated?: boolean;
};

const EXPIRING_DRIVERS = [1, 4, 7, 10, 13, 16, 19, 22];

/** FLT-301: 30 approved, the rest one of each state the screens must show. */
function demoDriverRole(i: number): DriverRole {
  const role: DriverRole = { verification: "APPROVED", accountStatus: "ACTIVE" };
  if (i === 30 || i === 31) role.verification = "UNDER_REVIEW";
  if (i === 32 || i === 33) role.verification = "PENDING_DOCS";
  if (i === 34) role.verification = "NOT_SUBMITTED";
  if (i === 35 || i === 36) role.verification = "REJECTED";
  if (i === 37 || i === 38) {
    role.verification = "SUSPENDED";
    role.accountStatus = "SUSPENDED";
  }
  if (i === 39) {
    role.accountStatus = "DEACTIVATED";
    role.deactivated = true;
  }
  const e = EXPIRING_DRIVERS.indexOf(i);
  if (e >= 0) role.expiring = e % 2 === 0 ? "TVDE" : "LICENCE";
  if (i === 25) role.expired = { which: "LICENCE", daysAgo: 3 };
  if (i === 28) role.expired = { which: "TVDE", daysAgo: 10 };
  if (i === 33) role.rejectedDoc = "DRIVING_LICENCE";
  if (i === 35) role.rejectedDoc = "CRIMINAL_RECORD";
  if (i === 36) role.rejectedDoc = "IBAN_PROOF";
  return role;
}

/** FLT-302 (isolation control): small and plain. */
function controlDriverRole(i: number): DriverRole {
  return { verification: i === 6 ? "UNDER_REVIEW" : "APPROVED", accountStatus: "ACTIVE" };
}

type VehicleRole = {
  approval: VehicleApproval;
  operational: VehicleOperational;
  /** Index of the driver it is assigned to now. */
  driver?: number;
  /** A driver who had it before (index) and when it ended (days ago). */
  previous?: { driver: number; endedDaysAgo: number };
  expiring?: { which: "INSURANCE" | "INSPECTION"; days: number };
  /** DeliGo suspended it: insurance ended this many days ago. */
  insuranceExpiredDaysAgo?: number;
  rejectedDoc?: DocumentType;
};

/** FLT-301: vehicle k drives with driver k (0–29); 30–34 cover the other states. */
function demoVehicleRole(k: number): VehicleRole {
  const expiring: Record<number, VehicleRole["expiring"]> = {
    2: { which: "INSURANCE", days: 12 },
    9: { which: "INSPECTION", days: 20 },
    15: { which: "INSURANCE", days: 5 },
    21: { which: "INSPECTION", days: 27 },
  };
  if (k < 30) {
    if (k === 27)
      return {
        approval: "SUSPENDED",
        operational: "SUSPENDED",
        driver: k,
        insuranceExpiredDaysAgo: 12,
      };
    return { approval: "APPROVED", operational: "ACTIVE", driver: k, expiring: expiring[k] };
  }
  if (k === 30 || k === 31)
    return { approval: "PENDING_REVIEW", operational: "INACTIVE", driver: k };
  if (k === 32) return { approval: "REJECTED", operational: "INACTIVE", rejectedDoc: "INSPECTION" };
  if (k === 33)
    return {
      approval: "APPROVED",
      operational: "INACTIVE",
      previous: { driver: 37, endedDaysAgo: 18 },
    };
  return {
    approval: "APPROVED",
    operational: "INACTIVE",
    previous: { driver: 39, endedDaysAgo: 25 },
  };
}

function controlVehicleRole(k: number): VehicleRole {
  return { approval: "APPROVED", operational: "ACTIVE", driver: k };
}

type Model = { make: string; model: string; type: VehicleType; electric?: boolean };

/** Cars common in Portuguese TVDE fleets (the admin's list). */
const MODELS: Record<RideCategory, readonly Model[]> = {
  ECONOMY: [
    { make: "Toyota", model: "Corolla", type: "Sedan" },
    { make: "Toyota", model: "Prius", type: "Hatchback" },
    { make: "Renault", model: "Clio", type: "Hatchback" },
    { make: "Dacia", model: "Jogger", type: "SUV" },
    { make: "Skoda", model: "Octavia", type: "Sedan" },
    { make: "Seat", model: "León", type: "Hatchback" },
    { make: "Nissan", model: "Leaf", type: "Hatchback", electric: true },
    { make: "Hyundai", model: "Ioniq", type: "Hatchback" },
    { make: "Kia", model: "Ceed", type: "Hatchback" },
  ],
  COMFORT: [
    { make: "Tesla", model: "Model 3", type: "Sedan", electric: true },
    { make: "Kia", model: "Niro EV", type: "SUV", electric: true },
    { make: "Toyota", model: "C-HR", type: "SUV" },
    { make: "Skoda", model: "Superb", type: "Sedan" },
    { make: "Volkswagen", model: "Passat", type: "Sedan" },
    { make: "MG", model: "MG4", type: "Hatchback", electric: true },
  ],
  PREMIUM: [
    { make: "Mercedes-Benz", model: "Classe E", type: "Sedan" },
    { make: "BMW", model: "Série 5", type: "Sedan" },
    { make: "Tesla", model: "Model Y", type: "SUV", electric: true },
    { make: "Volvo", model: "XC60", type: "SUV" },
  ],
};

const COLOURS = [
  ["BLACK", 30],
  ["WHITE", 22],
  ["GREY", 20],
  ["SILVER", 14],
  ["BLUE", 9],
  ["RED", 3],
  ["GREEN", 1],
  ["BEIGE", 1],
] as const satisfies readonly (readonly [VehicleColour, number])[];

const NATIONALITIES = [
  ["PT", 70],
  ["BR", 18],
  ["AO", 3],
  ["CV", 3],
  ["IN", 3],
  ["UA", 3],
] as const;
/** EU citizens need no residence permit. */
const EU = new Set(["PT"]);

const DEACTIVATION_REASON = "Deixou de trabalhar com a frota a pedido do próprio.";
const SUSPENSION_REASONS = [
  "Várias queixas de condução perigosa em investigação pela DeliGo.",
  "Taxa de cancelamento acima de 30% nas últimas 2 semanas.",
];

const days = (n: number) => n * DAY;

function generateFleetPeople(spec: FleetSpec, nowMs: number, zoneIds: string[]): PeopleBundle {
  const demo = spec.slot === 0;
  const driverRole = demo ? demoDriverRole : controlDriverRole;
  const vehicleRole = demo ? demoVehicleRole : controlVehicleRole;
  const hour = lisbonParts(nowMs).hour;
  const onlineShare = hour >= 7 && hour <= 23 ? 0.45 : 0.15;
  const thisYear = new Date(nowMs).getUTCFullYear();
  const documents: ComplianceDocument[] = [];

  // Vehicles first: drivers need to know which one they drive.
  const vehicleRoles = Array.from({ length: spec.vehicles }, (_, k) => vehicleRole(k));
  const vehicleOfDriver = new Map<number, number>();
  vehicleRoles.forEach((r, k) => r.driver !== undefined && vehicleOfDriver.set(r.driver, k));

  const drivers: DriverRecord[] = [];
  for (let i = 0; i < spec.drivers; i++) {
    const id = driverId(spec.slot, i);
    const role = driverRole(i);
    const { name, sex } = personName(chance(0.85) ? "male" : "female");
    const [firstName = "João", ...rest] = name.split(" ");
    const applicant =
      role.verification === "NOT_SUBMITTED" ||
      role.verification === "PENDING_DOCS" ||
      role.verification === "UNDER_REVIEW";
    const joinedMs = applicant
      ? nowMs - days(int(1, 20)) - int(0, 23) * HOUR
      : nowMs - days(int(100, 800));
    const nationality = weighted(NATIONALITIES);
    const foreign = !EU.has(nationality);

    let licenceExp = expiryFrom(nowMs, { minDays: 200, maxDays: 3650 });
    let tvdeExp = expiryFrom(nowMs, { minDays: 120, maxDays: 1800 });
    if (role.expiring === "LICENCE") licenceExp = nowMs + days(int(3, 28));
    if (role.expiring === "TVDE") tvdeExp = nowMs + days(int(3, 28));
    if (role.expired?.which === "LICENCE") licenceExp = nowMs - days(role.expired.daysAgo);
    if (role.expired?.which === "TVDE") tvdeExp = nowMs - days(role.expired.daysAgo);
    const idExp = expiryFrom(nowMs, { minDays: 150, maxDays: 3000 });
    const criminalIssued = nowMs - days(int(20, 300));
    const criminalExp = criminalIssued + days(365);

    const docTypes: DocumentType[] = [
      "DRIVING_LICENCE",
      "TVDE_CERTIFICATE",
      foreign ? "RESIDENCE_PERMIT" : "ID_CARD",
      "CRIMINAL_RECORD",
      "NIF_PROOF",
      "IBAN_PROOF",
    ];
    const expiryOf: Partial<Record<DocumentType, number>> = {
      DRIVING_LICENCE: licenceExp,
      TVDE_CERTIFICATE: tvdeExp,
      ID_CARD: idExp,
      RESIDENCE_PERMIT: idExp,
      CRIMINAL_RECORD: criminalExp,
    };
    const submitted =
      role.verification === "NOT_SUBMITTED"
        ? []
        : role.verification === "PENDING_DOCS"
          ? docTypes.filter((t, k) => k < 3 || t === role.rejectedDoc)
          : docTypes;
    submitted.forEach((type) => {
      const status: DocumentStatus =
        type === role.rejectedDoc
          ? "REJECTED"
          : role.verification === "UNDER_REVIEW" || role.verification === "PENDING_DOCS"
            ? "PENDING"
            : "APPROVED";
      documents.push(
        makeDocument({
          slot: spec.slot,
          fleetId: spec.id,
          ownerType: "DRIVER",
          ownerId: id,
          type,
          seq: i * 6 + docTypes.indexOf(type),
          submittedMs: Math.min(joinedMs + days(int(0, 2)), nowMs - HOUR),
          expiresMs: expiryOf[type],
          status,
          rejectionReason: status === "REJECTED" ? pickReason(type) : undefined,
        }),
      );
    });

    const statusHistory: StatusChange<DriverVerification | AccountStatus>[] = [
      { status: "NOT_SUBMITTED", at: iso(joinedMs), by: spec.id },
    ];
    if (submitted.length)
      statusHistory.push({
        status: role.verification === "PENDING_DOCS" ? "PENDING_DOCS" : "UNDER_REVIEW",
        at: iso(joinedMs + days(1)),
        by: spec.id,
      });
    if (role.verification === "APPROVED" || role.verification === "SUSPENDED")
      statusHistory.push({ status: "APPROVED", at: iso(joinedMs + days(int(2, 6))), by: "DELIGO" });
    if (role.verification === "REJECTED")
      statusHistory.push({
        status: "REJECTED",
        at: iso(joinedMs + days(int(2, 6))),
        by: "DELIGO",
        reason: role.rejectedDoc ? pickReason(role.rejectedDoc) : undefined,
      });
    const suspension =
      role.verification === "SUSPENDED"
        ? { reason: pick(SUSPENSION_REASONS), at: iso(nowMs - days(i === 37 ? 18 : 30)) }
        : undefined;
    if (suspension)
      statusHistory.push({
        status: "SUSPENDED",
        at: suspension.at,
        by: "DELIGO",
        reason: suspension.reason,
      });
    const deactivation = role.deactivated
      ? { reason: DEACTIVATION_REASON, at: iso(nowMs - days(25)) }
      : undefined;
    if (deactivation)
      statusHistory.push({
        status: "DEACTIVATED",
        at: deactivation.at,
        by: spec.id,
        reason: deactivation.reason,
      });

    const vehicleIndex = vehicleOfDriver.get(i);
    const vehicleOk =
      vehicleIndex !== undefined && vehicleRoles[vehicleIndex]!.approval === "APPROVED";
    const canDrive =
      role.verification === "APPROVED" &&
      role.accountStatus === "ACTIVE" &&
      vehicleOk &&
      !role.expired;
    // Same draws whatever the hour, so the stream stays in sync.
    const onlineRoll = float(0, 1);
    const position = nearCentre(spec.city);
    const reportedSecondsAgo = int(5, 50);
    const online = canDrive && onlineRoll < onlineShare;
    const city: City = spec.city;
    const street = `${pick(["Rua", "Avenida", "Travessa", "Largo"])} ${faker.person.lastName()} ${int(1, 220)}`;

    drivers.push({
      id,
      fleetId: spec.id,
      firstName,
      lastName: rest.join(" "),
      email: emailFor(name, 20400 + spec.slot * 100 + i),
      phone: mobile(),
      photoUrl: `https://i.pravatar.cc/150?u=${id}-${sex}`,
      joinedAt: iso(joinedMs),
      personal: {
        dob: iso(nowMs - days(int(23 * 365, 60 * 365))),
        gender: (sex === "female" ? "FEMALE" : "MALE") as Gender,
        nationality,
        nif: nif(chance(0.7) ? "2" : "1"),
        address: {
          street,
          city: city === "LISBOA" ? "Lisboa" : city === "PORTO" ? "Porto" : "Faro",
          district: city === "LISBOA" ? "Lisboa" : city === "PORTO" ? "Porto" : "Faro",
          postalCode: postalCode(city),
          country: "Portugal",
        },
      },
      legal: foreign
        ? {
            type: pick(["TEMPORARY", "PERMANENT", "CPLP"] as const),
            number: `AR${digits(9)}`,
            expiresAt: iso(idExp),
          }
        : undefined,
      licence: {
        number: licenceNumber(),
        expiresAt: iso(licenceExp),
        status: credentialStatus(iso(licenceExp), nowMs),
      },
      tvde: {
        number: tvdeNumber(new Date(tvdeExp - days(5 * 365)).getUTCFullYear()),
        expiresAt: iso(tvdeExp),
        status: credentialStatus(iso(tvdeExp), nowMs),
      },
      criminalRecord: submitted.includes("CRIMINAL_RECORD")
        ? { has: true, issuedAt: iso(criminalIssued), expiresAt: iso(criminalExp) }
        : { has: false },
      availability: {
        preferredZoneIds: zoneIds.slice(0, int(1, zoneIds.length)),
        preferredHours: pick(["MORNING", "DAY", "EVENING", "NIGHT", "FLEXIBLE"] as const),
      },
      bank: {
        holder: name,
        iban: iban(),
        bankName: pick([
          "Caixa Geral de Depósitos",
          "Millennium BCP",
          "Novo Banco",
          "Santander Totta",
          "Banco BPI",
          "ActivoBank",
        ]),
      },
      verification: role.verification,
      accountStatus: role.accountStatus,
      deactivation,
      suspension,
      vehicleId: vehicleIndex === undefined ? undefined : vehicleId(spec.slot, vehicleIndex),
      online,
      location: online ? { ...position, at: iso(nowMs - reportedSecondsAgo * 1000) } : undefined,
      statusHistory,
    });
  }

  const vehicles: VehicleRecord[] = vehicleRoles.map((role, k) => {
    const id = vehicleId(spec.slot, k);
    const category = weighted<RideCategory>([
      ["ECONOMY", 60],
      ["COMFORT", 30],
      ["PREMIUM", 10],
    ]);
    const model = pick(MODELS[category]);
    const year = int(thisYear - 6, thisYear);
    const assigned = role.driver === undefined ? undefined : drivers[role.driver];
    const registeredMs = assigned
      ? Math.max(Date.parse(assigned.joinedAt), nowMs - days(700)) + days(int(0, 2))
      : nowMs - days(int(60, 600));

    let insuranceExp = expiryFrom(nowMs, { minDays: 60, maxDays: 365, soonShare: 0.1 });
    let inspectionExp = expiryFrom(nowMs, { minDays: 60, maxDays: 365, soonShare: 0.1 });
    if (role.expiring?.which === "INSURANCE") insuranceExp = nowMs + days(role.expiring.days);
    if (role.expiring?.which === "INSPECTION") inspectionExp = nowMs + days(role.expiring.days);
    if (role.insuranceExpiredDaysAgo) insuranceExp = nowMs - days(role.insuranceExpiredDaysAgo);

    const docSpecs = [
      { type: "INSURANCE" as const, expiresMs: insuranceExp },
      { type: "INSPECTION" as const, expiresMs: inspectionExp },
      { type: "VEHICLE_REGISTRATION" as const, expiresMs: undefined },
    ];
    docSpecs.forEach((d, j) => {
      const status: DocumentStatus =
        d.type === role.rejectedDoc
          ? "REJECTED"
          : role.approval === "PENDING_REVIEW"
            ? "PENDING"
            : "APPROVED";
      documents.push(
        makeDocument({
          slot: spec.slot,
          fleetId: spec.id,
          ownerType: "VEHICLE",
          ownerId: id,
          type: d.type,
          seq: k * 3 + j,
          submittedMs:
            role.approval === "PENDING_REVIEW"
              ? nowMs - int(4, 72) * HOUR
              : registeredMs + int(1, 20) * HOUR,
          expiresMs: d.expiresMs,
          status,
          rejectionReason: status === "REJECTED" ? pickReason(d.type) : undefined,
        }),
      );
    });

    const assignmentHistory: VehicleAssignment[] = [];
    if (assigned)
      assignmentHistory.push({ driverId: assigned.id, from: iso(registeredMs + days(int(2, 6))) });
    if (role.previous) {
      const before = drivers[role.previous.driver]!;
      assignmentHistory.push({
        driverId: before.id,
        from: iso(Date.parse(before.joinedAt) + days(5)),
        to: iso(nowMs - days(role.previous.endedDaysAgo)),
      });
    }

    const statusHistory: StatusChange<VehicleApproval | VehicleOperational>[] = [
      { status: "PENDING_REVIEW", at: iso(registeredMs), by: spec.id },
    ];
    if (role.approval !== "PENDING_REVIEW")
      statusHistory.push({
        status: role.approval === "SUSPENDED" ? "APPROVED" : role.approval,
        at: iso(registeredMs + days(int(1, 4))),
        by: "DELIGO",
        reason:
          role.approval === "REJECTED" && role.rejectedDoc
            ? pickReason(role.rejectedDoc)
            : undefined,
      });
    if (role.approval === "SUSPENDED")
      statusHistory.push({
        status: "SUSPENDED",
        at: iso(insuranceExp),
        by: "DELIGO",
        reason: "Seguro caducado — suspenso até envio da nova apólice.",
      });

    return {
      id,
      fleetId: spec.id,
      plate: plate(year),
      make: model.make,
      model: model.model,
      year,
      colour: weighted<VehicleColour>(COLOURS),
      type: model.type,
      category,
      seats: model.type === "Micro" ? 3 : category === "PREMIUM" && model.type === "SUV" ? 6 : 4,
      electric: Boolean(model.electric),
      insurance: {
        policyNo: policyNumber(),
        insurer: pick(INSURERS),
        expiresAt: iso(insuranceExp),
        status: credentialStatus(iso(insuranceExp), nowMs),
      },
      inspection: {
        expiresAt: iso(inspectionExp),
        status: credentialStatus(iso(inspectionExp), nowMs),
      },
      approval: role.approval,
      operational: role.operational,
      driverId: assigned?.id,
      assignmentHistory,
      registeredAt: iso(registeredMs),
      statusHistory,
    };
  });

  return { drivers, vehicles, documents };
}

/** Drivers, vehicles and their documents for every fleet that has any. */
export function generatePeople(): PeopleBundle {
  const nowMs = now();
  const zones = generateZones();
  const bundle: PeopleBundle = { drivers: [], vehicles: [], documents: [] };
  for (const spec of FLEETS) {
    if (!spec.drivers && !spec.vehicles) continue;
    // One seed per fleet: a fleet's data doesn't change when another fleet is added.
    const part = withSeed(`people-${spec.id}`, () =>
      generateFleetPeople(
        spec,
        nowMs,
        zones.filter((z) => z.city === spec.city && z.type !== "RESTRICTED").map((z) => z.id),
      ),
    );
    bundle.drivers.push(...part.drivers);
    bundle.vehicles.push(...part.vehicles);
    bundle.documents.push(...part.documents);
  }
  return bundle;
}
