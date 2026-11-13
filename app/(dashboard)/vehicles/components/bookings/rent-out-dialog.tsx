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
import { useBookRentalOut } from "@/hooks/vehicles/useBookingMutations";
import {
  getApiErrorCode,
  getApiErrorMessage,
  isGloballyHandledError,
} from "@/lib/api/error-messages";
import type { Vehicle } from "@/types/vehicle";
import type {
  BookRentalOutInput,
  VehicleRentalOut,
} from "@/types/vehicle-booking";
import {
  PeriodFields,
  RateFields,
  checkPeriod,
  checkRate,
  defaultPeriod,
  periodShape,
  rateShape,
  toIso,
} from "./booking-fields";

const schema = z
  .object({
    renterName: z
      .string()
      .trim()
      .min(1, "Enter the renter's name")
      .max(120, "At most 120 characters"),
    renterPhone: z.string().trim().max(20, "At most 20 characters"),
    renterReference: z.string().trim().max(50, "At most 50 characters"),
    ...periodShape,
    ...rateShape,
    notes: z.string().trim().max(1000, "Notes must be at most 1000 characters"),
  })
  .superRefine((values, ctx) => {
    const add = (path: string, message: string) =>
      ctx.addIssue({ code: "custom", path: [path], message });
    checkPeriod(values, add);
    checkRate(values, add);
  });
type Form = z.infer<typeof schema>;

const CLOSING_CODES = new Set([
  "VEHICLE_HOME_BRANCH_ONLY",
  "VEHICLE_RETIRED",
  "VEHICLE_NOT_TENANT_OWNED",
  "VEHICLE_NOT_FOUND",
  "BRANCH_CLOSED",
]);

const toInput = (f: Form): BookRentalOutInput => {
  const input: BookRentalOutInput = {
    renterName: f.renterName,
    startsAt: toIso(f.startsAt),
    endsAt: toIso(f.endsAt),
    rateType: f.rateType,
  };
  if (f.renterPhone) input.renterPhone = f.renterPhone;
  if (f.renterReference) input.renterReference = f.renterReference;
  if (f.rateType !== "FREE") input.rateAmount = f.rateAmount;
  if (f.notes) input.notes = f.notes;
  return input;
};

const RentOutForm = ({
  vehicle,
  onDone,
  onBooked,
}: {
  vehicle: Vehicle;
  onDone: () => void;
  onBooked: (rental: VehicleRentalOut) => void;
}) => {
  const book = useBookRentalOut(vehicle.id);
  const {
    register,
    handleSubmit,
    setError,
    setValue,
    watch,
    formState: { errors },
  } = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: {
      renterName: "",
      renterPhone: "",
      renterReference: "",
      ...defaultPeriod(),
      rateAmount: "",
      notes: "",
    },
  });

  const onSubmit = handleSubmit(async (values) => {
    try {
      const rental = await book.mutateAsync(toInput(values));
      onDone();
      onBooked(rental as VehicleRentalOut);
    } catch (error) {
      const code = getApiErrorCode(error);
      const message = getApiErrorMessage(error) ?? "";
      switch (code) {
        case "INVALID_BOOKING_PERIOD":
        case "BOOKING_IN_PAST":
          setError("endsAt", { message });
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
      // VEHICLE_BOOKING_CONFLICT: the inline alert names the clashing period.
    }
  });

  const handled = new Set([
    "INVALID_BOOKING_PERIOD",
    "BOOKING_IN_PAST",
    "RATE_AMOUNT_REQUIRED",
    "INVALID_RATE",
    "INVALID_AMOUNT",
    ...CLOSING_CODES,
  ]);
  const code = getApiErrorCode(book.error);

  return (
    <form onSubmit={onSubmit} className="grid gap-5" noValidate>
      <div className="grid items-start gap-4 sm:grid-cols-2">
        <div className="grid gap-2 sm:col-span-2">
          <Label htmlFor="renter-name">Renter</Label>
          <Input
            id="renter-name"
            placeholder="e.g. Lanka Films (Pvt) Ltd"
            {...errorProps("renter-name-error", errors.renterName?.message)}
            {...register("renterName")}
          />
          <FieldError id="renter-name-error" message={errors.renterName?.message} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="renter-phone">Phone (optional)</Label>
          <Input
            id="renter-phone"
            type="tel"
            inputMode="tel"
            {...errorProps("renter-phone-error", errors.renterPhone?.message)}
            {...register("renterPhone")}
          />
          <FieldError id="renter-phone-error" message={errors.renterPhone?.message} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="renter-reference">NIC or company reg. (optional)</Label>
          <Input
            id="renter-reference"
            {...errorProps("renter-reference-error", errors.renterReference?.message)}
            {...register("renterReference")}
          />
          <FieldError
            id="renter-reference-error"
            message={errors.renterReference?.message}
          />
        </div>
      </div>
      <PeriodFields
        start={register("startsAt")}
        end={register("endsAt")}
        startError={errors.startsAt?.message}
        endError={errors.endsAt?.message}
      />
      <RateFields
        rateType={watch("rateType")}
        onRateTypeChange={(v) => setValue("rateType", v, { shouldValidate: true })}
        amount={register("rateAmount")}
        rateTypeError={errors.rateType?.message}
        amountError={errors.rateAmount?.message}
        startsAt={watch("startsAt")}
        endsAt={watch("endsAt")}
        amountValue={watch("rateAmount")}
      />
      <div className="grid gap-2">
        <Label htmlFor="rent-out-notes">Notes (optional)</Label>
        <Textarea
          id="rent-out-notes"
          rows={2}
          maxLength={1000}
          {...errorProps("rent-out-notes-error", errors.notes?.message)}
          {...register("notes")}
        />
        <FieldError id="rent-out-notes-error" message={errors.notes?.message} />
      </div>
      <FormErrorAlert error={handled.has(code ?? "") ? null : book.error} />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <SubmitButton pending={book.isPending}>Book rental</SubmitButton>
      </DialogFooter>
    </form>
  );
};

/** Rent one of the school's vehicles to an outside party. */
export const RentOutDialog = ({
  vehicle,
  open,
  onOpenChange,
  onBooked,
}: {
  vehicle: Vehicle;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onBooked: (rental: VehicleRentalOut) => void;
}) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>Rent out {vehicle.registrationNumber}</DialogTitle>
        <DialogDescription>
          While it&apos;s rented out, no branch can use it. No payments are
          taken here; the amounts are for your records.
        </DialogDescription>
      </DialogHeader>
      {open && (
        <RentOutForm
          key={vehicle.id}
          vehicle={vehicle}
          onDone={() => onOpenChange(false)}
          onBooked={onBooked}
        />
      )}
    </DialogContent>
  </Dialog>
);
