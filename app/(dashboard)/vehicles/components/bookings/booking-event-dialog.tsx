"use client";

import { z } from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { FieldError, errorProps } from "@/components/common/field-error";
import {
  FormErrorAlert,
  SubmitButton,
} from "@/components/common/form-feedback";
import {
  useHandoverBooking,
  useReturnBooking,
} from "@/hooks/vehicles/useBookingMutations";
import { useVehicle } from "@/hooks/vehicles/useVehicles";
import {
  getApiErrorCode,
  getApiErrorMessage,
  isGloballyHandledError,
} from "@/lib/api/error-messages";
import { toDateTimeLocal } from "@/lib/dates";
import { formatKm, formatLkr } from "@/lib/vehicles";
import { COST_PATTERN, MAX_ODOMETER_KM } from "@/shared/constants/vehicles";
import type {
  AnyBooking,
  BookingEventInput,
  BookingKind,
  ReturnEventInput,
} from "@/types/vehicle-booking";

export type BookingEvent = "handover" | "return";

// The backend allows up to 5 minutes of clock skew.
const SKEW_MS = 5 * 60 * 1000;

const schema = z.object({
  odometerKm: z
    .string()
    .trim()
    .min(1, "Enter the odometer reading")
    .regex(/^\d+$/, "Enter whole kilometres, e.g. 50500")
    .refine((v) => Number(v) <= MAX_ODOMETER_KM, "That reading is too high"),
  at: z
    .string()
    .min(1, "Enter the time")
    .refine((v) => !Number.isNaN(new Date(v).getTime()), "Enter a valid time")
    .refine(
      (v) => new Date(v).getTime() <= Date.now() + SKEW_MS,
      "This time can't be in the future",
    ),
  notes: z.string().trim().max(1000, "Notes must be at most 1000 characters"),
  finalAmount: z
    .string()
    .trim()
    .refine(
      (v) => v === "" || COST_PATTERN.test(v),
      "Enter an amount like 24000 or 24000.50",
    ),
});
type Form = z.infer<typeof schema>;

// The booking or vehicle changed; the hooks refetch.
const CLOSING_CODES = new Set([
  "BOOKING_ALREADY_HANDED_OVER",
  "BOOKING_NOT_HANDED_OVER",
  "BOOKING_CLOSED",
  "LOAN_NOT_FOUND",
  "RENTAL_OUT_NOT_FOUND",
  "RENTAL_IN_NOT_FOUND",
  "VEHICLE_NOT_FOUND",
  "VEHICLE_HOME_BRANCH_ONLY",
]);
const FIELD_CODES = new Set([
  "ODOMETER_DECREASE",
  "ODOMETER_OUT_OF_ORDER",
  "BOOKING_TIME_IN_FUTURE",
  "RETURN_BEFORE_HANDOVER",
  "INVALID_AMOUNT",
  "RENTAL_AMOUNT_TOO_LARGE",
]);

const EventForm = ({
  kind,
  booking,
  event,
  onDone,
}: {
  kind: BookingKind;
  booking: AnyBooking;
  event: BookingEvent;
  onDone: () => void;
}) => {
  const handover = useHandoverBooking(kind, booking.id);
  const giveBack = useReturnBooking(kind, booking.id);
  const mutation = event === "handover" ? handover : giveBack;
  // Current km as a hint (when the viewer can see the vehicle).
  const vehicle = useVehicle(event === "handover" ? booking.vehicle.id : null);
  const isRental = booking.type !== "INTERNAL_LOAN";
  const currentKm =
    event === "return"
      ? booking.handoverOdometerKm
      : (vehicle.data?.currentOdometerKm ?? null);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: {
      odometerKm: "",
      at: toDateTimeLocal(new Date()),
      notes: booking.notes ?? "",
      finalAmount: "",
    },
  });

  const onSubmit = handleSubmit(async (values) => {
    const input: BookingEventInput = {
      odometerKm: Number(values.odometerKm),
      at: new Date(values.at).toISOString(),
    };
    // Notes replace the booking's notes, so only send a change.
    if (values.notes !== (booking.notes ?? "")) {
      input.notes = values.notes || null;
    }
    try {
      if (event === "handover") {
        await handover.mutateAsync(input);
        toast.success(`${booking.vehicle.registrationNumber} handed over`);
      } else {
        const returned: ReturnEventInput = { ...input };
        if (isRental && values.finalAmount) {
          returned.finalAmount = values.finalAmount;
        }
        const result = await giveBack.mutateAsync(returned);
        const amount =
          "finalAmount" in result && result.finalAmount
            ? ` · ${formatLkr(result.finalAmount)}`
            : "";
        toast.success(
          `${booking.vehicle.registrationNumber} returned${
            result.distanceKm !== null ? ` · ${formatKm(result.distanceKm)}` : ""
          }${amount}`,
        );
      }
      onDone();
    } catch (error) {
      const code = getApiErrorCode(error);
      switch (code) {
        case "ODOMETER_DECREASE": {
          if (event === "return" && currentKm !== null) {
            // Booking readings can't be corrected yet: the handover km is the
            // floor for the return, so explain the workaround.
            setError("odometerKm", {
              message: `Can't be below the handover km (${formatKm(currentKm)}). If the handover km was wrong, enter at least ${formatKm(currentKm)}, note the real km in Notes, and correct the vehicle's odometer afterwards.${
                isRental ? " Override the final amount if needed." : ""
              }`,
            });
            return;
          }
          const base =
            currentKm !== null
              ? `Can't be below ${formatKm(currentKm)}.`
              : (getApiErrorMessage(error) ?? "");
          // A provider's vehicle may have had its meter replaced.
          const hint =
            booking.type === "RENTAL_IN" && event === "handover"
              ? " If the meter was replaced, record a correction on the vehicle first."
              : "";
          setError("odometerKm", { message: base + hint });
          return;
        }
        case "ODOMETER_OUT_OF_ORDER":
        case "BOOKING_TIME_IN_FUTURE":
        case "RETURN_BEFORE_HANDOVER":
          setError("at", { message: getApiErrorMessage(error) ?? "" });
          return;
        case "INVALID_AMOUNT":
        case "RENTAL_AMOUNT_TOO_LARGE":
          setError("finalAmount", { message: getApiErrorMessage(error) ?? "" });
          return;
      }
      if (code && CLOSING_CODES.has(code)) {
        toast.error(getApiErrorMessage(error));
        onDone();
      } else if (isGloballyHandledError(error)) {
        onDone();
      }
      // Others (not usable, in use, period ended, class): the inline alert.
    }
  });

  const code = getApiErrorCode(mutation.error);
  const alertError =
    code && (FIELD_CODES.has(code) || CLOSING_CODES.has(code))
      ? null
      : mutation.error;

  return (
    <form onSubmit={onSubmit} className="grid gap-5" noValidate>
      <div className="grid gap-2">
        <Label htmlFor="event-km">Odometer (km)</Label>
        <Input
          id="event-km"
          inputMode="numeric"
          autoComplete="off"
          {...errorProps("event-km-error", errors.odometerKm?.message)}
          aria-describedby={errors.odometerKm ? "event-km-error" : "event-km-hint"}
          {...register("odometerKm")}
        />
        <p id="event-km-hint" className="text-muted-foreground text-xs">
          {event === "return"
            ? `Handed over at ${formatKm(booking.handoverOdometerKm)}.`
            : `Current odometer: ${formatKm(currentKm)}.`}
        </p>
        <FieldError id="event-km-error" message={errors.odometerKm?.message} />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="event-at">
          {event === "handover" ? "Handed over at" : "Returned at"}
        </Label>
        <Input
          id="event-at"
          type="datetime-local"
          {...errorProps("event-at-error", errors.at?.message)}
          {...register("at")}
        />
        <FieldError id="event-at-error" message={errors.at?.message} />
      </div>
      {event === "return" && isRental && (
        <div className="grid gap-2">
          <Label htmlFor="event-final">Final amount (LKR, optional)</Label>
          <Input
            id="event-final"
            inputMode="decimal"
            {...errorProps("event-final-error", errors.finalAmount?.message)}
            aria-describedby={
              errors.finalAmount ? "event-final-error" : "event-final-hint"
            }
            {...register("finalAmount")}
          />
          <p id="event-final-hint" className="text-muted-foreground text-xs">
            Leave empty to use the rate for the actual period and distance.
            Enter it if the handover km was wrong.
            {"estimatedAmount" in booking &&
              booking.estimatedAmount &&
              ` Planned estimate: ${formatLkr(booking.estimatedAmount)}.`}
          </p>
          <FieldError id="event-final-error" message={errors.finalAmount?.message} />
        </div>
      )}
      <div className="grid gap-2">
        <Label htmlFor="event-notes">Notes</Label>
        <Textarea
          id="event-notes"
          rows={2}
          maxLength={1000}
          {...errorProps("event-notes-error", errors.notes?.message)}
          {...register("notes")}
        />
        <FieldError id="event-notes-error" message={errors.notes?.message} />
      </div>
      <FormErrorAlert error={alertError} />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <SubmitButton pending={mutation.isPending}>
          {event === "handover" ? "Hand over" : "Record return"}
        </SubmitButton>
      </DialogFooter>
    </form>
  );
};

/** Hand over (SCHEDULED → ACTIVE) or return (ACTIVE → COMPLETED). */
export const BookingEventDialog = ({
  kind,
  booking,
  event,
  onOpenChange,
}: {
  kind: BookingKind;
  booking: AnyBooking;
  /** Null while closed. */
  event: BookingEvent | null;
  onOpenChange: (open: boolean) => void;
}) => (
  <Dialog open={event !== null} onOpenChange={onOpenChange}>
    <DialogContent className="sm:max-w-md">
      <DialogHeader>
        <DialogTitle>
          {event === "return" ? "Record return" : "Hand over"}{" "}
          {booking.vehicle.registrationNumber}
        </DialogTitle>
        <DialogDescription>
          {event === "return"
            ? "Record the odometer when the vehicle comes back."
            : "Record the odometer as the vehicle leaves."}{" "}
          It&apos;s added to the vehicle&apos;s odometer history.
        </DialogDescription>
      </DialogHeader>
      {event && (
        <EventForm
          key={`${booking.id}-${event}`}
          kind={kind}
          booking={booking}
          event={event}
          onDone={() => onOpenChange(false)}
        />
      )}
    </DialogContent>
  </Dialog>
);
