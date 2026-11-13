"use client";

import { z } from "zod";
import { Controller, useForm } from "react-hook-form";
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
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { FieldError, errorProps } from "@/components/common/field-error";
import {
  FormErrorAlert,
  SubmitButton,
} from "@/components/common/form-feedback";
import { useBookLoan } from "@/hooks/vehicles/useBookingMutations";
import { useLoanTargets } from "@/hooks/vehicles/useVehicleBookings";
import {
  getApiErrorCode,
  getApiErrorMessage,
  isGloballyHandledError,
} from "@/lib/api/error-messages";
import { cn } from "@/lib/utils";
import { LOAN_TARGET_REASONS } from "@/shared/constants/bookings";
import type { Vehicle } from "@/types/vehicle";
import type { LoanTarget, VehicleLoan } from "@/types/vehicle-booking";
import {
  PeriodFields,
  checkPeriod,
  defaultPeriod,
  periodShape,
  toIso,
} from "./booking-fields";

const schema = z
  .object({
    branchId: z.string().min(1, "Choose the borrowing branch"),
    ...periodShape,
    notes: z.string().trim().max(1000, "Notes must be at most 1000 characters"),
  })
  .superRefine((values, ctx) =>
    checkPeriod(values, (path, message) =>
      ctx.addIssue({ code: "custom", path: [path], message }),
    ),
  );
type Form = z.infer<typeof schema>;

// The vehicle can't be lent from here (the button shouldn't have shown).
const CLOSING_CODES = new Set([
  "VEHICLE_HOME_BRANCH_ONLY",
  "VEHICLE_RETIRED",
  "VEHICLE_NOT_TENANT_OWNED",
  "VEHICLE_NOT_FOUND",
]);

const reasonFor = (target: LoanTarget, classCode: string) =>
  target.blocker === "VEHICLE_CLASS_NOT_OFFERED"
    ? `Doesn't offer class ${classCode}`
    : target.blocker
      ? LOAN_TARGET_REASONS[target.blocker]
      : null;

const LendForm = ({
  vehicle,
  onDone,
  onBooked,
}: {
  vehicle: Vehicle;
  onDone: () => void;
  onBooked: (loan: VehicleLoan) => void;
}) => {
  const targets = useLoanTargets(vehicle.id, true);
  const book = useBookLoan(vehicle.id);
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: { branchId: "", ...defaultPeriod(), notes: "" },
  });

  // Loading the targets can itself say "not from here".
  const targetsCode = getApiErrorCode(targets.error);
  if (targetsCode && CLOSING_CODES.has(targetsCode)) {
    return (
      <div className="grid gap-3 text-sm">
        <p>{getApiErrorMessage(targets.error)}</p>
        <DialogFooter>
          <Button variant="outline" onClick={onDone}>
            Close
          </Button>
        </DialogFooter>
      </div>
    );
  }

  const onSubmit = handleSubmit(async (values) => {
    try {
      const loan = await book.mutateAsync({
        branchId: values.branchId,
        startsAt: toIso(values.startsAt),
        endsAt: toIso(values.endsAt),
        ...(values.notes ? { notes: values.notes } : {}),
      });
      onDone();
      onBooked(loan as VehicleLoan);
    } catch (error) {
      const code = getApiErrorCode(error);
      const message = getApiErrorMessage(error) ?? "";
      switch (code) {
        case "BRANCH_PROFILE_INCOMPLETE":
        case "VEHICLE_CLASS_NOT_OFFERED":
        case "BRANCH_CLOSED":
        case "BRANCH_NOT_FOUND":
        case "LOAN_TO_HOME_BRANCH":
          // A branch changed since the list loaded.
          void targets.refetch();
          setError("branchId", { message });
          return;
        case "INVALID_BOOKING_PERIOD":
        case "BOOKING_IN_PAST":
          setError("endsAt", { message });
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
    "BRANCH_PROFILE_INCOMPLETE",
    "VEHICLE_CLASS_NOT_OFFERED",
    "BRANCH_CLOSED",
    "BRANCH_NOT_FOUND",
    "LOAN_TO_HOME_BRANCH",
    "INVALID_BOOKING_PERIOD",
    "BOOKING_IN_PAST",
    ...CLOSING_CODES,
  ]);
  const code = getApiErrorCode(book.error);

  let picker;
  if (targets.isPending) {
    picker = (
      <div className="grid gap-2" aria-busy="true">
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} className="h-12 w-full" />
        ))}
        <span className="sr-only">Loading branches</span>
      </div>
    );
  } else if (targets.isError) {
    picker = (
      <div className="flex items-center gap-3 text-sm">
        <span className="text-muted-foreground">Couldn&apos;t load branches.</span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => targets.refetch()}
          disabled={targets.isFetching}
        >
          Retry
        </Button>
      </div>
    );
  } else if (targets.data.length === 0) {
    picker = (
      <p className="text-muted-foreground rounded-lg border border-dashed p-6 text-center text-sm">
        There&apos;s no other open branch to lend it to.
      </p>
    );
  } else {
    picker = (
      <Controller
        control={control}
        name="branchId"
        render={({ field }) => (
          <RadioGroup
            value={field.value}
            onValueChange={field.onChange}
            aria-label="Borrowing branch"
            className="max-h-64 gap-2 overflow-y-auto"
            {...errorProps("lend-branch-error", errors.branchId?.message)}
          >
            {targets.data.map((t) => {
              const reason = reasonFor(t, vehicle.vehicleClass.code);
              return (
                <Label
                  key={t.id}
                  htmlFor={`lend-${t.id}`}
                  className={cn(
                    "flex items-start gap-3 rounded-lg border p-3 font-normal",
                    t.canBorrow
                      ? "has-data-[state=checked]:border-primary has-data-[state=checked]:bg-primary/5 cursor-pointer"
                      : "cursor-not-allowed opacity-60",
                  )}
                >
                  <RadioGroupItem
                    id={`lend-${t.id}`}
                    value={t.id}
                    disabled={!t.canBorrow}
                    className="mt-0.5"
                  />
                  <span className="grid gap-0.5">
                    <span className="font-medium">{t.name}</span>
                    {reason && (
                      <span className="text-muted-foreground text-xs">{reason}</span>
                    )}
                  </span>
                </Label>
              );
            })}
          </RadioGroup>
        )}
      />
    );
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-5" noValidate>
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-sm font-medium">Lend to</legend>
        {picker}
        <FieldError id="lend-branch-error" message={errors.branchId?.message} />
      </fieldset>
      <PeriodFields
        start={register("startsAt")}
        end={register("endsAt")}
        startError={errors.startsAt?.message}
        endError={errors.endsAt?.message}
      />
      <div className="grid gap-2">
        <Label htmlFor="lend-notes">Notes (optional)</Label>
        <Textarea
          id="lend-notes"
          rows={2}
          maxLength={1000}
          {...errorProps("lend-notes-error", errors.notes?.message)}
          {...register("notes")}
        />
        <FieldError id="lend-notes-error" message={errors.notes?.message} />
      </div>
      <FormErrorAlert error={handled.has(code ?? "") ? null : book.error} />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <SubmitButton pending={book.isPending}>Book loan</SubmitButton>
      </DialogFooter>
    </form>
  );
};

/** Book a loan of the vehicle to another branch of the school. */
export const LendVehicleDialog = ({
  vehicle,
  open,
  onOpenChange,
  onBooked,
}: {
  vehicle: Vehicle;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onBooked: (loan: VehicleLoan) => void;
}) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>Lend {vehicle.registrationNumber} to a branch</DialogTitle>
        <DialogDescription>
          The vehicle stays registered to {vehicle.homeBranch?.name ?? "its branch"}.
          The borrowing branch must offer class {vehicle.vehicleClass.code}.
        </DialogDescription>
      </DialogHeader>
      {open && (
        <LendForm
          key={vehicle.id}
          vehicle={vehicle}
          onDone={() => onOpenChange(false)}
          onBooked={onBooked}
        />
      )}
    </DialogContent>
  </Dialog>
);
