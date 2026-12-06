/**
 * Shared shapes for every domain type (fleet_plan.md §D, same as the admin).
 *
 * - Money is integer **cents** (`Cents`), never float euros.
 * - Dates are **ISO strings in UTC** (`ISODate`), shown in Europe/Lisbon.
 * - IDs are readable and prefixed (`FLT-301`, `DRV-20411`, `RIDE-884102`, …).
 */

/** Integer euro cents. 1250 = €12.50. */
export type Cents = number;

/** ISO 8601 timestamp in UTC, e.g. "2026-10-19T08:30:00.000Z". */
export type ISODate = string;

/** User-facing text stored in both languages (notifications). */
export type Localized = { en: string; pt: string };

export type AppLanguage = "pt" | "en";

export type GeoPoint = { lat: number; lng: number };

export type City = "LISBOA" | "PORTO" | "FARO";

/** A place on a ride: a readable address plus coordinates for the map. */
export type Place = GeoPoint & { address: string; city: City };

/** A postal address (fleet head office, driver's home). */
export type Address = {
  street: string;
  city: string;
  /** Distrito — the food portal's "state". */
  district: string;
  /** "1000-123". */
  postalCode: string;
  country: string;
};

/** Server-style pagination — what every list service returns. */
export type Page<T> = { items: T[]; page: number; pageSize: number; total: number };

/**
 * The params every list service accepts. `sort` is `"<field>:asc|desc"`;
 * the allowed fields are listed per service.
 */
export type ListParams = {
  page: number;
  pageSize: number;
  q?: string;
  sort?: string;
};

export type DateRange = { from?: ISODate; to?: ISODate };

/** One status change in a record's history. */
export type StatusChange<S extends string = string> = {
  status: S;
  at: ISODate;
  /** `DELIGO`, `SYSTEM`, the fleet ID, or the driver ID that caused it. */
  by: string;
  reason?: string;
};

/** Validity of a licence, certificate or policy, derived from its expiry date. */
export type CredentialStatus = "VALID" | "EXPIRING_SOON" | "EXPIRED" | "MISSING";

/** Driver account (admin's names, doc §8). */
export type AccountStatus = "ACTIVE" | "SUSPENDED" | "DEACTIVATED";

/** Bank details as stored (masked on screen — `MaskedValue`, P4). */
export type BankDetails = { holder: string; iban: string; bankName: string };
