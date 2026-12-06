import type {
  ComplianceDocument,
  DocumentOwnerType,
  DocumentStatus,
  DocumentType,
} from "@/types/document";
import { DAY, HOUR, iso } from "../clock";
import { documentId } from "../ids";
import { chance, int, pick } from "../seed";

/** File names DeliGo would receive (Portuguese, like the admin's). */
const FILE_LABEL: Record<DocumentType, string> = {
  DRIVING_LICENCE: "carta-conducao",
  TVDE_CERTIFICATE: "certificado-tvde",
  ID_CARD: "cartao-cidadao",
  RESIDENCE_PERMIT: "autorizacao-residencia",
  CRIMINAL_RECORD: "registo-criminal",
  NIF_PROOF: "comprovativo-nif",
  IBAN_PROOF: "comprovativo-iban",
  INSURANCE: "apolice-seguro",
  INSPECTION: "ficha-inspecao-ipo",
  VEHICLE_REGISTRATION: "dua",
  COMPANY_CERTIFICATE: "certidao-permanente",
  MANAGER_PHOTO: "fotografia-gestor",
  ID_FRONT: "documento-identificacao-frente",
  ID_BACK: "documento-identificacao-verso",
  PROOF_OF_ADDRESS: "comprovativo-morada",
  TVDE_OPERATOR_LICENCE: "licenca-operador-tvde",
};

/** Scans and photos are images; certificates and proofs arrive as PDFs. */
const PDF_TYPES: readonly DocumentType[] = [
  "CRIMINAL_RECORD",
  "NIF_PROOF",
  "IBAN_PROOF",
  "INSURANCE",
  "INSPECTION",
  "COMPANY_CERTIFICATE",
  "PROOF_OF_ADDRESS",
  "TVDE_OPERATOR_LICENCE",
];

/** DeliGo's reasons, in Portuguese as the admin writes them. */
export const REJECTION_REASONS: Record<DocumentType, readonly string[]> = {
  DRIVING_LICENCE: ["Imagem ilegível — verso da carta em falta.", "Carta de condução caducada."],
  TVDE_CERTIFICATE: ["Certificado TVDE não corresponde ao titular.", "Certificado caducado."],
  ID_CARD: ["Cartão de Cidadão com fotografia desfocada.", "Documento caducado."],
  RESIDENCE_PERMIT: ["Autorização de residência caducada.", "Falta o verso do documento."],
  CRIMINAL_RECORD: ["Registo criminal com mais de 3 meses.", "Registo criminal ilegível."],
  NIF_PROOF: ["Nome no comprovativo não coincide com o perfil."],
  IBAN_PROOF: ["IBAN não pertence ao titular da conta.", "Comprovativo sem carimbo do banco."],
  INSURANCE: ["Apólice não cobre transporte de passageiros (TVDE).", "Seguro caducado."],
  INSPECTION: ["Ficha de inspeção com resultado reprovado.", "Inspeção caducada."],
  VEHICLE_REGISTRATION: ["Matrícula no DUA não coincide com o veículo."],
  COMPANY_CERTIFICATE: [
    "Certidão permanente sem CAE de transporte de passageiros.",
    "Código de acesso inválido.",
  ],
  MANAGER_PHOTO: ["Fotografia desfocada."],
  ID_FRONT: ["Documento de identificação ilegível."],
  ID_BACK: ["Falta o verso do documento de identificação."],
  PROOF_OF_ADDRESS: ["Comprovativo com mais de 3 meses."],
  TVDE_OPERATOR_LICENCE: [
    "Licença de operador TVDE caducada.",
    "Número de licença não encontrado no IMT.",
  ],
};

export const pickReason = (type: DocumentType) => pick(REJECTION_REASONS[type]);

type DocInput = {
  slot: number;
  fleetId: string;
  ownerType: DocumentOwnerType;
  ownerId: string;
  type: DocumentType;
  /** Position inside the owner type's range for this fleet. */
  seq: number;
  submittedMs: number;
  expiresMs?: number;
  status: DocumentStatus;
  rejectionReason?: string;
};

export function makeDocument(input: DocInput): ComplianceDocument {
  const id = documentId(input.slot, input.ownerType, input.seq);
  const pdf = PDF_TYPES.includes(input.type);
  const history: ComplianceDocument["history"] = [
    { status: "SUBMITTED", at: iso(input.submittedMs), by: input.fleetId },
  ];
  if (input.status !== "PENDING") {
    history.push({
      // An expired document was approved before it ran out.
      status: input.status === "EXPIRED" ? "APPROVED" : input.status,
      at: iso(input.submittedMs + int(2, 72) * HOUR),
      by: "DELIGO",
      reason: input.rejectionReason,
    });
  }
  return {
    id,
    ownerType: input.ownerType,
    ownerId: input.ownerId,
    fleetId: input.fleetId,
    type: input.type,
    fileKind: pdf ? "pdf" : "image",
    fileName: `${FILE_LABEL[input.type]}-${input.ownerId.toLowerCase()}.${pdf ? "pdf" : "jpg"}`,
    // Placeholder scan (no real uploads); PDFs show an icon instead.
    fileUrl: pdf ? "" : `https://picsum.photos/seed/${id}/800/560`,
    submittedAt: iso(input.submittedMs),
    expiresAt: input.expiresMs === undefined ? undefined : iso(input.expiresMs),
    status: input.status,
    rejectionReason: input.rejectionReason,
    history,
  };
}

/** Expiry months to years ahead, with an optional share already close. */
export function expiryFrom(
  nowMs: number,
  opts: { minDays: number; maxDays: number; soonShare?: number },
) {
  if (opts.soonShare && chance(opts.soonShare)) return nowMs + int(31, 60) * DAY;
  return nowMs + int(opts.minDays, opts.maxDays) * DAY;
}
