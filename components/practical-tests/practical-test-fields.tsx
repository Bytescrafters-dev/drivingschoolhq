"use client";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { FieldError, errorProps } from "@/components/common/field-error";
import { useActiveBranch } from "@/components/branches/active-branch-provider";
import { usePermissions } from "@/hooks/auth/usePermissions";
import { useVehicles } from "@/hooks/vehicles/useVehicles";
import { LIMITS, type DetailsForm, type VehicleForm } from "@/lib/practical-tests";
import { TenantPermission } from "@/shared/constants/permissions";
import { VEHICLE_SOURCE_LABELS, VEHICLE_SOURCES } from "@/shared/constants/practical-tests";
import type { TrialVehicleSource } from "@/types/practical-test";

/** Optional appointment details (all free text except the time). */
export const DetailsFields = ({
  idPrefix,
  value,
  onChange,
  errors,
  disabled,
  placeholderKeep = false,
}: {
  idPrefix: string;
  value: DetailsForm;
  onChange: (value: DetailsForm) => void;
  errors: Partial<Record<keyof DetailsForm, string>>;
  disabled: boolean;
  /** Bulk edit: empty fields are left unchanged. */
  placeholderKeep?: boolean;
}) => {
  const field = (key: keyof DetailsForm, label: string, max: number, placeholder: string) => (
    <div className="grid gap-1.5">
      <Label htmlFor={`${idPrefix}-${key}`}>{label}</Label>
      <Input
        id={`${idPrefix}-${key}`}
        maxLength={max}
        placeholder={placeholderKeep ? "Leave empty to keep" : placeholder}
        value={value[key]}
        onChange={(e) => onChange({ ...value, [key]: e.target.value })}
        disabled={disabled}
        {...errorProps(`${idPrefix}-${key}-error`, errors[key])}
      />
      <FieldError id={`${idPrefix}-${key}-error`} message={errors[key]} />
    </div>
  );
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="grid gap-1.5">
        <Label htmlFor={`${idPrefix}-reportingTime`}>Reporting time</Label>
        <Input
          id={`${idPrefix}-reportingTime`}
          type="time"
          value={value.reportingTime}
          onChange={(e) => onChange({ ...value, reportingTime: e.target.value })}
          disabled={disabled}
          {...errorProps(`${idPrefix}-reportingTime-error`, errors.reportingTime)}
        />
        <FieldError id={`${idPrefix}-reportingTime-error`} message={errors.reportingTime} />
      </div>
      {field("location", "Location", LIMITS.location, "e.g. Werahera")}
      {field("examinerName", "DMT examiner", LIMITS.examinerName, "As told to the school")}
      {field("examReference", "Exam reference", LIMITS.examReference, "")}
      <div className="grid gap-1.5 sm:col-span-2">
        <Label htmlFor={`${idPrefix}-notes`}>Notes</Label>
        <Textarea
          id={`${idPrefix}-notes`}
          rows={2}
          maxLength={LIMITS.notes}
          placeholder={placeholderKeep ? "Leave empty to keep" : undefined}
          value={value.notes}
          onChange={(e) => onChange({ ...value, notes: e.target.value })}
          disabled={disabled}
          {...errorProps(`${idPrefix}-notes-error`, errors.notes)}
        />
        <FieldError id={`${idPrefix}-notes-error`} message={errors.notes} />
      </div>
    </div>
  );
};

/**
 * The trial vehicle. School vehicles are listed from the working branch's
 * fleet (VEHICLES_VIEW); the backend checks class, status and branch on the
 * test date. Otherwise a registration number, or "not known".
 */
export const VehicleFields = ({
  idPrefix,
  value,
  onChange,
  error,
  disabled,
  vehicleClassCode,
  allowNone = false,
}: {
  idPrefix: string;
  value: VehicleForm;
  onChange: (value: VehicleForm) => void;
  error?: string | null;
  disabled: boolean;
  vehicleClassCode: string;
  /** Optional preselection: offer "none". */
  allowNone?: boolean;
}) => {
  const { hasPermission } = usePermissions();
  const { branch } = useActiveBranch();
  const canList = hasPermission(TenantPermission.VEHICLES_VIEW);
  const vehicles = useVehicles(
    { status: "ACTIVE", holding: null, vehicleClass: vehicleClassCode, search: "", page: 1, pageSize: 100 },
    canList && value.source === "SCHOOL_MANAGED",
  );
  const sources = VEHICLE_SOURCES.filter((s) => s !== "SCHOOL_MANAGED" || canList || value.source === s);
  const errorId = `${idPrefix}-vehicle-error`;
  return (
    <fieldset className="grid gap-3" aria-describedby={error ? errorId : undefined}>
      <legend className="mb-1 text-sm font-medium">Trial vehicle</legend>
      <RadioGroup
        value={value.source || "NONE"}
        onValueChange={(v) => onChange({ ...value, source: v === "NONE" ? "" : (v as TrialVehicleSource), vehicleId: "" })}
        className="grid gap-2 sm:grid-cols-2"
        disabled={disabled}
      >
        {allowNone && (
          <Label htmlFor={`${idPrefix}-src-none`} className="flex items-center gap-2 font-normal">
            <RadioGroupItem id={`${idPrefix}-src-none`} value="NONE" />
            Choose later
          </Label>
        )}
        {sources.map((s) => (
          <Label key={s} htmlFor={`${idPrefix}-src-${s}`} className="flex items-center gap-2 font-normal">
            <RadioGroupItem id={`${idPrefix}-src-${s}`} value={s} />
            {VEHICLE_SOURCE_LABELS[s]}
          </Label>
        ))}
      </RadioGroup>
      {value.source === "SCHOOL_MANAGED" && (
        <div className="grid gap-1.5">
          <Label htmlFor={`${idPrefix}-vehicleId`}>School vehicle (class {vehicleClassCode})</Label>
          <Select value={value.vehicleId} onValueChange={(v) => onChange({ ...value, vehicleId: v })} disabled={disabled}>
            <SelectTrigger id={`${idPrefix}-vehicleId`} className="w-full">
              <SelectValue placeholder={vehicles.isPending ? "Loading…" : "Choose a vehicle"} />
            </SelectTrigger>
            <SelectContent>
              {vehicles.data?.items.map((v) => (
                <SelectItem key={v.id} value={v.id}>
                  {v.registrationNumber} · {v.make} {v.model}
                </SelectItem>
              ))}
              {vehicles.data && vehicles.data.items.length === 0 && (
                <div className="text-muted-foreground px-2 py-1.5 text-sm">No active class {vehicleClassCode} vehicles</div>
              )}
            </SelectContent>
          </Select>
          <p className="text-muted-foreground text-xs">
            {branch?.name ?? "This branch"}&apos;s active vehicles. It must be at or lent to the application&apos;s branch on the test date.
          </p>
        </div>
      )}
      {(value.source === "EXTERNAL" || value.source === "CUSTOMER_OWNED") && (
        <div className="grid gap-1.5">
          <Label htmlFor={`${idPrefix}-reg`}>Registration number</Label>
          <Input
            id={`${idPrefix}-reg`}
            className="uppercase sm:w-56"
            maxLength={20}
            placeholder="e.g. CAB-1234"
            value={value.registrationNumber}
            onChange={(e) => onChange({ ...value, registrationNumber: e.target.value })}
            disabled={disabled}
          />
          {value.source === "CUSTOMER_OWNED" && (
            <p className="text-muted-foreground text-xs">Ownership isn&apos;t checked.</p>
          )}
        </div>
      )}
      {value.source && (
        <div className="grid gap-1.5">
          <Label htmlFor={`${idPrefix}-vnotes`}>Vehicle notes (optional)</Label>
          <Input
            id={`${idPrefix}-vnotes`}
            maxLength={LIMITS.vehicleNotes}
            value={value.notes}
            onChange={(e) => onChange({ ...value, notes: e.target.value })}
            disabled={disabled}
          />
        </div>
      )}
      <FieldError id={errorId} message={error ?? undefined} />
    </fieldset>
  );
};
