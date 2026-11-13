"use client";

import { z } from "zod";
import { Controller, type UseFormReturn } from "react-hook-form";
import { ChevronDownIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { FieldError, errorProps } from "@/components/common/field-error";
import { isValidCalendarDate } from "@/lib/dates";
import {
  MAX_ODOMETER_KM,
  TRANSMISSIONS,
  TRANSMISSION_LABELS,
} from "@/shared/constants/vehicles";
import type {
  CreateVehicleInput,
  TransmissionType,
  UpdateVehicleInput,
  Vehicle,
} from "@/types/vehicle";

const NEXT_YEAR = new Date().getFullYear() + 1;
const NO_TRANSMISSION = "none";

const optionalText = (max: number, label: string) =>
  z.string().trim().max(max, `${label} must be at most ${max} characters`);

const optionalDate = z
  .string()
  .refine((v) => v === "" || isValidCalendarDate(v), "Enter a valid date");

export const vehicleSchema = z.object({
  registrationNumber: z
    .string()
    .trim()
    .min(1, "Registration number is required")
    .max(20, "Registration number must be at most 20 characters"),
  vehicleClass: z.string().min(1, "Choose a vehicle class"),
  make: z
    .string()
    .trim()
    .min(1, "Make is required")
    .max(60, "Make must be at most 60 characters"),
  model: z
    .string()
    .trim()
    .min(1, "Model is required")
    .max(60, "Model must be at most 60 characters"),
  year: z
    .string()
    .trim()
    .refine(
      (v) =>
        v === "" ||
        (/^\d{4}$/.test(v) && Number(v) >= 1950 && Number(v) <= NEXT_YEAR),
      `Enter a year from 1950 to ${NEXT_YEAR}`,
    ),
  /** "none" or a TransmissionType. */
  transmission: z.string(),
  hasDualControls: z.boolean(),
  /** Register only. */
  initialOdometerKm: z
    .string()
    .trim()
    .refine(
      (v) => v === "" || (/^\d+$/.test(v) && Number(v) <= MAX_ODOMETER_KM),
      "Enter whole kilometres, e.g. 45210",
    ),
  revenueLicenceNumber: optionalText(50, "Revenue licence number"),
  revenueLicenceExpiresOn: optionalDate,
  insuranceProvider: optionalText(100, "Insurance provider"),
  insurancePolicyNumber: optionalText(50, "Policy number"),
  insuranceExpiresOn: optionalDate,
});
export type VehicleForm = z.infer<typeof vehicleSchema>;

const COMPLIANCE_FIELDS = [
  "revenueLicenceNumber",
  "revenueLicenceExpiresOn",
  "insuranceProvider",
  "insurancePolicyNumber",
  "insuranceExpiresOn",
] as const;

export const emptyVehicleForm: VehicleForm = {
  registrationNumber: "",
  vehicleClass: "",
  make: "",
  model: "",
  year: "",
  transmission: NO_TRANSMISSION,
  hasDualControls: false,
  initialOdometerKm: "",
  revenueLicenceNumber: "",
  revenueLicenceExpiresOn: "",
  insuranceProvider: "",
  insurancePolicyNumber: "",
  insuranceExpiresOn: "",
};

export const vehicleToForm = (v: Vehicle): VehicleForm => ({
  registrationNumber: v.registrationNumber,
  vehicleClass: v.vehicleClass.code,
  make: v.make,
  model: v.model,
  year: v.year ? String(v.year) : "",
  transmission: v.transmission ?? NO_TRANSMISSION,
  hasDualControls: v.hasDualControls,
  initialOdometerKm: "",
  revenueLicenceNumber: v.revenueLicence.number ?? "",
  revenueLicenceExpiresOn: v.revenueLicence.expiresOn ?? "",
  insuranceProvider: v.insurance.provider ?? "",
  insurancePolicyNumber: v.insurance.policyNumber ?? "",
  insuranceExpiresOn: v.insurance.expiresOn ?? "",
});

const transmissionOf = (value: string) =>
  value === NO_TRANSMISSION ? null : (value as TransmissionType);

/** Register payload: empty optional fields are omitted. */
export const toCreateInput = (f: VehicleForm): CreateVehicleInput => {
  const input: CreateVehicleInput = {
    registrationNumber: f.registrationNumber.toUpperCase(),
    vehicleClass: f.vehicleClass,
    make: f.make,
    model: f.model,
    hasDualControls: f.hasDualControls,
  };
  if (f.year) input.year = Number(f.year);
  const transmission = transmissionOf(f.transmission);
  if (transmission) input.transmission = transmission;
  if (f.initialOdometerKm) input.initialOdometerKm = Number(f.initialOdometerKm);
  for (const key of COMPLIANCE_FIELDS) {
    if (f[key]) input[key] = f[key];
  }
  return input;
};

/** Edit payload: only changed fields; cleared optional fields become null. */
export const toUpdateInput = (
  f: VehicleForm,
  initial: VehicleForm,
): UpdateVehicleInput => {
  const patch: UpdateVehicleInput = {};
  const registration = f.registrationNumber.toUpperCase();
  if (registration !== initial.registrationNumber) {
    patch.registrationNumber = registration;
  }
  if (f.vehicleClass !== initial.vehicleClass) {
    patch.vehicleClass = f.vehicleClass;
  }
  if (f.make !== initial.make) patch.make = f.make;
  if (f.model !== initial.model) patch.model = f.model;
  if (f.year !== initial.year) patch.year = f.year ? Number(f.year) : null;
  if (f.transmission !== initial.transmission) {
    patch.transmission = transmissionOf(f.transmission);
  }
  if (f.hasDualControls !== initial.hasDualControls) {
    patch.hasDualControls = f.hasDualControls;
  }
  for (const key of COMPLIANCE_FIELDS) {
    if (f[key] !== initial[key]) patch[key] = f[key] || null;
  }
  return patch;
};

export type ClassOption = { code: string; label: string };

type FieldsProps = {
  form: UseFormReturn<VehicleForm>;
  classOptions: ClassOption[];
  showInitialOdometer: boolean;
  complianceOpen: boolean;
  onComplianceOpenChange: (open: boolean) => void;
};

/** Fields shared by the register and edit dialogs. */
export const VehicleFormFields = ({
  form,
  classOptions,
  showInitialOdometer,
  complianceOpen,
  onComplianceOpenChange,
}: FieldsProps) => {
  const {
    register,
    control,
    formState: { errors },
  } = form;
  const err = (key: keyof VehicleForm) => errors[key]?.message;
  const complianceHasError = COMPLIANCE_FIELDS.some((key) => errors[key]);

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="vehicle-registration">Registration number</Label>
          <Input
            id="vehicle-registration"
            autoComplete="off"
            placeholder="CAA-3250"
            className="uppercase placeholder:normal-case"
            {...errorProps("vehicle-registration-error", err("registrationNumber"))}
            aria-describedby={
              err("registrationNumber")
                ? "vehicle-registration-error"
                : "vehicle-registration-hint"
            }
            {...register("registrationNumber")}
          />
          <p id="vehicle-registration-hint" className="text-muted-foreground text-xs">
            Without the province prefix (e.g. CAA-3250).
          </p>
          <FieldError
            id="vehicle-registration-error"
            message={err("registrationNumber")}
          />
        </div>
        <div className="grid content-start gap-2">
          <Label htmlFor="vehicle-class">Vehicle class</Label>
          <Controller
            control={control}
            name="vehicleClass"
            render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger
                  id="vehicle-class"
                  className="w-full"
                  onBlur={field.onBlur}
                  {...errorProps("vehicle-class-error", err("vehicleClass"))}
                >
                  <SelectValue placeholder="Choose a class" />
                </SelectTrigger>
                <SelectContent>
                  {classOptions.map((c) => (
                    <SelectItem key={c.code} value={c.code}>
                      {c.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
          <FieldError id="vehicle-class-error" message={err("vehicleClass")} />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="vehicle-make">Make</Label>
          <Input
            id="vehicle-make"
            placeholder="Toyota"
            {...errorProps("vehicle-make-error", err("make"))}
            {...register("make")}
          />
          <FieldError id="vehicle-make-error" message={err("make")} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="vehicle-model">Model</Label>
          <Input
            id="vehicle-model"
            placeholder="Vitz"
            {...errorProps("vehicle-model-error", err("model"))}
            {...register("model")}
          />
          <FieldError id="vehicle-model-error" message={err("model")} />
        </div>
      </div>

      <div className="grid items-start gap-4 sm:grid-cols-3">
        <div className="grid gap-2">
          <Label htmlFor="vehicle-year">Year (optional)</Label>
          <Input
            id="vehicle-year"
            inputMode="numeric"
            maxLength={4}
            {...errorProps("vehicle-year-error", err("year"))}
            {...register("year")}
          />
          <FieldError id="vehicle-year-error" message={err("year")} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="vehicle-transmission">Transmission</Label>
          <Controller
            control={control}
            name="transmission"
            render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger
                  id="vehicle-transmission"
                  className="w-full"
                  onBlur={field.onBlur}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_TRANSMISSION}>Not set</SelectItem>
                  {TRANSMISSIONS.map((t) => (
                    <SelectItem key={t} value={t}>
                      {TRANSMISSION_LABELS[t]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="vehicle-dual">Dual controls</Label>
          <Controller
            control={control}
            name="hasDualControls"
            render={({ field }) => (
              <div className="flex h-9 items-center">
                <Switch
                  id="vehicle-dual"
                  checked={field.value}
                  onCheckedChange={field.onChange}
                />
              </div>
            )}
          />
        </div>
      </div>

      {showInitialOdometer && (
        <div className="grid gap-2 sm:max-w-xs">
          <Label htmlFor="vehicle-odometer">Current odometer (km, optional)</Label>
          <Input
            id="vehicle-odometer"
            inputMode="numeric"
            {...errorProps("vehicle-odometer-error", err("initialOdometerKm"))}
            {...register("initialOdometerKm")}
          />
          <FieldError
            id="vehicle-odometer-error"
            message={err("initialOdometerKm")}
          />
        </div>
      )}

      <Collapsible
        open={complianceOpen || complianceHasError}
        onOpenChange={onComplianceOpenChange}
        className="rounded-lg border"
      >
        <CollapsibleTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            className="group w-full justify-between px-3"
          >
            Revenue licence &amp; insurance
            <ChevronDownIcon className="transition-transform group-data-[state=open]:rotate-180" />
          </Button>
        </CollapsibleTrigger>
        <CollapsibleContent className="grid gap-4 border-t p-3">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label htmlFor="vehicle-rl-number">Revenue licence number</Label>
              <Input
                id="vehicle-rl-number"
                {...errorProps("vehicle-rl-number-error", err("revenueLicenceNumber"))}
                {...register("revenueLicenceNumber")}
              />
              <FieldError
                id="vehicle-rl-number-error"
                message={err("revenueLicenceNumber")}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="vehicle-rl-expiry">Revenue licence expires on</Label>
              <Input
                id="vehicle-rl-expiry"
                type="date"
                {...errorProps("vehicle-rl-expiry-error", err("revenueLicenceExpiresOn"))}
                {...register("revenueLicenceExpiresOn")}
              />
              <FieldError
                id="vehicle-rl-expiry-error"
                message={err("revenueLicenceExpiresOn")}
              />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="grid gap-2">
              <Label htmlFor="vehicle-ins-provider">Insurance provider</Label>
              <Input
                id="vehicle-ins-provider"
                {...errorProps("vehicle-ins-provider-error", err("insuranceProvider"))}
                {...register("insuranceProvider")}
              />
              <FieldError
                id="vehicle-ins-provider-error"
                message={err("insuranceProvider")}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="vehicle-ins-policy">Policy number</Label>
              <Input
                id="vehicle-ins-policy"
                {...errorProps("vehicle-ins-policy-error", err("insurancePolicyNumber"))}
                {...register("insurancePolicyNumber")}
              />
              <FieldError
                id="vehicle-ins-policy-error"
                message={err("insurancePolicyNumber")}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="vehicle-ins-expiry">Insurance expires on</Label>
              <Input
                id="vehicle-ins-expiry"
                type="date"
                {...errorProps("vehicle-ins-expiry-error", err("insuranceExpiresOn"))}
                {...register("insuranceExpiresOn")}
              />
              <FieldError
                id="vehicle-ins-expiry-error"
                message={err("insuranceExpiresOn")}
              />
            </div>
          </div>
          <p className="text-muted-foreground text-xs">
            Missing or expired documents only show warnings; nothing is
            blocked.
          </p>
        </CollapsibleContent>
      </Collapsible>
    </>
  );
};

/** Maps backend field codes onto the form. Returns true when handled. */
export const applyVehicleFieldError = (
  form: UseFormReturn<VehicleForm>,
  code: string | undefined,
): boolean => {
  switch (code) {
    case "INVALID_REGISTRATION_NUMBER":
      form.setError("registrationNumber", {
        message: "Enter it without the province, e.g. CAA-3250",
      });
      return true;
    case "VEHICLE_REGISTRATION_TAKEN":
      form.setError("registrationNumber", { message: "Already registered" });
      return true;
    case "REGISTRATION_IS_RENTED_VEHICLE":
      form.setError("registrationNumber", {
        message: "This number belongs to a vehicle the school rents in.",
      });
      return true;
    case "VEHICLE_CLASS_NOT_OFFERED":
      form.setError("vehicleClass", {
        message: "This branch doesn't offer that class. Choose another.",
      });
      return true;
    default:
      return false;
  }
};

export const VEHICLE_FIELD_ERROR_CODES = [
  "INVALID_REGISTRATION_NUMBER",
  "VEHICLE_REGISTRATION_TAKEN",
  "REGISTRATION_IS_RENTED_VEHICLE",
  "VEHICLE_CLASS_NOT_OFFERED",
];
