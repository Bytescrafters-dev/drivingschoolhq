import type { PaginatedResponse } from "@/types/pagination";
import type { TransmissionType } from "@/types/vehicle";

export type BookingStatus = "SCHEDULED" | "ACTIVE" | "COMPLETED" | "CANCELLED";
export type BookingType = "INTERNAL_LOAN" | "RENTAL_OUT" | "RENTAL_IN";
export type RateType = "FREE" | "FLAT" | "PER_HOUR" | "PER_DAY" | "PER_KM";
/** API resource for a booking: loans, rentals-out or rentals-in. */
export type BookingKind = "loan" | "rentalOut" | "rentalIn";

export type Person = { id: string; fullName: string };
export type BranchRef = {
  id: string;
  name: string;
  status: "ACTIVE" | "CLOSED";
};

/** Timeline entry (vehicle bookings, `Vehicle.usage` / `nextBooking`). */
export type VehicleBooking = {
  id: string;
  type: BookingType;
  status: BookingStatus;
  /** Planned period, ISO date-times. */
  startsAt: string;
  endsAt: string;
  handedOverAt: string | null;
  returnedAt: string | null;
  cancelledAt: string | null;
  /** The borrowing/renting branch. */
  branch: { id: string; name: string } | null;
  /** Rentals-out only. */
  renterName: string | null;
  /** ACTIVE past `endsAt`. */
  overdue: boolean;
  /** SCHEDULED past `startsAt`. */
  handoverLate: boolean;
};

export type BookingRecord = {
  id: string;
  vehicle: {
    id: string;
    registrationNumber: string;
    make: string;
    model: string;
    vehicleClass: { code: string; name: string };
  };
  status: BookingStatus;
  startsAt: string;
  endsAt: string;
  handedOverAt: string | null;
  handoverOdometerKm: number | null;
  returnedAt: string | null;
  returnOdometerKm: number | null;
  /** Once returned. */
  distanceKm: number | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  notes: string | null;
  overdue: boolean;
  handoverLate: boolean;
  createdBy: Person;
  handedOverBy: Person | null;
  returnedBy: Person | null;
  cancelledBy: Person | null;
  /** Edit / cancel. */
  canManage: boolean;
  /** Handover / return. */
  canOperate: boolean;
  createdAt: string;
  updatedAt: string;
};

/** Amount fields shared by rentals (LKR strings, e.g. "12000.00"). */
export type RentalPricing = {
  rateType: RateType;
  rateAmount: string;
  /** Null for PER_KM. */
  estimatedAmount: string | null;
  /** Set on return (may be overridden). */
  finalAmount: string | null;
  /** What the rate gave, once returned. */
  computedFinalAmount: string | null;
};

export type VehicleLoan = BookingRecord & {
  type: "INTERNAL_LOAN";
  lenderBranch: BranchRef;
  borrowerBranch: BranchRef;
};

export type VehicleRentalOut = BookingRecord &
  RentalPricing & {
    type: "RENTAL_OUT";
    homeBranch: BranchRef;
    renter: { name: string; phone: string | null; reference: string | null };
  };

export type VehicleRentalIn = BookingRecord &
  RentalPricing & {
    type: "RENTAL_IN";
    branch: BranchRef;
    provider: { name: string; contact: string | null };
  };

export type AnyBooking = VehicleLoan | VehicleRentalOut | VehicleRentalIn;

export type BookLoanInput = {
  branchId: string;
  startsAt: string;
  endsAt: string;
  notes?: string;
};

export type UpdateLoanInput = Partial<{
  startsAt: string;
  endsAt: string;
  notes: string | null;
}>;

export type BookRentalOutInput = {
  renterName: string;
  renterPhone?: string;
  renterReference?: string;
  startsAt: string;
  endsAt: string;
  rateType: RateType;
  rateAmount?: string;
  notes?: string;
};

export type UpdateRentalOutInput = Partial<{
  renterName: string;
  renterPhone: string | null;
  renterReference: string | null;
  startsAt: string;
  endsAt: string;
  rateType: RateType;
  rateAmount: string | null;
  notes: string | null;
}>;

export type BookRentalInInput = {
  vehicle: {
    registrationNumber: string;
    vehicleClass: string;
    make: string;
    model: string;
    year?: number;
    transmission?: TransmissionType;
    hasDualControls?: boolean;
  };
  provider: string;
  providerContact?: string;
  startsAt: string;
  endsAt: string;
  rateType: RateType;
  rateAmount?: string;
  notes?: string;
};

export type UpdateRentalInInput = Partial<{
  provider: string;
  providerContact: string | null;
  startsAt: string;
  endsAt: string;
  rateType: RateType;
  rateAmount: string | null;
  notes: string | null;
}>;

export type UpdateBookingInput =
  | UpdateLoanInput
  | UpdateRentalOutInput
  | UpdateRentalInInput;

export type BookingEventInput = {
  odometerKm: number;
  /** ISO; defaults to now; not in the future. */
  at?: string;
  /** Replaces the booking's notes when sent. */
  notes?: string | null;
};

/** Rentals may override the computed amount on return. */
export type ReturnEventInput = BookingEventInput & { finalAmount?: string };

export type BookingListFilters = {
  status: BookingStatus | null;
  page: number;
  pageSize: number;
};

export type LoanDirection = "IN" | "OUT";
export type LoanListFilters = BookingListFilters & {
  direction: LoanDirection | null;
};

export type VehicleBookingPage = PaginatedResponse<VehicleBooking>;
export type LoanPage = PaginatedResponse<VehicleLoan>;
export type RentalOutPage = PaginatedResponse<VehicleRentalOut>;
export type RentalInPage = PaginatedResponse<VehicleRentalIn>;

/** Another ACTIVE branch the vehicle could be lent to. */
export type LoanTarget = {
  id: string;
  name: string;
  canBorrow: boolean;
  blocker: null | "BRANCH_PROFILE_INCOMPLETE" | "VEHICLE_CLASS_NOT_OFFERED";
};

export type ExternalVehicleSummary = {
  id: string;
  registrationNumber: string;
  vehicleClass: { code: string; name: string };
  make: string;
  model: string;
  year: number | null;
  transmission: TransmissionType | null;
  hasDualControls: boolean;
  currentOdometerKm: number | null;
};
