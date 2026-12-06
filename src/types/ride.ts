import type {
  Cents,
  DateRange,
  GeoPoint,
  ISODate,
  ListParams,
  Place,
  StatusChange,
} from "./common";
import type { RideCategory } from "./vehicle";

/** The admin's statuses (backend + requirements §9). No new ones (doc §7.5). */
export type RideStatus =
  | "SCHEDULED"
  | "REQUESTED"
  | "SEARCHING"
  | "ACCEPTED"
  | "DRIVER_ARRIVING"
  | "DRIVER_ARRIVED"
  | "IN_PROGRESS"
  | "COMPLETED"
  | "CANCELLED"
  | "EXPIRED"
  | "EMERGENCY";

/** Rides happening right now (live map, "ongoing" tab). */
export const ACTIVE_RIDE_STATUSES: readonly RideStatus[] = [
  "REQUESTED",
  "SEARCHING",
  "ACCEPTED",
  "DRIVER_ARRIVING",
  "DRIVER_ARRIVED",
  "IN_PROGRESS",
  "EMERGENCY",
];

export type PaymentMethod = "CARD" | "MB_WAY" | "APPLE_PAY" | "GOOGLE_PAY" | "WALLET" | "CASH";

export type CancellationReason =
  | "CUSTOMER_CHANGED_MIND"
  | "CUSTOMER_NO_SHOW"
  | "DRIVER_TOO_FAR"
  | "DRIVER_NO_SHOW"
  | "DRIVER_REQUESTED"
  | "VEHICLE_ISSUE"
  | "SAFETY_CONCERN"
  | "ADMIN_INTERVENTION";

/** All amounts in cents. `total` = lines + surge − discount + VAT. */
export type FareBreakdown = {
  base: Cents;
  distance: Cents;
  time: Cents;
  waiting: Cents;
  booking: Cents;
  /** Airport surcharge at pickup or drop-off. */
  zone: Cents;
  surge: Cents;
  discount: Cents;
  /** 0.06 = 6%, the PT rate for passenger transport. */
  vatRate: number;
  vat: Cents;
  total: Cents;
};

/** Customer data is minimised (doc §4, §11): first name and last initial only. */
export type RideCustomer = { firstName: string; lastInitial: string };

export type Ride = {
  id: string;
  fleetId: string;
  driverId: string;
  vehicleId: string;
  customer: RideCustomer;
  pickup: Place;
  dropoff: Place;
  bookedAt: ISODate;
  scheduledFor?: ISODate;
  startedAt?: ISODate;
  completedAt?: ISODate;
  rideType: RideCategory;
  estimatedFareCents: Cents;
  /** Charged fare — once completed (or the cancellation fee). */
  finalFareCents?: Cents;
  fareBreakdown: FareBreakdown;
  paymentMethod: PaymentMethod;
  /** DeliGo commission on the fare before VAT (completed rides; 0 otherwise). */
  commissionCents: Cents;
  /** Fare before VAT − commission: what the fleet earns (completed rides; 0 otherwise). */
  fleetEarningCents: Cents;
  status: RideStatus;
  timeline: StatusChange<RideStatus>[];
  cancellation?: {
    by: "CUSTOMER" | "DRIVER" | "ADMIN" | "SYSTEM";
    reason: CancellationReason;
    feeCents: Cents;
    at: ISODate;
  };
  distanceKm: number;
  durationMin: number;
  /** Driver's last reported position (active rides). */
  lastLocation?: GeoPoint & { at: ISODate };
  /** The customer's review of the driver, if any (full record in Reviews). */
  reviewId?: string;
  /** Week settlement that paid this ride (completed rides of closed weeks). */
  settlementId?: string;
};

export type RideListItem = Ride & { driverName: string; vehiclePlate: string; rating?: number };

export type RideListParams = ListParams &
  DateRange & {
    status?: RideStatus[];
    rideType?: RideCategory[];
    driverId?: string;
    vehicleId?: string;
    tab?: "ongoing" | "scheduled" | "completed" | "cancelled";
  };

export type RideTabCounts = {
  all: number;
  ongoing: number;
  scheduled: number;
  completed: number;
  cancelled: number;
};
