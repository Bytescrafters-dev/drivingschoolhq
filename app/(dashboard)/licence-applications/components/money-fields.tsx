"use client";

import { Controller, type UseFormReturn } from "react-hook-form";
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
import { Textarea } from "@/components/ui/textarea";
import { FieldError, errorProps } from "@/components/common/field-error";
import { toDateTimeLocal } from "@/lib/dates";
import type { MoneyForm } from "@/lib/licence-applications";
import { formatLKR } from "@/lib/utils";
import { PAYMENT_METHODS } from "@/shared/constants/licence-applications";
import { AmountInput, AmountPreview } from "./package-fields";

/** Amount, method, when, reference and notes (+ reason) for payments and refunds. */
export const MoneyFields = ({
  form,
  idPrefix,
  fill,
  occurredLabel,
  reasonLabel,
  disabled,
}: {
  form: UseFormReturn<MoneyForm>;
  idPrefix: string;
  /** "Pay remaining" / "Refund all": fills this amount. */
  fill?: { label: string; amount: string };
  occurredLabel: string;
  /** Shown (and required) for refunds. */
  reasonLabel?: string;
  disabled: boolean;
}) => {
  const { register, control, watch, setValue, formState } = form;
  const errors = formState.errors;
  const amount = watch("amount");
  const id = (name: string) => `${idPrefix}-${name}`;

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="grid content-start gap-2">
        <Label htmlFor={id("amount")}>Amount</Label>
        <AmountInput
          id={id("amount")}
          autoFocus
          disabled={disabled}
          {...errorProps(id("amount-error"), errors.amount?.message)}
          {...register("amount")}
        />
        <FieldError id={id("amount-error")} message={errors.amount?.message} />
        {!errors.amount && <AmountPreview value={amount} />}
        {fill && (
          <Button
            type="button"
            variant="link"
            size="sm"
            className="h-auto justify-self-start p-0"
            disabled={disabled}
            onClick={() =>
              setValue("amount", fill.amount, { shouldValidate: formState.isSubmitted })
            }
          >
            {fill.label} ({formatLKR(fill.amount)})
          </Button>
        )}
      </div>
      <div className="grid content-start gap-2">
        <Label htmlFor={id("method")}>Method</Label>
        <Controller
          control={control}
          name="method"
          render={({ field }) => (
            <Select value={field.value || undefined} onValueChange={field.onChange} disabled={disabled}>
              <SelectTrigger
                id={id("method")}
                className="w-full"
                onBlur={field.onBlur}
                {...errorProps(id("method-error"), errors.method?.message)}
              >
                <SelectValue placeholder="Choose a method" />
              </SelectTrigger>
              <SelectContent>
                {PAYMENT_METHODS.map((m) => (
                  <SelectItem key={m.value} value={m.value}>
                    {m.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        />
        <FieldError id={id("method-error")} message={errors.method?.message} />
      </div>
      <div className="grid content-start gap-2">
        <Label htmlFor={id("at")}>{occurredLabel}</Label>
        <Input
          id={id("at")}
          type="datetime-local"
          max={toDateTimeLocal(new Date())}
          disabled={disabled}
          {...errorProps(id("at-error"), errors.occurredAt?.message)}
          {...register("occurredAt")}
        />
        <FieldError id={id("at-error")} message={errors.occurredAt?.message} />
      </div>
      <div className="grid content-start gap-2">
        <Label htmlFor={id("ref")}>Reference (optional)</Label>
        <Input
          id={id("ref")}
          maxLength={100}
          autoComplete="off"
          disabled={disabled}
          {...errorProps(id("ref-error"), errors.referenceNumber?.message)}
          {...register("referenceNumber")}
        />
        <FieldError id={id("ref-error")} message={errors.referenceNumber?.message} />
        <p className="text-muted-foreground text-xs">
          Bank, cheque or slip reference — never card numbers.
        </p>
      </div>
      {reasonLabel && (
        <div className="grid content-start gap-2 sm:col-span-2">
          <Label htmlFor={id("reason")}>{reasonLabel}</Label>
          <Textarea
            id={id("reason")}
            rows={2}
            maxLength={1000}
            disabled={disabled}
            {...errorProps(id("reason-error"), errors.reason?.message)}
            {...register("reason")}
          />
          <FieldError id={id("reason-error")} message={errors.reason?.message} />
        </div>
      )}
      <div className="grid content-start gap-2 sm:col-span-2">
        <Label htmlFor={id("notes")}>Notes (optional)</Label>
        <Textarea
          id={id("notes")}
          rows={2}
          maxLength={1000}
          disabled={disabled}
          {...errorProps(id("notes-error"), errors.notes?.message)}
          {...register("notes")}
        />
        <FieldError id={id("notes-error")} message={errors.notes?.message} />
      </div>
    </div>
  );
};
