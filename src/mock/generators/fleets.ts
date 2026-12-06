import type { City, StatusChange } from "@/types/common";
import type { ComplianceDocument, DocumentStatus, DocumentType } from "@/types/document";
import type { FleetAccountStatus, OnboardingStep } from "@/types/fleet";
import { ONBOARDING_STEPS } from "@/types/fleet";
import type { FleetRecord } from "../records";
import { DAY, HOUR, iso, now } from "../clock";
import { FLEETS, agreementId, type FleetSpec } from "../ids";
import { CITY_CENTRE, SPOTS } from "../places";
import { iban, mobile, nif, postalCode } from "../pt";
import { digits, faker, int, personName, pick, slug, withSeed, workEmail } from "../seed";
import { expiryFrom, makeDocument, pickReason } from "./documents";

export type FleetsBundle = { fleets: FleetRecord[]; documents: ComplianceDocument[] };

/** The company documents of doc §5.3, in upload order. */
const FLEET_DOC_TYPES: readonly DocumentType[] = [
  "MANAGER_PHOTO",
  "ID_FRONT",
  "ID_BACK",
  "COMPANY_CERTIFICATE",
  "PROOF_OF_ADDRESS",
  "NIF_PROOF",
  "IBAN_PROOF",
  "TVDE_OPERATOR_LICENCE",
];

const DISTRICT: Record<City, string> = { LISBOA: "Lisboa", PORTO: "Porto", FARO: "Faro" };
const CITY_NAME: Record<City, string> = { LISBOA: "Lisboa", PORTO: "Porto", FARO: "Faro" };
const BANKS = [
  "Caixa Geral de Depósitos",
  "Millennium BCP",
  "Novo Banco",
  "Santander Totta",
  "Banco BPI",
  "Crédito Agrícola",
] as const;

/** The demo fleet is the account the shell already shows (shell-sample.ts → P5). */
const DEMO_MANAGER = {
  firstName: "Ricardo",
  lastName: "Almeida",
  email: "ricardo.almeida@lisboamobilidade.pt",
};
const DEMO_COMPANY = {
  legalName: "Lisboa Mobilidade TVDE, Lda.",
  commercialName: "Lisboa Mobilidade",
};

/** Where each non-approved fleet stands in onboarding (doc §4.1, §5). */
function onboardingFor(
  spec: FleetSpec,
  nowMs: number,
  rejectedDocIds: string[],
): FleetRecord["onboarding"] {
  const done = (upTo: OnboardingStep) =>
    ONBOARDING_STEPS.slice(0, ONBOARDING_STEPS.indexOf(upTo) + 1);
  switch (spec.status) {
    case "PENDING":
      // Stopped after the personal details: resumes at Business.
      return { step: "BUSINESS", completedSteps: done("PERSONAL") };
    case "SUBMITTED":
      return {
        step: "STATUS",
        completedSteps: done("AGREEMENT"),
        submittedAt: iso(nowMs - 2 * DAY),
      };
    case "REJECTED":
      return {
        step: "STATUS",
        completedSteps: done("AGREEMENT"),
        submittedAt: iso(nowMs - 6 * DAY),
        rejection: {
          reason:
            "A certidão permanente não tem o CAE de transporte de passageiros e a licença de operador TVDE está caducada.",
          steps: ["DOCUMENTS"],
          documentIds: rejectedDocIds,
          at: iso(nowMs - 4 * DAY),
        },
      };
    default:
      return {
        step: "STATUS",
        completedSteps: done("AGREEMENT"),
        submittedAt: iso(nowMs - int(200, 400) * DAY),
      };
  }
}

/**
 * The six fleets of `FLEETS`: the demo (FLT-301), the isolation control
 * (FLT-302) and one per account state. Documents are generated with them so
 * statuses always agree.
 */
export function generateFleets(): FleetsBundle {
  return withSeed("fleets", () => {
    const nowMs = now();
    const fleets: FleetRecord[] = [];
    const documents: ComplianceDocument[] = [];

    for (const spec of FLEETS) {
      const demo = spec.slot === 0;
      const manager = demo
        ? DEMO_MANAGER
        : (() => {
            const { name } = personName();
            const [firstName = "Ana", ...rest] = name.split(" ");
            return { firstName, lastName: rest.join(" "), email: "" };
          })();
      const surname = faker.person.lastName();
      const legalName = demo
        ? DEMO_COMPANY.legalName
        : pick([
            `${surname} TVDE, Lda.`,
            `Frota ${surname}, Lda.`,
            `${surname} Mobilidade, Unipessoal Lda.`,
            `Transportes ${surname} & Filhos, Lda.`,
          ]);
      const commercialName = demo
        ? DEMO_COMPANY.commercialName
        : legalName.replace(/,? (Unipessoal )?Lda\.$/, "");
      const email =
        manager.email ||
        workEmail(
          `${manager.firstName} ${manager.lastName}`,
          `${slug(commercialName).slice(0, 18)}.pt`,
        );
      const createdMs =
        spec.status === "PENDING"
          ? nowMs - 1 * DAY
          : spec.status === "SUBMITTED"
            ? nowMs - 5 * DAY
            : spec.status === "REJECTED"
              ? nowMs - 9 * DAY
              : nowMs - int(300, 700) * DAY;

      // Documents: none yet while PENDING (stopped before step 6).
      const docs: ComplianceDocument[] = [];
      if (spec.status !== "PENDING") {
        FLEET_DOC_TYPES.forEach((type, k) => {
          const rejected =
            spec.status === "REJECTED" &&
            (type === "COMPANY_CERTIFICATE" || type === "TVDE_OPERATOR_LICENCE");
          const status: DocumentStatus = rejected
            ? "REJECTED"
            : spec.status === "SUBMITTED"
              ? "PENDING"
              : "APPROVED";
          const expiresMs =
            type === "COMPANY_CERTIFICATE"
              ? expiryFrom(nowMs, { minDays: 90, maxDays: 330 }) // a certidão permanente lasts a year
              : type === "TVDE_OPERATOR_LICENCE"
                ? rejected
                  ? nowMs - 12 * DAY
                  : expiryFrom(nowMs, { minDays: 400, maxDays: 1500 })
                : type === "ID_FRONT" || type === "ID_BACK"
                  ? expiryFrom(nowMs, { minDays: 500, maxDays: 3000 })
                  : undefined;
          docs.push(
            makeDocument({
              slot: spec.slot,
              fleetId: spec.id,
              ownerType: "FLEET",
              ownerId: spec.id,
              type,
              seq: k,
              submittedMs: createdMs + int(1, 30) * HOUR,
              expiresMs,
              status,
              rejectionReason: rejected ? pickReason(type) : undefined,
            }),
          );
        });
      }
      documents.push(...docs);

      const statusHistory: StatusChange<FleetAccountStatus>[] = [
        { status: "PENDING", at: iso(createdMs), by: spec.id },
      ];
      if (spec.status !== "PENDING")
        statusHistory.push({
          status: "SUBMITTED",
          at: iso(createdMs + int(1, 3) * DAY),
          by: spec.id,
        });
      if (spec.status === "APPROVED" || spec.status === "BLOCKED")
        statusHistory.push({
          status: "APPROVED",
          at: iso(createdMs + int(4, 9) * DAY),
          by: "DELIGO",
        });
      if (spec.status === "REJECTED")
        statusHistory.push({
          status: "REJECTED",
          at: iso(nowMs - 4 * DAY),
          by: "DELIGO",
          reason: "Documentos da empresa inválidos.",
        });
      const block =
        spec.status === "BLOCKED"
          ? {
              reason:
                "Conta bloqueada: 3 viaturas com inspeção caducada e faturação em atraso. Contacte o suporte DeliGo.",
              at: iso(nowMs - 3 * DAY),
            }
          : undefined;
      if (block)
        statusHistory.push({ status: "BLOCKED", at: block.at, by: "DELIGO", reason: block.reason });

      const spot = pick(SPOTS[spec.city]);
      const centre = CITY_CENTRE[spec.city];
      const signed = spec.status !== "PENDING";
      const signedMs = createdMs + int(1, 3) * DAY;

      fleets.push({
        id: spec.id,
        accountStatus: spec.status,
        onboarding: onboardingFor(
          spec,
          nowMs,
          docs.filter((d) => d.status === "REJECTED").map((d) => d.id),
        ),
        block,
        manager: {
          firstName: manager.firstName,
          lastName: manager.lastName,
          email,
          phone: mobile(),
          photoUrl: `https://i.pravatar.cc/150?u=${spec.id}`,
        },
        business: {
          legalName,
          commercialName,
          licenceNumber: `${digits(4)}-${digits(4)}-${digits(4)}`,
          nif: nif("5"),
          tvdeOperatorLicence: {
            number: `TVDE-OP-${new Date(createdMs).getUTCFullYear()}-${digits(5)}`,
            // Same date as the uploaded licence; a PENDING fleet hasn't uploaded it yet.
            expiresAt:
              docs.find((d) => d.type === "TVDE_OPERATOR_LICENCE")?.expiresAt ??
              iso(nowMs + 700 * DAY),
          },
        },
        location: {
          street: spot.address.split(",")[0] ?? spot.address,
          city: CITY_NAME[spec.city],
          district: DISTRICT[spec.city],
          postalCode: postalCode(spec.city),
          country: "Portugal",
          // Near the spot, not on it: an office, not a landmark.
          lat: Math.round((spot.lat + (centre.lat - spot.lat) * 0.05) * 1e6) / 1e6,
          lng: Math.round((spot.lng + (centre.lng - spot.lng) * 0.05) * 1e6) / 1e6,
        },
        bank: { holder: legalName, iban: iban(), bankName: pick(BANKS) },
        agreement: {
          id: agreementId(spec.slot),
          version: "2026.2",
          status: signed
            ? spec.status === "SUBMITTED"
              ? "PARTY_SIGNED"
              : spec.status === "REJECTED"
                ? "REJECTED"
                : "SIGNED"
            : "PENDING",
          signatureMethod: signed
            ? demo
              ? "DRAWN"
              : pick(["DRAWN", "UPLOADED"] as const)
            : undefined,
          signatoryType: signed ? "SELF" : undefined,
          signatory: signed
            ? { name: `${manager.firstName} ${manager.lastName}`, role: "Gerente" }
            : undefined,
          signedAt: signed ? iso(signedMs) : undefined,
          pdfUrl: "",
          needsResign: false,
        },
        lockedFields:
          spec.status === "APPROVED" || spec.status === "BLOCKED"
            ? ["legalName", "nif", "licenceNumber", "iban"]
            : [],
        pendingChanges: [],
        createdAt: iso(createdMs),
        statusHistory,
      });
    }
    return { fleets, documents };
  });
}
