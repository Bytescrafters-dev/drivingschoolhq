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
import {
  useCorrectOdometer,
  useRecordOdometer,
} from "@/hooks/vehicles/useVehicleMutations";
import {
  getApiErrorCode,
  getApiErrorMessage,
  isGloballyHandledError,
} from "@/lib/api/error-messages";
import { toDateTimeLocal } from "@/lib/dates";
import { formatKm } from "@/lib/vehicles";
import { MAX_ODOMETER_KM } from "@/shared/constants/vehicles";
import type { Vehicle } from "@/types/vehicle";

export type OdometerVehicle = Pick<
  Vehicle,
  "id" | "registrationNumber" | "currentOdometerKm"
>;

const kilometres = z
  .string()
  .trim()
  .min(1, "Enter the odometer reading")
  .regex(/^\d+$/, "Enter whole kilometres, e.g. 45210")
  .refine((v) => Number(v) <= MAX_ODOMETER_KM, "That reading is too high");

// The backend allows up to 5 minutes of clock skew.
const SKEW_MS = 5 * 60 * 1000;

const recordSchema = z.object({
  readingKm: kilometres,
  recordedAt: z
    .string()
    .min(1, "Enter when it was read")
    .refine((v) => !Number.isNaN(new Date(v).getTime()), "Enter a valid date")
    .refine(
      (v) => new Date(v).getTime() <= Date.now() + SKEW_MS,
      "The reading can't be in the future",
    ),
  notes: z.string().trim().max(500, "Notes must be at most 500 characters"),
});

const correctSchema = z.object({
  readingKm: kilometres,
  notes: z
    .string()
    .trim()
    .min(1, "Give a reason for the correction")
    .max(500, "The reason must be at most 500 characters"),
});

// Errors that mean the dialog no longer applies (hooks refetch).
const CLOSING_CODES: Record<string, string> = {
  VEHICLE_RETIRED: "This vehicle is retired. Reactivate it first.",
  VEHICLE_NOT_FOUND: "Vehicle not found.",
  BRANCH_CLOSED: "Reopen the branch first.",
};

/** Toasts and closes for stale/global errors; true when handled. */
const closeOnStale = (error: unknown, onDone: () => void) => {
  const code = getApiErrorCode(error);
  if (code && CLOSING_CODES[code]) {
    toast.error(CLOSING_CODES[code]);
    onDone();
    return true;
  }
  if (isGloballyHandledError(error)) {
    onDone();
    return true;
  }
  return false;
};

const RecordForm = ({
  vehicle,
  onDone,
  onCorrectInstead,
}: {
  vehicle: OdometerVehicle;
  onDone: () => void;
  onCorrectInstead: () => void;
}) => {
  const record = useRecordOdometer(vehicle.id);
  const [decreased, setDecreased] = useState(false);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<z.infer<typeof recordSchema>>({
    resolver: zodResolver(recordSchema),
    defaultValues: {
      readingKm: "",
      recordedAt: toDateTimeLocal(new Date()),
      notes: "",
    },
  });

  const onSubmit = handleSubmit(async (values) => {
    setDecreased(false);
    try {
      await record.mutateAsync({
        readingKm: Number(values.readingKm),
        recordedAt: new Date(values.recordedAt).toISOString(),
        ...(values.notes ? { notes: values.notes } : {}),
      });
      toast.success("Odometer reading recorded");
      onDone();
    } catch (error) {
      const code = getApiErrorCode(error);
      if (code === "ODOMETER_DECREASE") {
        setDecreased(true);
        setError("readingKm", {
          message: `Current is ${formatKm(vehicle.currentOdometerKm)}. Use Correct reading if it was wrong.`,
        });
      } else if (code === "ODOMETER_OUT_OF_ORDER" || code === "ODOMETER_IN_FUTURE") {
        setError("recordedAt", { message: getApiErrorMessage(error) ?? "" });
      } else {
        closeOnStale(error, onDone);
      }
    }
  });

  const code = getApiErrorCode(record.error);
  const alertError = [
    "ODOMETER_DECREASE",
    "ODOMETER_OUT_OF_ORDER",
    "ODOMETER_IN_FUTURE",
    ...Object.keys(CLOSING_CODES),
  ].includes(code ?? "")
    ? null
    : record.error;

  return (
    <form onSubmit={onSubmit} className="grid gap-5" noValidate>
      <div className="grid gap-2">
        <Label htmlFor="odometer-km">Reading (km)</Label>
        <Input
          id="odometer-km"
          inputMode="numeric"
          autoComplete="off"
          {...errorProps("odometer-km-error", errors.readingKm?.message)}
          {...register("readingKm")}
        />
        <FieldError id="odometer-km-error" message={errors.readingKm?.message} />
        {decreased && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="justify-self-start"
            onClick={onCorrectInstead}
          >
            Correct reading instead
          </Button>
        )}
      </div>
      <div className="grid gap-2">
        <Label htmlFor="odometer-at">Recorded at</Label>
        <Input
          id="odometer-at"
          type="datetime-local"
          {...errorProps("odometer-at-error", errors.recordedAt?.message)}
          {...register("recordedAt")}
        />
        <FieldError
          id="odometer-at-error"
          message={errors.recordedAt?.message}
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="odometer-notes">Notes (optional)</Label>
        <Textarea
          id="odometer-notes"
          rows={2}
          maxLength={500}
          {...errorProps("odometer-notes-error", errors.notes?.message)}
          {...register("notes")}
        />
        <FieldError id="odometer-notes-error" message={errors.notes?.message} />
      </div>
      <FormErrorAlert error={alertError} />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <SubmitButton pending={record.isPending}>Record reading</SubmitButton>
      </DialogFooter>
    </form>
  );
};

const CorrectForm = ({
  vehicle,
  onDone,
}: {
  vehicle: OdometerVehicle;
  onDone: () => void;
}) => {
  const correct = useCorrectOdometer(vehicle.id);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<z.infer<typeof correctSchema>>({
    resolver: zodResolver(correctSchema),
    defaultValues: { readingKm: "", notes: "" },
  });

  const onSubmit = handleSubmit(async (values) => {
    try {
      await correct.mutateAsync({
        readingKm: Number(values.readingKm),
        notes: values.notes,
      });
      toast.success("Odometer corrected");
      onDone();
    } catch (error) {
      closeOnStale(error, onDone);
    }
  });

  const alertError = Object.keys(CLOSING_CODES).includes(
    getApiErrorCode(correct.error) ?? "",
  )
    ? null
    : correct.error;

  return (
    <form onSubmit={onSubmit} className="grid gap-5" noValidate>
      <p className="text-sm">
        Current reading:{" "}
        <span className="font-medium">
          {formatKm(vehicle.currentOdometerKm)}
        </span>
      </p>
      <div className="grid gap-2">
        <Label htmlFor="correction-km">Correct reading (km)</Label>
        <Input
          id="correction-km"
          inputMode="numeric"
          autoComplete="off"
          {...errorProps("correction-km-error", errors.readingKm?.message)}
          {...register("readingKm")}
        />
        <FieldError
          id="correction-km-error"
          message={errors.readingKm?.message}
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="correction-notes">Reason</Label>
        <Textarea
          id="correction-notes"
          rows={3}
          maxLength={500}
          placeholder="e.g. Previous reading had a typo (45,210 not 452,100)"
          {...errorProps("correction-notes-error", errors.notes?.message)}
          {...register("notes")}
        />
        <FieldError
          id="correction-notes-error"
          message={errors.notes?.message}
        />
      </div>
      <FormErrorAlert error={alertError} />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <SubmitButton pending={correct.isPending}>Save correction</SubmitButton>
      </DialogFooter>
    </form>
  );
};

export type OdometerDialogMode = "record" | "correct";

/** Record a new reading, or correct a wrong one (kept in history). */
export const OdometerDialog = ({
  vehicle,
  mode,
  onModeChange,
}: {
  vehicle: OdometerVehicle | null;
  /** Null while closed. */
  mode: OdometerDialogMode | null;
  onModeChange: (mode: OdometerDialogMode | null) => void;
}) => {
  const open = Boolean(vehicle && mode);
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onModeChange(null)}>
      <DialogContent className="sm:max-w-md">
        {vehicle && mode && (
          <>
            <DialogHeader>
              <DialogTitle>
                {mode === "record" ? "Record odometer reading" : "Correct odometer reading"}
              </DialogTitle>
              <DialogDescription>
                {mode === "record"
                  ? `${vehicle.registrationNumber}. Readings only go up.`
                  : `${vehicle.registrationNumber}. Use this only to fix a wrong reading. The correction is kept in the history.`}
              </DialogDescription>
            </DialogHeader>
            {/* Keyed so each open (and each switch) starts fresh. */}
            {mode === "record" ? (
              <RecordForm
                key={`${vehicle.id}-record`}
                vehicle={vehicle}
                onDone={() => onModeChange(null)}
                onCorrectInstead={() => onModeChange("correct")}
              />
            ) : (
              <CorrectForm
                key={`${vehicle.id}-correct`}
                vehicle={vehicle}
                onDone={() => onModeChange(null)}
              />
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
};
