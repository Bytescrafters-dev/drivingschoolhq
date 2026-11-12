"use client";

import { useState } from "react";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { FieldError, errorProps } from "@/components/common/field-error";
import {
  FormErrorAlert,
  SubmitButton,
} from "@/components/common/form-feedback";
import {
  useRecordMaintenance,
  useUpdateMaintenance,
} from "@/hooks/vehicles/useVehicleMutations";
import {
  getApiErrorCode,
  getApiErrorMessage,
  isGloballyHandledError,
} from "@/lib/api/error-messages";
import {
  formatDateTime,
  isValidCalendarDate,
  toDateTimeLocal,
} from "@/lib/dates";
import { formatKm } from "@/lib/vehicles";
import {
  COST_PATTERN,
  MAINTENANCE_TYPES,
  MAINTENANCE_TYPE_LABELS,
  MAX_ODOMETER_KM,
} from "@/shared/constants/vehicles";
import type {
  CreateMaintenanceInput,
  MaintenanceRecord,
  MaintenanceType,
  UpdateMaintenanceInput,
  Vehicle,
} from "@/types/vehicle";

// The backend allows up to 5 minutes of clock skew.
const SKEW_MS = 5 * 60 * 1000;

const isKm = (v: string) => /^\d+$/.test(v) && Number(v) <= MAX_ODOMETER_KM;

/** Local calendar date ("YYYY-MM-DD") of an ISO or datetime-local value. */
const localDay = (value: string) => toDateTimeLocal(new Date(value)).slice(0, 10);

type SchemaContext =
  | { mode: "create" }
  | { mode: "edit"; performedAt: string; odometerKm: number | null };

const buildSchema = (ctx: SchemaContext) =>
  z
    .object({
      maintenanceType: z.enum(MAINTENANCE_TYPES as [MaintenanceType], {
        message: "Choose a type",
      }),
      description: z
        .string()
        .trim()
        .min(1, "Describe the work done")
        .max(1000, "Description must be at most 1000 characters"),
      performedAt: z.string(),
      odometerKm: z
        .string()
        .trim()
        .refine((v) => v === "" || isKm(v), "Enter whole kilometres, e.g. 54700"),
      serviceProvider: z
        .string()
        .trim()
        .max(100, "Provider must be at most 100 characters"),
      cost: z
        .string()
        .trim()
        .refine(
          (v) => v === "" || COST_PATTERN.test(v),
          "Enter an amount like 15000 or 15000.50",
        ),
      nextServiceDate: z
        .string()
        .refine((v) => v === "" || isValidCalendarDate(v), "Enter a valid date"),
      nextServiceOdometerKm: z
        .string()
        .trim()
        .refine((v) => v === "" || isKm(v), "Enter whole kilometres"),
      notes: z.string().trim().max(1000, "Notes must be at most 1000 characters"),
    })
    .superRefine((values, issue) => {
      const add = (path: string, message: string) =>
        issue.addIssue({ code: "custom", path: [path], message });

      // Date and km are fixed after creation; take them from the record.
      let performedAt = values.performedAt;
      let km = values.odometerKm ? Number(values.odometerKm) : null;
      if (ctx.mode === "create") {
        const time = new Date(performedAt).getTime();
        if (!performedAt || Number.isNaN(time)) {
          add("performedAt", "Enter when the work was done");
          return;
        }
        if (time > Date.now() + SKEW_MS) {
          add("performedAt", "Maintenance can't be dated in the future");
        }
      } else {
        performedAt = ctx.performedAt;
        km = ctx.odometerKm;
      }

      if (
        values.nextServiceDate &&
        isValidCalendarDate(values.nextServiceDate) &&
        values.nextServiceDate <= localDay(performedAt)
      ) {
        add("nextServiceDate", "Must be after the maintenance date");
      }
      if (
        values.nextServiceOdometerKm &&
        km !== null &&
        Number(values.nextServiceOdometerKm) <= km
      ) {
        add("nextServiceOdometerKm", `Must be above ${formatKm(km)}`);
      }
    });
type Form = z.infer<ReturnType<typeof buildSchema>>;

const recordToForm = (r: MaintenanceRecord): Form => ({
  maintenanceType: r.maintenanceType,
  description: r.description,
  performedAt: "",
  odometerKm: "",
  serviceProvider: r.serviceProvider ?? "",
  cost: r.cost ?? "",
  nextServiceDate: r.nextServiceDate ?? "",
  nextServiceOdometerKm:
    r.nextServiceOdometerKm === null ? "" : String(r.nextServiceOdometerKm),
  notes: r.notes ?? "",
});

/** Create payload: empty optional fields are omitted. */
const toCreateInput = (f: Form): CreateMaintenanceInput => {
  const input: CreateMaintenanceInput = {
    maintenanceType: f.maintenanceType,
    description: f.description,
    performedAt: new Date(f.performedAt).toISOString(),
  };
  if (f.odometerKm) input.odometerKm = Number(f.odometerKm);
  if (f.serviceProvider) input.serviceProvider = f.serviceProvider;
  if (f.cost) input.cost = f.cost;
  if (f.nextServiceDate) input.nextServiceDate = f.nextServiceDate;
  if (f.nextServiceOdometerKm) {
    input.nextServiceOdometerKm = Number(f.nextServiceOdometerKm);
  }
  if (f.notes) input.notes = f.notes;
  return input;
};

/** Edit payload: changed fields only; cleared optional fields become null. */
const toUpdateInput = (f: Form, initial: Form): UpdateMaintenanceInput => {
  const patch: UpdateMaintenanceInput = {};
  if (f.maintenanceType !== initial.maintenanceType) {
    patch.maintenanceType = f.maintenanceType;
  }
  if (f.description !== initial.description) patch.description = f.description;
  if (f.serviceProvider !== initial.serviceProvider) {
    patch.serviceProvider = f.serviceProvider || null;
  }
  if (f.cost !== initial.cost) patch.cost = f.cost || null;
  if (f.nextServiceDate !== initial.nextServiceDate) {
    patch.nextServiceDate = f.nextServiceDate || null;
  }
  if (f.nextServiceOdometerKm !== initial.nextServiceOdometerKm) {
    patch.nextServiceOdometerKm = f.nextServiceOdometerKm
      ? Number(f.nextServiceOdometerKm)
      : null;
  }
  if (f.notes !== initial.notes) patch.notes = f.notes || null;
  return patch;
};

// The dialog no longer applies; the hooks refetch.
const CLOSING_CODES: Record<string, string> = {
  VEHICLE_RETIRED: "This vehicle is retired. Its maintenance is read-only.",
  BRANCH_CLOSED: "Reopen the branch first.",
  VEHICLE_NOT_FOUND: "Vehicle not found.",
  MAINTENANCE_RECORD_NOT_FOUND:
    "This maintenance record changed. The history has been reloaded.",
};

const FIELD_CODES = [
  "MAINTENANCE_IN_FUTURE",
  "INVALID_NEXT_SERVICE",
  "INVALID_DATE",
  "INVALID_AMOUNT",
  "ODOMETER_DECREASE",
];

export type MaintenanceVehicle = Pick<
  Vehicle,
  "id" | "registrationNumber" | "currentOdometerKm" | "status"
>;

export type MaintenanceDialogState =
  | { kind: "create"; presetType?: MaintenanceType }
  | { kind: "edit"; record: MaintenanceRecord };

type FormProps = {
  vehicle: MaintenanceVehicle;
  state: MaintenanceDialogState;
  onDone: () => void;
  onCorrectOdometer: () => void;
  /** Offered after recording on an ACTIVE vehicle (never automatic). */
  onMarkInMaintenance: () => void;
};

const MaintenanceForm = ({
  vehicle,
  state,
  onDone,
  onCorrectOdometer,
  onMarkInMaintenance,
}: FormProps) => {
  const record = state.kind === "edit" ? state.record : null;
  const create = useRecordMaintenance(vehicle.id);
  const update = useUpdateMaintenance(vehicle.id);
  const mutation = record ? update : create;
  const [decreased, setDecreased] = useState(false);

  const [schema] = useState(() =>
    buildSchema(
      record
        ? {
            mode: "edit",
            performedAt: record.performedAt,
            odometerKm: record.odometerKm,
          }
        : { mode: "create" },
    ),
  );
  // Edit: the record's values, used to send changed fields only.
  const [initial] = useState<Form | null>(() =>
    record ? recordToForm(record) : null,
  );
  const createDefaults: Partial<Form> = {
    maintenanceType:
      state.kind === "create" ? state.presetType : undefined,
    description: "",
    performedAt: toDateTimeLocal(new Date()),
    odometerKm: "",
    serviceProvider: "",
    cost: "",
    nextServiceDate: "",
    nextServiceOdometerKm: "",
    notes: "",
  };

  const {
    register,
    control,
    handleSubmit,
    setError,
    getValues,
    formState: { errors },
  } = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: initial ?? createDefaults,
  });

  const onError = (error: unknown) => {
    const code = getApiErrorCode(error);
    const message = getApiErrorMessage(error) ?? "";
    switch (code) {
      case "MAINTENANCE_IN_FUTURE":
        setError("performedAt", { message });
        return;
      case "INVALID_NEXT_SERVICE":
        setError(
          getValues("nextServiceDate")
            ? "nextServiceDate"
            : "nextServiceOdometerKm",
          { message },
        );
        return;
      case "INVALID_DATE":
        setError("nextServiceDate", { message: "Enter a valid date" });
        return;
      case "INVALID_AMOUNT":
        setError("cost", { message });
        return;
      case "ODOMETER_DECREASE":
        setDecreased(true);
        setError("odometerKm", {
          message: `Current is ${formatKm(vehicle.currentOdometerKm)}. Use Correct reading if the odometer was wrong.`,
        });
        return;
    }
    if (code && CLOSING_CODES[code]) {
      toast.error(CLOSING_CODES[code]);
      onDone();
    } else if (isGloballyHandledError(error)) {
      onDone();
    }
    // Anything else: the inline alert.
  };

  const onSubmit = handleSubmit(async (values) => {
    setDecreased(false);
    try {
      if (record && initial) {
        const patch = toUpdateInput(values, initial);
        if (Object.keys(patch).length > 0) {
          await update.mutateAsync({ recordId: record.id, patch });
          toast.success("Maintenance updated");
        }
        onDone();
        return;
      }
      const response = await create.mutateAsync(toCreateInput(values));
      onDone();
      const offerStatus = response.vehicle.status === "ACTIVE";
      toast.success("Maintenance recorded", {
        action: offerStatus
          ? { label: "Mark as in maintenance", onClick: onMarkInMaintenance }
          : undefined,
      });
      if (values.odometerKm && !response.odometerRecorded) {
        toast.info(
          "Kept on this record only — it was dated before the latest odometer reading.",
        );
      }
    } catch (error) {
      onError(error);
    }
  });

  const code = getApiErrorCode(mutation.error);
  const alertError = [...FIELD_CODES, ...Object.keys(CLOSING_CODES)].includes(
    code ?? "",
  )
    ? null
    : mutation.error;

  return (
    <form onSubmit={onSubmit} className="grid gap-5" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid content-start gap-2">
          <Label htmlFor="maint-type">Type</Label>
          <Controller
            control={control}
            name="maintenanceType"
            render={({ field }) => (
              <Select value={field.value ?? ""} onValueChange={field.onChange}>
                <SelectTrigger
                  id="maint-type"
                  className="w-full"
                  onBlur={field.onBlur}
                  {...errorProps("maint-type-error", errors.maintenanceType?.message)}
                >
                  <SelectValue placeholder="Choose a type" />
                </SelectTrigger>
                <SelectContent>
                  {MAINTENANCE_TYPES.map((t) => (
                    <SelectItem key={t} value={t}>
                      {MAINTENANCE_TYPE_LABELS[t]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
          <FieldError
            id="maint-type-error"
            message={errors.maintenanceType?.message}
          />
        </div>
        {record ? (
          <div className="grid content-start gap-2">
            <span className="text-sm leading-none font-medium">Performed at</span>
            <p className="text-sm">{formatDateTime(record.performedAt)}</p>
          </div>
        ) : (
          <div className="grid content-start gap-2">
            <Label htmlFor="maint-at">Performed at</Label>
            <Input
              id="maint-at"
              type="datetime-local"
              {...errorProps("maint-at-error", errors.performedAt?.message)}
              {...register("performedAt")}
            />
            <FieldError id="maint-at-error" message={errors.performedAt?.message} />
          </div>
        )}
      </div>

      <div className="grid gap-2">
        <Label htmlFor="maint-description">Description</Label>
        <Textarea
          id="maint-description"
          rows={3}
          maxLength={1000}
          placeholder="e.g. Engine oil and filter change, brake pads replaced"
          {...errorProps("maint-description-error", errors.description?.message)}
          {...register("description")}
        />
        <FieldError
          id="maint-description-error"
          message={errors.description?.message}
        />
      </div>

      <div className="grid items-start gap-4 sm:grid-cols-3">
        {record ? (
          <div className="grid gap-2">
            <span className="text-sm leading-none font-medium">Odometer</span>
            <p className="text-sm tabular-nums">{formatKm(record.odometerKm)}</p>
          </div>
        ) : (
          <div className="grid gap-2">
            <Label htmlFor="maint-km">Odometer (km, optional)</Label>
            <Input
              id="maint-km"
              inputMode="numeric"
              autoComplete="off"
              {...errorProps("maint-km-error", errors.odometerKm?.message)}
              aria-describedby={
                errors.odometerKm ? "maint-km-error" : "maint-km-hint"
              }
              {...register("odometerKm")}
            />
            <p id="maint-km-hint" className="text-muted-foreground text-xs">
              Current odometer: {formatKm(vehicle.currentOdometerKm)}
            </p>
            <FieldError id="maint-km-error" message={errors.odometerKm?.message} />
            {decreased && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="justify-self-start"
                onClick={() => {
                  onDone();
                  onCorrectOdometer();
                }}
              >
                Correct reading
              </Button>
            )}
          </div>
        )}
        <div className="grid gap-2">
          <Label htmlFor="maint-provider">Provider (optional)</Label>
          <Input
            id="maint-provider"
            {...errorProps("maint-provider-error", errors.serviceProvider?.message)}
            {...register("serviceProvider")}
          />
          <FieldError
            id="maint-provider-error"
            message={errors.serviceProvider?.message}
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="maint-cost">Cost (LKR, optional)</Label>
          <Input
            id="maint-cost"
            inputMode="decimal"
            placeholder="15000.00"
            {...errorProps("maint-cost-error", errors.cost?.message)}
            {...register("cost")}
          />
          <FieldError id="maint-cost-error" message={errors.cost?.message} />
        </div>
      </div>

      {record && (
        <p className="text-muted-foreground text-xs">
          The date and odometer can&apos;t change. Fix a wrong km with Correct
          reading on the Odometer card.
        </p>
      )}

      <fieldset className="grid gap-3 rounded-lg border p-3">
        <legend className="px-1 text-sm font-medium">
          Next service (optional)
        </legend>
        <div className="grid items-start gap-4 sm:grid-cols-2">
          <div className="grid gap-2">
            <Label htmlFor="maint-next-date">Date</Label>
            <Input
              id="maint-next-date"
              type="date"
              {...errorProps("maint-next-date-error", errors.nextServiceDate?.message)}
              {...register("nextServiceDate")}
            />
            <FieldError
              id="maint-next-date-error"
              message={errors.nextServiceDate?.message}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="maint-next-km">Odometer (km)</Label>
            <Input
              id="maint-next-km"
              inputMode="numeric"
              autoComplete="off"
              {...errorProps(
                "maint-next-km-error",
                errors.nextServiceOdometerKm?.message,
              )}
              {...register("nextServiceOdometerKm")}
            />
            <FieldError
              id="maint-next-km-error"
              message={errors.nextServiceOdometerKm?.message}
            />
          </div>
        </div>
        <p className="text-muted-foreground text-xs">
          Sets the vehicle&apos;s service plan. Records without a next service
          keep the current plan.
        </p>
      </fieldset>

      <div className="grid gap-2">
        <Label htmlFor="maint-notes">Notes (optional)</Label>
        <Textarea
          id="maint-notes"
          rows={2}
          maxLength={1000}
          {...errorProps("maint-notes-error", errors.notes?.message)}
          {...register("notes")}
        />
        <FieldError id="maint-notes-error" message={errors.notes?.message} />
      </div>

      <FormErrorAlert error={alertError} />

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <SubmitButton pending={mutation.isPending}>
          {record ? "Save changes" : "Record maintenance"}
        </SubmitButton>
      </DialogFooter>
    </form>
  );
};

/** Record new maintenance, or edit a record (date and km fixed). */
export const MaintenanceDialog = ({
  vehicle,
  state,
  onOpenChange,
  onCorrectOdometer,
  onMarkInMaintenance,
}: Omit<FormProps, "state" | "onDone"> & {
  /** Null while closed. */
  state: MaintenanceDialogState | null;
  onOpenChange: (open: boolean) => void;
}) => (
  <Dialog open={state !== null} onOpenChange={onOpenChange}>
    <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
      <DialogHeader>
        <DialogTitle>
          {state?.kind === "edit" ? "Edit maintenance" : "Record maintenance"}
        </DialogTitle>
        <DialogDescription>
          {vehicle.registrationNumber}. Record completed work; records are
          kept as history and never deleted.
        </DialogDescription>
      </DialogHeader>
      {state && (
        <MaintenanceForm
          // Fresh form and mutation state for each open.
          key={state.kind === "edit" ? state.record.id : "create"}
          vehicle={vehicle}
          state={state}
          onDone={() => onOpenChange(false)}
          onCorrectOdometer={onCorrectOdometer}
          onMarkInMaintenance={onMarkInMaintenance}
        />
      )}
    </DialogContent>
  </Dialog>
);
