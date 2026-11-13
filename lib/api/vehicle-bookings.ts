import { apiFetch } from "@/lib/api/client";
import type {
  AnyBooking,
  BookLoanInput,
  BookRentalInInput,
  BookRentalOutInput,
  BookingEventInput,
  BookingKind,
  BookingListFilters,
  ExternalVehicleSummary,
  LoanListFilters,
  LoanPage,
  LoanTarget,
  RentalInPage,
  RentalOutPage,
  ReturnEventInput,
  UpdateBookingInput,
  VehicleBookingPage,
  VehicleLoan,
  VehicleRentalIn,
  VehicleRentalOut,
} from "@/types/vehicle-booking";

// Loans, rentals-out and rentals-in share one URL shape for single bookings.
// Only the branch lists (and rental-in booking) are branch-scoped.

const json = (body: unknown) => JSON.stringify(body);

const BASE: Record<BookingKind, string> = {
  loan: "tenant/vehicle-loans",
  rentalOut: "tenant/vehicle-rentals-out",
  rentalIn: "tenant/vehicle-rentals-in",
};

const bookingPath = (kind: BookingKind, id: string, suffix = "") =>
  `${BASE[kind]}/${encodeURIComponent(id)}${suffix}`;

const vehiclePath = (vehicleId: string, suffix: string) =>
  `tenant/vehicles/${encodeURIComponent(vehicleId)}${suffix}`;

/** "status=…&page=…&pageSize=…" (+ extra); empty values omitted. */
export const bookingListQuery = (
  filters: BookingListFilters,
  extra: Record<string, string | null> = {},
) => {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(extra)) {
    if (value) params.set(key, value);
  }
  if (filters.status) params.set("status", filters.status);
  params.set("page", String(Math.max(1, filters.page)));
  params.set("pageSize", String(Math.min(Math.max(1, filters.pageSize), 100)));
  return params.toString();
};

// ── Per vehicle ─────────────────────────────────────────────────────────────

/** The vehicle's timeline (loans and rentals), newest start first. */
export const fetchVehicleBookings = (
  vehicleId: string,
  filters: BookingListFilters,
) =>
  apiFetch<VehicleBookingPage>(
    `${vehiclePath(vehicleId, "/bookings")}?${bookingListQuery(filters)}`,
  );

/** Every other ACTIVE branch, eligible first, with the reason otherwise. */
export const fetchLoanTargets = (vehicleId: string) =>
  apiFetch<{ items: LoanTarget[] }>(vehiclePath(vehicleId, "/loan-targets"));

export const bookLoan = (vehicleId: string, input: BookLoanInput) =>
  apiFetch<VehicleLoan>(vehiclePath(vehicleId, "/loans"), {
    method: "POST",
    body: json(input),
  });

export const bookRentalOut = (vehicleId: string, input: BookRentalOutInput) =>
  apiFetch<VehicleRentalOut>(vehiclePath(vehicleId, "/rentals-out"), {
    method: "POST",
    body: json(input),
  });

// ── Branch lists (X-Branch-Id) ──────────────────────────────────────────────

export const fetchLoans = (branchId: string, filters: LoanListFilters) =>
  apiFetch<LoanPage>(
    `tenant/vehicle-loans?${bookingListQuery(filters, { direction: filters.direction })}`,
    { branchId },
  );

export const fetchRentalsOut = (branchId: string, filters: BookingListFilters) =>
  apiFetch<RentalOutPage>(
    `tenant/vehicle-rentals-out?${bookingListQuery(filters)}`,
    { branchId },
  );

export const fetchRentalsIn = (branchId: string, filters: BookingListFilters) =>
  apiFetch<RentalInPage>(
    `tenant/vehicle-rentals-in?${bookingListQuery(filters)}`,
    { branchId },
  );

/** Rents an outside vehicle into `branchId` (the active branch). */
export const bookRentalIn = (branchId: string, input: BookRentalInInput) =>
  apiFetch<VehicleRentalIn>("tenant/vehicle-rentals-in", {
    method: "POST",
    body: json(input),
    branchId,
  });

/** Outside vehicles the school has rented before (≤ 20, by registration). */
export const searchExternalVehicles = (search: string) =>
  apiFetch<{ items: ExternalVehicleSummary[] }>(
    `tenant/vehicles/external?${new URLSearchParams({ search: search.trim().slice(0, 50) })}`,
  );

// ── Single bookings (any kind) ──────────────────────────────────────────────

export const fetchBooking = (kind: BookingKind, id: string) =>
  apiFetch<AnyBooking>(bookingPath(kind, id));

/** Changed fields only. */
export const updateBooking = (
  kind: BookingKind,
  id: string,
  patch: UpdateBookingInput,
) =>
  apiFetch<AnyBooking>(bookingPath(kind, id), {
    method: "PATCH",
    body: json(patch),
  });

export const handoverBooking = (
  kind: BookingKind,
  id: string,
  input: BookingEventInput,
) =>
  apiFetch<AnyBooking>(bookingPath(kind, id, "/handover"), {
    method: "POST",
    body: json(input),
  });

export const returnBooking = (
  kind: BookingKind,
  id: string,
  input: ReturnEventInput,
) =>
  apiFetch<AnyBooking>(bookingPath(kind, id, "/return"), {
    method: "POST",
    body: json(input),
  });

export const cancelBooking = (kind: BookingKind, id: string, reason?: string) =>
  apiFetch<AnyBooking>(bookingPath(kind, id, "/cancel"), {
    method: "POST",
    body: json(reason ? { reason } : {}),
  });
