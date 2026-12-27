"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { FieldError, errorProps } from "@/components/common/field-error";
import { formatCalendarDate } from "@/lib/dates";
import { ISSUANCE_LIMITS, type EvidenceForm, type EvidenceIssues } from "@/lib/licence-issuance";

type ClassRow = { applicationVehicleClassId: string; vehicleClassCode: string; practicalTestPassDate: string | null };

/**
 * The endorsement's facts: dates, reference, notes and the classes it covers (read-only:
 * always every class not withdrawn). `confirm` adds the required DMT confirmation.
 */
export const EvidenceFields = <F extends Omit<EvidenceForm, "confirmed"> & { confirmed?: boolean }>({
  idPrefix,
  form,
  classes,
  issues,
  disabled,
  confirm,
  onChange,
}: {
  idPrefix: string;
  form: F;
  classes: ClassRow[];
  issues: EvidenceIssues;
  disabled: boolean;
  confirm: boolean;
  onChange: (patch: Partial<F>) => void;
}) => {
  const id = (name: string) => `${idPrefix}-${name}`;
  return (
    <div className="grid gap-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor={id("issued")}>Issue date</Label>
          <Input
            id={id("issued")}
            type="date"
            value={form.issuedDate}
            disabled={disabled}
            onChange={(e) => onChange({ issuedDate: e.target.value } as Partial<F>)}
            {...errorProps(id("issued-error"), issues.issuedDate)}
          />
          <p className="text-muted-foreground text-xs">The official date of the DMT endorsement.</p>
          <FieldError id={id("issued-error")} message={issues.issuedDate} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor={id("expiry")}>Expiry (optional)</Label>
          <Input
            id={id("expiry")}
            type="date"
            value={form.expiryDate}
            disabled={disabled}
            onChange={(e) => onChange({ expiryDate: e.target.value } as Partial<F>)}
            {...errorProps(id("expiry-error"), issues.expiryDate)}
          />
          <p className="text-muted-foreground text-xs">Only if it&apos;s printed on the endorsement.</p>
          <FieldError id={id("expiry-error")} message={issues.expiryDate} />
        </div>
      </div>

      <div className="grid gap-1.5">
        <Label htmlFor={id("ref")}>DMT reference (optional)</Label>
        <Input
          id={id("ref")}
          value={form.officialReference}
          maxLength={ISSUANCE_LIMITS.reference}
          disabled={disabled}
          onChange={(e) => onChange({ officialReference: e.target.value } as Partial<F>)}
          {...errorProps(id("ref-error"), issues.officialReference)}
        />
        <FieldError id={id("ref-error")} message={issues.officialReference} />
      </div>

      <fieldset className="grid gap-2">
        <legend className="mb-1 text-sm font-medium">Classes endorsed</legend>
        <p className="text-muted-foreground text-xs">
          Every class still on the application. Give a class&apos;s own endorsement date only if it differs from the issue
          date.
        </p>
        <ul className="grid gap-2">
          {classes.map((c) => {
            const message = issues.endorsed?.[c.applicationVehicleClassId];
            const fieldId = id(`endorsed-${c.applicationVehicleClassId}`);
            return (
              <li key={c.applicationVehicleClassId} className="grid gap-2 rounded-md border p-3 sm:grid-cols-[1fr_auto] sm:items-center">
                <span className="text-sm">
                  <span className="font-medium">Class {c.vehicleClassCode}</span>
                  <span className="text-muted-foreground">
                    {" "}
                    · practical test passed {c.practicalTestPassDate ? formatCalendarDate(c.practicalTestPassDate) : "—"}
                  </span>
                </span>
                <div className="grid gap-1">
                  <Label htmlFor={fieldId} className="sr-only">
                    Class {c.vehicleClassCode} endorsement date
                  </Label>
                  <Input
                    id={fieldId}
                    type="date"
                    className="sm:w-44"
                    value={form.endorsed[c.applicationVehicleClassId] ?? ""}
                    disabled={disabled}
                    onChange={(e) =>
                      onChange({ endorsed: { ...form.endorsed, [c.applicationVehicleClassId]: e.target.value } } as Partial<F>)
                    }
                    {...errorProps(`${fieldId}-error`, message)}
                  />
                  <FieldError id={`${fieldId}-error`} message={message} />
                </div>
              </li>
            );
          })}
        </ul>
      </fieldset>

      <div className="grid gap-1.5">
        <Label htmlFor={id("notes")}>Notes (optional)</Label>
        <Textarea
          id={id("notes")}
          rows={2}
          maxLength={ISSUANCE_LIMITS.notes}
          value={form.notes}
          disabled={disabled}
          onChange={(e) => onChange({ notes: e.target.value } as Partial<F>)}
          {...errorProps(id("notes-error"), issues.notes)}
        />
        <FieldError id={id("notes-error")} message={issues.notes} />
      </div>

      {confirm && (
        <div className="grid gap-1">
          <div className="flex items-start gap-2">
            <Checkbox
              id={id("confirm")}
              checked={Boolean(form.confirmed)}
              disabled={disabled}
              onCheckedChange={(v) => onChange({ confirmed: v === true } as Partial<F>)}
              className="mt-0.5"
              {...errorProps(id("confirm-error"), issues.confirmed)}
            />
            <Label htmlFor={id("confirm")} className="font-normal leading-snug">
              I confirm the DMT endorsed the learner permit for these classes.
            </Label>
          </div>
          <FieldError id={id("confirm-error")} message={issues.confirmed} />
        </div>
      )}
    </div>
  );
};

/** Backend date codes shown next to their field. */
export const DATE_FIELD_CODES: Record<string, "issuedDate" | "expiryDate"> = {
  LICENCE_ISSUANCE_DATE_IN_FUTURE: "issuedDate",
  LICENCE_ISSUANCE_BEFORE_PRACTICAL_TEST: "issuedDate",
  LICENCE_ISSUANCE_EXPIRY_INVALID: "expiryDate",
};
