"use client";

import { useState } from "react";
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
import { useUpdateBooking } from "@/hooks/vehicles/useBookingMutations";
import {
  getApiErrorCode,
  getApiErrorMessage,
  isGloballyHandledError,
} from "@/lib/api/error-messages";
import { toDateTimeLocal } from "@/lib/dates";
import type {
  AnyBooking,
  BookingKind,
  RateType,
} from "@/types/vehicle-booking";
import {
  PeriodFields,
  RateFields,
  checkPeriod,
  checkRate,
  periodShape,
  rateShape,
  toIso,
} from "./booking-fields";

const schema = z
  .object({
    ...periodShape,
    ...rateShape,
    rateType: rateShape.rateType.optional(),
    /** Renter (rentals-out) or provider (rentals-in) name. */
    party: z.string().trim().max(120, "At most 120 characters"),
    /** Renter phone or provider contact. */
    contact: z.string().trim().max(100, "At most 100 characters"),
    reference: z.string().trim().max(50, "At most 50 characters"),
    notes: z.string().trim().max(1000, "Notes must be at most 1000 characters"),
    isRental: z.boolean(),
  })
  .superRefine((values, ctx) => {
    const add = (path: string, message: string) =>
      ctx.addIssue({ code: "custom", path: [path], message });
    checkPeriod(values, add);
    if (values.isRental) {
      if (!values.party) add("party", "Enter the name");
      checkRate(values, add);
    }
  });
type Form = z.infer<typeof schema>;

const toForm = (b: AnyBooking): Form => {
  const base = {
    startsAt: toDateTimeLocal(new Date(b.startsAt)),
    endsAt: toDateTimeLocal(new Date(b.endsAt)),
    notes: b.notes ?? "",
    rateAmount: "",
    rateType: undefined as RateType | undefined,
    party: "",
    contact: "",
    reference: "",
    isRental: b.type !== "INTERNAL_LOAN",
  };
  if (b.type === "RENTAL_OUT") {
    return {
      ...base,
      rateType: b.rateType,
      rateAmount: b.rateType === "FREE" ? "" : b.rateAmount,
      party: b.renter.name,
      contact: b.renter.phone ?? "",
      reference: b.renter.reference ?? "",
    };
  }
  if (b.type === "RENTAL_IN") {
    return {
      ...base,
      rateType: b.rateType,
      rateAmount: b.rateType === "FREE" ? "" : b.rateAmount,
      party: b.provider.name,
      contact: b.provider.contact ?? "",
    };
  }
  return base;
};

/** Changed fields only, in the shape each booking kind accepts. */
const toPatch = (
  booking: AnyBooking,
  f: Form,
  initial: Form,
): Record<string, unknown> => {
  const patch: Record<string, unknown> = {};
  if (f.startsAt !== initial.startsAt) patch.startsAt = toIso(f.startsAt);
  if (f.endsAt !== initial.endsAt) patch.endsAt = toIso(f.endsAt);
  if (f.notes !== initial.notes) patch.notes = f.notes || null;
  if (booking.type === "INTERNAL_LOAN") return patch;

  if (f.rateType !== initial.rateType) patch.rateType = f.rateType;
  if (f.rateType !== "FREE" && f.rateAmount !== initial.rateAmount) {
    patch.rateAmount = f.rateAmount;
  }
  if (booking.type === "RENTAL_OUT") {
    if (f.party !== initial.party) patch.renterName = f.party;
    if (f.contact !== initial.contact) patch.renterPhone = f.contact || null;
    if (f.reference !== initial.reference) {
      patch.renterReference = f.reference || null;
    }
  } else {
    if (f.party !== initial.party) patch.provider = f.party;
    if (f.contact !== initial.contact) patch.providerContact = f.contact || null;
  }
  return patch;
};

// The booking changed meanwhile; the hooks refetch.
const CLOSING_CODES = new Set([
  "BOOKING_CLOSED",
  "LOAN_NOT_FOUND",
  "RENTAL_OUT_NOT_FOUND",
  "RENTAL_IN_NOT_FOUND",
  "VEHICLE_HOME_BRANCH_ONLY",
]);

const EditForm = ({
  kind,
  booking,
  onDone,
}: {
  kind: BookingKind;
  booking: AnyBooking;
  onDone: () => void;
}) => {
  const update = useUpdateBooking(kind, booking.id);
  const [initial] = useState(() => toForm(booking));
  const startLocked = booking.status === "ACTIVE";
  const isRental = booking.type !== "INTERNAL_LOAN";
  const {
    register,
    handleSubmit,
    setError,
    setValue,
    watch,
    formState: { errors },
  } = useForm<Form>({ resolver: zodResolver(schema), defaultValues: initial });

  const onSubmit = handleSubmit(async (values) => {
    const patch = toPatch(booking, values, initial);
    if (Object.keys(patch).length === 0) {
      onDone();
      return;
    }
    try {
      await update.mutateAsync(patch);
      toast.success("Booking updated");
      onDone();
    } catch (error) {
      const code = getApiErrorCode(error);
      const message = getApiErrorMessage(error) ?? "";
      switch (code) {
        case "INVALID_BOOKING_PERIOD":
        case "BOOKING_IN_PAST":
          setError("endsAt", { message });
          return;
        case "BOOKING_ALREADY_HANDED_OVER":
          setError("startsAt", { message });
          return;
        case "RATE_AMOUNT_REQUIRED":
        case "INVALID_RATE":
        case "INVALID_AMOUNT":
          setError("rateAmount", { message });
          return;
      }
      if (code && CLOSING_CODES.has(code)) {
        toast.error(message);
        onDone();
      } else if (isGloballyHandledError(error)) {
        onDone();
      }
      // VEHICLE_BOOKING_CONFLICT etc.: the inline alert (backend message).
    }
  });

  const handled = [
    "INVALID_BOOKING_PERIOD",
    "BOOKING_IN_PAST",
    "BOOKING_ALREADY_HANDED_OVER",
    "RATE_AMOUNT_REQUIRED",
    "INVALID_RATE",
    "INVALID_AMOUNT",
    ...CLOSING_CODES,
  ];
  const code = getApiErrorCode(update.error);

  return (
    <form onSubmit={onSubmit} className="grid gap-5" noValidate>
      {isRental && (
        <div className="grid items-start gap-4 sm:grid-cols-2">
          <div className="grid gap-2">
            <Label htmlFor="edit-party">
              {booking.type === "RENTAL_OUT" ? "Renter" : "Provider"}
            </Label>
            <Input
              id="edit-party"
              {...errorProps("edit-party-error", errors.party?.message)}
              {...register("party")}
            />
            <FieldError id="edit-party-error" message={errors.party?.message} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="edit-contact">
              {booking.type === "RENTAL_OUT" ? "Phone" : "Contact"} (optional)
            </Label>
            <Input
              id="edit-contact"
              {...errorProps("edit-contact-error", errors.contact?.message)}
              {...register("contact")}
            />
            <FieldError id="edit-contact-error" message={errors.contact?.message} />
          </div>
          {booking.type === "RENTAL_OUT" && (
            <div className="grid gap-2 sm:col-span-2">
              <Label htmlFor="edit-reference">
                NIC or company registration (optional)
              </Label>
              <Input
                id="edit-reference"
                {...errorProps("edit-reference-error", errors.reference?.message)}
                {...register("reference")}
              />
              <FieldError
                id="edit-reference-error"
                message={errors.reference?.message}
              />
            </div>
          )}
        </div>
      )}

      <PeriodFields
        start={register("startsAt")}
        end={register("endsAt")}
        startError={errors.startsAt?.message}
        endError={errors.endsAt?.message}
        startLocked={startLocked}
      />

      {isRental && (
        <RateFields
          rateType={watch("rateType")}
          onRateTypeChange={(v) =>
            setValue("rateType", v, { shouldValidate: true })
          }
          amount={register("rateAmount")}
          rateTypeError={errors.rateType?.message}
          amountError={errors.rateAmount?.message}
          startsAt={watch("startsAt")}
          endsAt={watch("endsAt")}
          amountValue={watch("rateAmount")}
        />
      )}

      <div className="grid gap-2">
        <Label htmlFor="edit-notes">Notes</Label>
        <Textarea
          id="edit-notes"
          rows={2}
          maxLength={1000}
          {...errorProps("edit-notes-error", errors.notes?.message)}
          {...register("notes")}
        />
        <FieldError id="edit-notes-error" message={errors.notes?.message} />
      </div>

      <FormErrorAlert
        error={handled.includes(code ?? "") ? null : update.error}
      />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <SubmitButton pending={update.isPending}>Save changes</SubmitButton>
      </DialogFooter>
    </form>
  );
};

export const EditBookingDialog = ({
  kind,
  booking,
  open,
  onOpenChange,
}: {
  kind: BookingKind;
  booking: AnyBooking;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>Edit booking</DialogTitle>
        <DialogDescription>
          {booking.vehicle.registrationNumber}. Only the fields you change are
          saved.
        </DialogDescription>
      </DialogHeader>
      {open && (
        <EditForm
          key={booking.id}
          kind={kind}
          booking={booking}
          onDone={() => onOpenChange(false)}
        />
      )}
    </DialogContent>
  </Dialog>
);
