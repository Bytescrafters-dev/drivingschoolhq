"use client";

import { AlertTriangleIcon } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useEligibleInstructors, useEligibleVehicles } from "@/hooks/practical-training/usePracticalTraining";
import { vehicleText } from "@/lib/practical-training";
import { warningTitle } from "@/lib/training-warnings";
import { blockerText } from "@/shared/constants/practical-training";
import type { ResourceQuery } from "@/types/practical-training";

export const NONE = "__none__";

type PickerProps = {
  id: string;
  /** null until the class and times are valid. */
  query: ResourceQuery | null;
  /** "" = none. */
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  /** The session's branch when not the working branch. */
  branchId?: string;
  /** The current one, listed even when no longer a candidate. */
  current?: { id: string; label: string } | null;
  noneLabel: string;
  describedBy?: string;
  invalid?: boolean;
};

/**
 * Every candidate vehicle for the class and time. Ineligible ones are shown
 * disabled with the reason; the backend re-checks on save.
 */
export const VehiclePicker = ({
  id,
  query,
  value,
  onChange,
  disabled,
  branchId,
  current,
  noneLabel,
  describedBy,
  invalid,
}: PickerProps) => {
  const vehicles = useEligibleVehicles(query, branchId);
  const items = vehicles.data ?? [];
  const placeholder = !query ? "Set the class and times first" : vehicles.isPending ? "Loading…" : noneLabel;
  return (
    <div className="grid gap-1">
      <Select value={value || NONE} onValueChange={(v) => onChange(v === NONE ? "" : v)} disabled={disabled || !query}>
        <SelectTrigger id={id} className="w-full" aria-describedby={describedBy} aria-invalid={invalid || undefined}>
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={NONE}>{noneLabel}</SelectItem>
          {current && !items.some((v) => v.id === current.id) && (
            <SelectItem value={current.id}>{current.label} (current)</SelectItem>
          )}
          {items.map((v) => (
            <SelectItem key={v.id} value={v.id} disabled={!v.eligible && v.id !== current?.id}>
              <span className="flex flex-col items-start">
                <span>
                  {vehicleText(v)}
                  {v.hasDualControls ? " · dual controls" : ""}
                  {v.id === current?.id ? " (current)" : ""}
                </span>
                {!v.eligible && <span className="text-muted-foreground text-xs">{blockerText(v.blocker)}</span>}
                {v.eligible && !v.isOwnVehicle && (
                  <span className="text-muted-foreground text-xs">From another branch</span>
                )}
              </span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {vehicles.isError && <p className="text-destructive text-xs">Couldn&apos;t load the vehicles.</p>}
      {query && vehicles.isSuccess && items.length === 0 && (
        <p className="text-muted-foreground text-xs">No vehicles of this class in the branch.</p>
      )}
    </div>
  );
};

/**
 * Every instructor who teaches in the branch, with why they can't take the
 * session and any overlapping training (a warning, acknowledged on save).
 */
export const InstructorPicker = ({
  id,
  query,
  value,
  onChange,
  disabled,
  branchId,
  current,
  noneLabel,
  describedBy,
  invalid,
}: PickerProps) => {
  const instructors = useEligibleInstructors(query, branchId);
  const items = instructors.data ?? [];
  const chosen = items.find((i) => i.instructorProfileId === value);
  const placeholder = !query ? "Set the class and times first" : instructors.isPending ? "Loading…" : noneLabel;
  return (
    <div className="grid gap-1">
      <Select value={value || NONE} onValueChange={(v) => onChange(v === NONE ? "" : v)} disabled={disabled || !query}>
        <SelectTrigger id={id} className="w-full" aria-describedby={describedBy} aria-invalid={invalid || undefined}>
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={NONE}>{noneLabel}</SelectItem>
          {current && !items.some((i) => i.instructorProfileId === current.id) && (
            <SelectItem value={current.id}>{current.label} (current)</SelectItem>
          )}
          {items.map((i) => (
            <SelectItem
              key={i.instructorProfileId}
              value={i.instructorProfileId}
              disabled={!i.eligible && i.instructorProfileId !== current?.id}
            >
              <span className="flex flex-col items-start">
                <span>
                  {i.fullName}
                  {i.instructorProfileId === current?.id ? " (current)" : ""}
                </span>
                {!i.eligible && <span className="text-muted-foreground text-xs">{blockerText(i.blocker)}</span>}
                {i.eligible && i.warnings.length > 0 && (
                  <span className="text-xs text-amber-700 dark:text-amber-400">Has other training then</span>
                )}
              </span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {instructors.isError && <p className="text-destructive text-xs">Couldn&apos;t load the instructors.</p>}
      {chosen && chosen.warnings.length > 0 && (
        <ul className="grid gap-1">
          {chosen.warnings.map((w, i) => (
            <li key={`${w.code}-${i}`} className="flex gap-1.5 text-xs text-amber-800 dark:text-amber-300">
              <AlertTriangleIcon className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              <span>{w.message || warningTitle(w.code)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
