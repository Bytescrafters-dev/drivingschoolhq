import type {
  BookingKind,
  BookingStatus,
  BookingType,
  LoanTarget,
  RateType,
} from "@/types/vehicle-booking";

export const BOOKING_STATUSES: BookingStatus[] = [
  "SCHEDULED",
  "ACTIVE",
  "COMPLETED",
  "CANCELLED",
];

export const BOOKING_STATUS_LABELS: Record<BookingStatus, string> = {
  SCHEDULED: "Scheduled",
  ACTIVE: "Active",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
};

export const BOOKING_TYPE_LABELS: Record<BookingType, string> = {
  INTERNAL_LOAN: "Loan",
  RENTAL_OUT: "Rental out",
  RENTAL_IN: "Rental in",
};

export const BOOKING_KIND_OF_TYPE: Record<BookingType, BookingKind> = {
  INTERNAL_LOAN: "loan",
  RENTAL_OUT: "rentalOut",
  RENTAL_IN: "rentalIn",
};

export const RATE_TYPES: RateType[] = [
  "FREE",
  "FLAT",
  "PER_HOUR",
  "PER_DAY",
  "PER_KM",
];

export const RATE_TYPE_LABELS: Record<RateType, string> = {
  FREE: "Free",
  FLAT: "Flat",
  PER_HOUR: "Per hour",
  PER_DAY: "Per day",
  PER_KM: "Per km",
};

export const LOAN_TARGET_REASONS: Record<
  NonNullable<LoanTarget["blocker"]>,
  string
> = {
  BRANCH_PROFILE_INCOMPLETE: "No branch licence yet",
  VEHICLE_CLASS_NOT_OFFERED: "Doesn't offer this class",
};
