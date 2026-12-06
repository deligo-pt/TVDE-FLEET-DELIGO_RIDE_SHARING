import * as z from "zod/mini";

/**
 * Fleet validators (fleet_plan.md §G), shared by every form and by the
 * services (which validate again, like a backend). Plain functions first, so
 * services and scripts can use them without zod; zod refinements below.
 * Error messages are translation keys under `validation.*`.
 */

const digitsOnly = (v: string) => v.replace(/[\s.-]/g, "");

/** mod-11 check digit shared by NIF and NIPC. */
function mod11Ok(value: string) {
  if (!/^\d{9}$/.test(value)) return false;
  let sum = 0;
  for (let i = 0; i < 8; i++) sum += Number(value[i]) * (9 - i);
  const rest = sum % 11;
  return Number(value[8]) === (rest < 2 ? 0 : 11 - rest);
}

/** Personal NIF: starts 1, 2 or 3 (also 45 non-residents), valid check digit. */
export function isValidNif(value: string) {
  const v = digitsOnly(value);
  return /^(1|2|3|45)/.test(v) && mod11Ok(v);
}

/** Company NIPC: starts 5, 6, 8 or 9 (not 45), valid check digit. */
export function isValidNipc(value: string) {
  const v = digitsOnly(value);
  return /^[5689]/.test(v) && mod11Ok(v);
}

/** Portuguese IBAN: "PT50" + 21 digits, ISO 13616 mod-97 = 1. Spaces allowed. */
export function isValidPtIban(value: string) {
  const v = value.replace(/\s/g, "").toUpperCase();
  if (!/^PT\d{23}$/.test(v)) return false;
  const moved = v.slice(4) + v.slice(0, 4);
  const numeric = moved.replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55));
  let rest = 0;
  for (const ch of numeric) rest = (rest * 10 + Number(ch)) % 97;
  return rest === 1;
}

/** PT plates: AA-00-AA (2020+), 00-AA-00, 00-00-AA, AA-00-00. Dashes optional, any case. */
export function isValidPlate(value: string) {
  const v = value.toUpperCase().replace(/[\s-]/g, "");
  return /^([A-Z]{2}\d{2}[A-Z]{2}|\d{2}[A-Z]{2}\d{2}|\d{4}[A-Z]{2}|[A-Z]{2}\d{4})$/.test(v);
}

/** "AA00AA" / "aa 00 aa" → "AA-00-AA". */
export function formatPlate(value: string) {
  const v = value.toUpperCase().replace(/[\s-]/g, "");
  return v.length === 6 ? `${v.slice(0, 2)}-${v.slice(2, 4)}-${v.slice(4)}` : value.toUpperCase();
}

/** Postal code "0000-000". */
export const isValidPostalCode = (value: string) => /^\d{4}-\d{3}$/.test(value.trim());

/** Portuguese mobile: +351 then 91, 92, 93 or 96 and 7 digits. Spaces allowed; "+351" optional. */
export function isValidPtMobile(value: string) {
  const v = value.replace(/[\s()-]/g, "");
  return /^(\+351|00351)?9[1236]\d{7}$/.test(v);
}

/** "+351 912 345 678" → "+351912345678". */
export function normalizeMobile(value: string) {
  const v = value.replace(/[\s()-]/g, "").replace(/^00351/, "+351");
  return v.startsWith("+") ? v : `+351${v}`;
}

export const UPLOAD_TYPES = ["application/pdf", "image/jpeg", "image/png"] as const;
export const UPLOAD_EXTENSIONS = ".pdf,.jpg,.jpeg,.png";
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

/** PDF/JPG/PNG up to 10 MB. Returns an error key (`validation.*`) or null. */
export function validateUpload(file: {
  name: string;
  size: number;
  mimeType: string;
}): "fileType" | "fileSize" | "fileEmpty" | null {
  const typeOk =
    (UPLOAD_TYPES as readonly string[]).includes(file.mimeType) ||
    /\.(pdf|jpe?g|png)$/i.test(file.name);
  if (!typeOk) return "fileType";
  if (file.size <= 0) return "fileEmpty";
  if (file.size > MAX_UPLOAD_BYTES) return "fileSize";
  return null;
}

// zod/mini refinements for forms: `nif: zNif()`, `iban: zIban()`…
const refined = (check: (v: string) => boolean, key: string) =>
  z.string().check(z.trim(), z.minLength(1, "required"), z.refine(check, key));

export const zNif = () => refined(isValidNif, "nif");
export const zNipc = () => refined(isValidNipc, "nipc");
export const zIban = () => refined(isValidPtIban, "iban");
export const zPlate = () => refined(isValidPlate, "plate");
export const zPostalCode = () => refined(isValidPostalCode, "postalCode");
export const zMobile = () => refined(isValidPtMobile, "mobile");
