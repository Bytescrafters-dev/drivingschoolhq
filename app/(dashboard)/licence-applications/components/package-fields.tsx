"use client";

import { forwardRef, type ComponentProps } from "react";
import { Controller, type UseFormReturn } from "react-hook-form";
import { Checkbox } from "@/components/ui/checkbox";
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
import { cn, formatLKR } from "@/lib/utils";
import { amountIssue } from "@/lib/licence-applications";
import { PAYMENT_METHODS } from "@/shared/constants/licence-applications";
import type { PackageFormValues } from "./package-form-model";

/** An LKR amount typed as digits (no commas); formatted only for display. */
export const AmountInput = forwardRef<HTMLInputElement, ComponentProps<typeof Input>>(
  function AmountInput({ className, ...props }, ref) {
    return (
      <div className="relative">
        <span
          className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm"
          aria-hidden
        >
          LKR
        </span>
        <Input
          ref={ref}
          inputMode="decimal"
          autoComplete="off"
          maxLength={16}
          placeholder="e.g. 25000"
          className={cn("pl-12 tabular-nums", className)}
          {...props}
        />
      </div>
    );
  },
);

/** "LKR 25,000.00" under a valid typed amount, so typos are easy to spot. */
export const AmountPreview = ({ value }: { value: string }) =>
  value.trim() && !amountIssue(value, { allowZero: true }) ? (
    <p className="text-muted-foreground text-xs tabular-nums">{formatLKR(value.trim())}</p>
  ) : null;

/** Agreed package price and the optional advance received now. */
export const PackageFields = ({
  form,
  canRecordAdvance,
  disabled,
}: {
  form: UseFormReturn<PackageFormValues>;
  /** APPLICATION_PAYMENTS_RECORD: otherwise the advance isn't offered. */
  canRecordAdvance: boolean;
  disabled: boolean;
}) => {
  const { register, control, watch, setValue, formState } = form;
  const errors = formState.errors;
  const price = watch("price");
  const hasAdvance = watch("hasAdvance");
  const advanceAmount = watch("advance.amount");

  return (
    <div className="grid gap-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid content-start gap-2">
          <Label htmlFor="pkg-price">Agreed package price</Label>
          <AmountInput
            id="pkg-price"
            disabled={disabled}
            {...errorProps("pkg-price-error", errors.price?.message)}
            {...register("price")}
          />
          <FieldError id="pkg-price-error" message={errors.price?.message} />
          {!errors.price && <AmountPreview value={price} />}
          <p className="text-muted-foreground text-xs">
            The total agreed with the customer for this application. Enter 0 for a free package.
          </p>
        </div>
        <div className="grid content-start gap-2">
          <Label htmlFor="pkg-notes">What&apos;s included (optional)</Label>
          <Textarea
            id="pkg-notes"
            rows={3}
            maxLength={1000}
            placeholder="e.g. A + B, 20 lessons"
            disabled={disabled}
            {...errorProps("pkg-notes-error", errors.notes?.message)}
            {...register("notes")}
          />
          <FieldError id="pkg-notes-error" message={errors.notes?.message} />
        </div>
      </div>

      {canRecordAdvance && (
        <div className="grid gap-4 rounded-lg border p-4">
          <div className="flex items-start gap-3">
            <Checkbox
              id="pkg-has-advance"
              className="mt-0.5"
              checked={hasAdvance}
              disabled={disabled}
              onCheckedChange={(v) => {
                setValue("hasAdvance", v === true, { shouldValidate: formState.isSubmitted });
                // Start from "now" each time it's ticked.
                if (v === true) setValue("advance.receivedAt", toDateTimeLocal(new Date()));
              }}
            />
            <div className="grid gap-0.5">
              <Label htmlFor="pkg-has-advance">The customer paid an advance now</Label>
              <span className="text-muted-foreground text-xs">
                Only money actually received. Leave unticked if nothing was paid.
              </span>
            </div>
          </div>

          {hasAdvance && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid content-start gap-2">
                <Label htmlFor="adv-amount">Amount received</Label>
                <AmountInput
                  id="adv-amount"
                  disabled={disabled}
                  {...errorProps("adv-amount-error", errors.advance?.amount?.message)}
                  {...register("advance.amount")}
                />
                <FieldError id="adv-amount-error" message={errors.advance?.amount?.message} />
                {!errors.advance?.amount && <AmountPreview value={advanceAmount} />}
              </div>
              <div className="grid content-start gap-2">
                <Label htmlFor="adv-method">Paid by</Label>
                <Controller
                  control={control}
                  name="advance.method"
                  render={({ field }) => (
                    <Select
                      value={field.value || undefined}
                      onValueChange={field.onChange}
                      disabled={disabled}
                    >
                      <SelectTrigger
                        id="adv-method"
                        className="w-full"
                        onBlur={field.onBlur}
                        {...errorProps("adv-method-error", errors.advance?.method?.message)}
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
                <FieldError id="adv-method-error" message={errors.advance?.method?.message} />
              </div>
              <div className="grid content-start gap-2">
                <Label htmlFor="adv-at">Received at</Label>
                <Input
                  id="adv-at"
                  type="datetime-local"
                  max={toDateTimeLocal(new Date())}
                  disabled={disabled}
                  {...errorProps("adv-at-error", errors.advance?.receivedAt?.message)}
                  {...register("advance.receivedAt")}
                />
                <FieldError id="adv-at-error" message={errors.advance?.receivedAt?.message} />
              </div>
              <div className="grid content-start gap-2">
                <Label htmlFor="adv-ref">Reference (optional)</Label>
                <Input
                  id="adv-ref"
                  maxLength={100}
                  autoComplete="off"
                  disabled={disabled}
                  {...errorProps("adv-ref-error", errors.advance?.referenceNumber?.message)}
                  {...register("advance.referenceNumber")}
                />
                <FieldError id="adv-ref-error" message={errors.advance?.referenceNumber?.message} />
                <p className="text-muted-foreground text-xs">
                  Bank, cheque or slip reference — never card numbers.
                </p>
              </div>
              <div className="grid content-start gap-2 sm:col-span-2">
                <Label htmlFor="adv-notes">Payment notes (optional)</Label>
                <Textarea
                  id="adv-notes"
                  rows={2}
                  maxLength={1000}
                  disabled={disabled}
                  {...errorProps("adv-notes-error", errors.advance?.notes?.message)}
                  {...register("advance.notes")}
                />
                <FieldError id="adv-notes-error" message={errors.advance?.notes?.message} />
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
