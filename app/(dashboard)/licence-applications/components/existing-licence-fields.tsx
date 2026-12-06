"use client";

import { useFieldArray, type UseFormReturn } from "react-hook-form";
import { Controller } from "react-hook-form";
import { PlusIcon, Trash2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { FieldError, errorProps } from "@/components/common/field-error";
import { useVehicleClasses } from "@/hooks/branches/useVehicleClasses";
import { dateToCalendarDate } from "@/lib/dates";
import type { DraftFormValues } from "./draft-form-model";

/**
 * The applicant's existing licence (extension/upgrade types). Every field is
 * optional: unknown is fine. "First obtained" is when each class was FIRST
 * obtained, not the current card's issue date.
 */
export const ExistingLicenceFields = ({
  form,
  disabled = false,
}: {
  form: UseFormReturn<DraftFormValues>;
  disabled?: boolean;
}) => {
  const { register, control, formState } = form;
  const errors = formState.errors.existingLicence;
  const { fields, append, remove } = useFieldArray({
    control,
    name: "existingLicence.classes",
  });
  const classes = useVehicleClasses();
  const today = dateToCalendarDate(new Date());

  return (
    <div className="grid gap-4">
      <div className="grid items-start gap-4 sm:grid-cols-3">
        <div className="grid gap-2">
          <Label htmlFor="licence-number">Licence number</Label>
          <Input
            id="licence-number"
            autoComplete="off"
            disabled={disabled}
            {...errorProps("licence-number-error", errors?.licenceNumber?.message)}
            {...register("existingLicence.licenceNumber")}
          />
          <FieldError id="licence-number-error" message={errors?.licenceNumber?.message} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="licence-issued">Current card issued</Label>
          <Input
            id="licence-issued"
            type="date"
            max={today}
            disabled={disabled}
            {...errorProps("licence-issued-error", errors?.currentCardIssuedAt?.message)}
            {...register("existingLicence.currentCardIssuedAt")}
          />
          <FieldError id="licence-issued-error" message={errors?.currentCardIssuedAt?.message} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="licence-expires">Expires</Label>
          <Input
            id="licence-expires"
            type="date"
            disabled={disabled}
            {...errorProps("licence-expires-error", errors?.expiresAt?.message)}
            {...register("existingLicence.expiresAt")}
          />
          <FieldError id="licence-expires-error" message={errors?.expiresAt?.message} />
        </div>
      </div>

      <div className="grid gap-2">
        <p className="text-sm font-medium">Classes held</p>
        {fields.length === 0 && (
          <p className="text-muted-foreground text-sm">None recorded.</p>
        )}
        {fields.map((field, index) => {
          const classError = errors?.classes?.[index]?.vehicleClassCode?.message;
          const dateError = errors?.classes?.[index]?.firstObtainedAt?.message;
          return (
            <div key={field.id} className="grid items-start gap-2 sm:grid-cols-[10rem_12rem_auto]">
              <div className="grid gap-1">
                <Label htmlFor={`held-class-${index}`} className="sr-only">
                  Class
                </Label>
                <Controller
                  control={control}
                  name={`existingLicence.classes.${index}.vehicleClassCode`}
                  render={({ field: f }) => (
                    <Select value={f.value} onValueChange={f.onChange} disabled={disabled}>
                      <SelectTrigger
                        id={`held-class-${index}`}
                        className="w-full"
                        {...errorProps(`held-class-${index}-error`, classError)}
                      >
                        <SelectValue placeholder="Class" />
                      </SelectTrigger>
                      <SelectContent>
                        {(classes.data ?? []).map((c) => (
                          <SelectItem key={c.code} value={c.code}>
                            {c.code} — {c.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
                <FieldError id={`held-class-${index}-error`} message={classError} />
              </div>
              <div className="grid gap-1">
                <Label htmlFor={`held-date-${index}`} className="sr-only">
                  First obtained
                </Label>
                <Input
                  id={`held-date-${index}`}
                  type="date"
                  max={today}
                  disabled={disabled}
                  aria-label="Date first obtained"
                  {...errorProps(`held-date-${index}-error`, dateError)}
                  {...register(`existingLicence.classes.${index}.firstObtainedAt`)}
                />
                <FieldError id={`held-date-${index}-error`} message={dateError} />
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                disabled={disabled}
                aria-label={`Remove class ${index + 1}`}
                onClick={() => remove(index)}
              >
                <Trash2Icon />
              </Button>
            </div>
          );
        })}
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="justify-self-start"
          disabled={disabled}
          onClick={() => append({ vehicleClassCode: "", firstObtainedAt: "" })}
        >
          <PlusIcon />
          Add a held class
        </Button>
        <p className="text-muted-foreground text-xs">
          &quot;First obtained&quot; is when the class was first obtained, not the
          current card&apos;s issue date. Leave anything you don&apos;t know empty.
        </p>
      </div>
    </div>
  );
};
