import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useActiveBranch } from "@/components/branches/active-branch-provider";
import {
  useReadOnlySelect,
  type ActionMask,
} from "@/hooks/auth/useReadOnly";
import {
  fetchBooking,
  fetchLoanTargets,
  fetchLoans,
  fetchRentalsIn,
  fetchRentalsOut,
  searchExternalVehicles,
  fetchVehicleBookings,
} from "@/lib/api/vehicle-bookings";
import { queryKeys } from "@/shared/constants/query-keys";
import type {
  AnyBooking,
  BookingKind,
  BookingListFilters,
  LoanListFilters,
} from "@/types/vehicle-booking";

/** A vehicle's loan/rental timeline. */
export const useVehicleBookings = (
  vehicleId: string,
  filters: BookingListFilters,
) =>
  useQuery({
    queryKey: queryKeys.vehicles.bookings(vehicleId, filters),
    queryFn: () => fetchVehicleBookings(vehicleId, filters),
    placeholderData: keepPreviousData,
  });

/** Branches the vehicle could be lent to; fresh each time the dialog opens. */
export const useLoanTargets = (vehicleId: string, enabled: boolean) =>
  useQuery({
    queryKey: queryKeys.vehicles.loanTargets(vehicleId),
    queryFn: () => fetchLoanTargets(vehicleId),
    select: (data) => data.items,
    enabled,
    staleTime: 0,
  });

/** Loans the active branch lends (OUT) and/or borrows (IN). */
export const useLoans = (filters: LoanListFilters, enabled = true) => {
  const { branchId, isReady } = useActiveBranch();
  return useQuery({
    queryKey: queryKeys.vehicles.loans(branchId ?? "", filters),
    queryFn: () => fetchLoans(branchId as string, filters),
    enabled: enabled && isReady,
    placeholderData: keepPreviousData,
  });
};

/** Rentals-out booked by the active branch. */
export const useRentalsOut = (filters: BookingListFilters, enabled = true) => {
  const { branchId, isReady } = useActiveBranch();
  return useQuery({
    queryKey: queryKeys.vehicles.rentalsOut(branchId ?? "", filters),
    queryFn: () => fetchRentalsOut(branchId as string, filters),
    enabled: enabled && isReady,
    placeholderData: keepPreviousData,
  });
};

/** Rentals-in of the active branch. */
export const useRentalsIn = (filters: BookingListFilters, enabled = true) => {
  const { branchId, isReady } = useActiveBranch();
  return useQuery({
    queryKey: queryKeys.vehicles.rentalsIn(branchId ?? "", filters),
    queryFn: () => fetchRentalsIn(branchId as string, filters),
    enabled: enabled && isReady,
    placeholderData: keepPreviousData,
  });
};

/** Autocomplete for outside vehicles; pass an already-debounced search. */
export const useExternalVehicles = (search: string) => {
  const term = search.trim();
  return useQuery({
    queryKey: queryKeys.vehicles.external(term),
    queryFn: () => searchExternalVehicles(term),
    select: (data) => data.items,
    enabled: term.length >= 2,
    staleTime: 30_000,
  });
};

const maskBooking = (booking: AnyBooking, mask: ActionMask) => mask(booking);

/** One booking of any kind; disabled while `id` is null. */
export const useBooking = (kind: BookingKind, id: string | null) => {
  // Read-only (suspended): no handover / return / edit / cancel.
  const select = useReadOnlySelect(maskBooking);
  return useQuery({
    queryKey: queryKeys.vehicles.booking(kind, id ?? ""),
    queryFn: () => fetchBooking(kind, id as string),
    select,
    enabled: Boolean(id),
  });
};
