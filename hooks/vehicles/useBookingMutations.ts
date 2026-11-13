import {
  useMutation,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { useActiveBranch } from "@/components/branches/active-branch-provider";
import type { ApiError } from "@/lib/api/client";
import { getApiErrorCode } from "@/lib/api/error-messages";
import {
  bookLoan,
  bookRentalIn,
  bookRentalOut,
  cancelBooking,
  handoverBooking,
  returnBooking,
  updateBooking,
} from "@/lib/api/vehicle-bookings";
import { queryKeys } from "@/shared/constants/query-keys";
import type {
  AnyBooking,
  BookLoanInput,
  BookRentalInInput,
  BookRentalOutInput,
  BookingEventInput,
  BookingKind,
  ReturnEventInput,
  UpdateBookingInput,
} from "@/types/vehicle-booking";

const KIND_OF: Record<AnyBooking["type"], BookingKind> = {
  INTERNAL_LOAN: "loan",
  RENTAL_OUT: "rentalOut",
  RENTAL_IN: "rentalIn",
};

/**
 * A booking change affects the vehicle (usage, readiness, odometer), the
 * fleet lists of two branches and the booking lists, so everything under
 * `vehicles` refetches. Returned so `mutateAsync` resolves after it.
 */
const applyBooking = (queryClient: QueryClient, booking: AnyBooking) => {
  queryClient.setQueryData(
    queryKeys.vehicles.booking(KIND_OF[booking.type], booking.id),
    booking,
  );
  return queryClient.invalidateQueries({ queryKey: queryKeys.vehicles.all });
};

// Our view of the booking, vehicle or branches is out of date.
const STALE_CODES = new Set([
  // Saved by someone else at the same moment: refetch so a retry is fresh.
  "CONCURRENT_UPDATE",
  "BOOKING_ALREADY_HANDED_OVER",
  "BOOKING_NOT_HANDED_OVER",
  "BOOKING_CLOSED",
  "LOAN_NOT_FOUND",
  "RENTAL_OUT_NOT_FOUND",
  "RENTAL_IN_NOT_FOUND",
  "VEHICLE_NOT_FOUND",
  "VEHICLE_HOME_BRANCH_ONLY",
  "VEHICLE_RETIRED",
  "VEHICLE_NOT_TENANT_OWNED",
  "RENTAL_IN_NOT_OPEN",
  "BRANCH_CLOSED",
  "BRANCH_NOT_FOUND",
  "BRANCH_PROFILE_INCOMPLETE",
  "VEHICLE_CLASS_NOT_OFFERED",
]);

const refetchIfStale = (queryClient: QueryClient, error: ApiError) => {
  const code = getApiErrorCode(error);
  if (code && STALE_CODES.has(code)) {
    void queryClient.invalidateQueries({ queryKey: queryKeys.vehicles.all });
  }
};

const useBookingMutation = <TVariables>(
  mutationFn: (variables: TVariables) => Promise<AnyBooking>,
) => {
  const queryClient = useQueryClient();
  return useMutation<AnyBooking, ApiError, TVariables>({
    mutationFn,
    onSuccess: (booking) => applyBooking(queryClient, booking),
    onError: (error) => refetchIfStale(queryClient, error),
  });
};

export const useBookLoan = (vehicleId: string) =>
  useBookingMutation((input: BookLoanInput) => bookLoan(vehicleId, input));

export const useBookRentalOut = (vehicleId: string) =>
  useBookingMutation((input: BookRentalOutInput) =>
    bookRentalOut(vehicleId, input),
  );

/** Rents an outside vehicle into the tab's active branch. */
export const useBookRentalIn = () => {
  const { branchId } = useActiveBranch();
  return useBookingMutation((input: BookRentalInInput) =>
    bookRentalIn(branchId as string, input),
  );
};

export const useUpdateBooking = (kind: BookingKind, id: string) =>
  useBookingMutation((patch: UpdateBookingInput) =>
    updateBooking(kind, id, patch),
  );

export const useHandoverBooking = (kind: BookingKind, id: string) =>
  useBookingMutation((input: BookingEventInput) =>
    handoverBooking(kind, id, input),
  );

export const useReturnBooking = (kind: BookingKind, id: string) =>
  useBookingMutation((input: ReturnEventInput) =>
    returnBooking(kind, id, input),
  );

export const useCancelBooking = (kind: BookingKind, id: string) =>
  useBookingMutation((reason: string | undefined) =>
    cancelBooking(kind, id, reason),
  );
