"use client";

import type { UseFormRegisterReturn } from "react-hook-form";
import { z } from "zod";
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
import { estimateAmount } from "@/lib/bookings";
import { toDateTimeLocal } from "@/lib/dates";
import { formatLkr } from "@/lib/vehicles";
import { RATE_TYPES, RATE_TYPE_LABELS } from "@/shared/constants/bookings";
import { COST_PATTERN } from "@/shared/constants/vehicles";
import type { RateType } from "@/types/vehicle-booking";

// ── Validation ──────────────────────────────────────────────────────────────

export const periodShape = {
  startsAt: z.string(),
  endsAt: z.string(),
};

export const rateShape = {
  rateType: z.enum(RATE_TYPES as [RateType], { message: "Choose a rate" }),
  rateAmount: z.string().trim(),
};

type Issue = (path: string, message: string) => void;

const validTime = (v: string) => v !== "" && !Number.isNaN(new Date(v).getTime());

/** End after start, end in the future (start may be locked after handover). */
export const checkPeriod = (
  values: { startsAt: string; endsAt: string },
  add: Issue,
) => {
  if (!validTime(values.startsAt)) add("startsAt", "Enter the start");
  if (!validTime(values.endsAt)) {
    add("endsAt", "Enter the end");
    return;
  }
  if (validTime(values.startsAt) && values.endsAt <= values.startsAt) {
    add("endsAt", "The end must be after the start");
  } else if (new Date(values.endsAt).getTime() <= Date.now()) {
    add("endsAt", "The end has already passed");
  }
};

/** Amount required unless FREE; none on FREE. */
export const checkRate = (
  values: { rateType?: RateType; rateAmount: string },
  add: Issue,
) => {
  if (!values.rateType) return;
  if (values.rateType === "FREE") return;
  if (!values.rateAmount) add("rateAmount", "Enter the rate amount");
  else if (!COST_PATTERN.test(values.rateAmount)) {
    add("rateAmount", "Enter an amount like 8000 or 8000.50");
  }
};

/** ISO from a datetime-local value. */
export const toIso = (local: string) => new Date(local).toISOString();

/** Defaults: next full hour → +1 day. */
export const defaultPeriod = () => {
  const start = new Date();
  start.setMinutes(0, 0, 0);
  start.setHours(start.getHours() + 1);
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
  return { startsAt: toDateTimeLocal(start), endsAt: toDateTimeLocal(end) };
};

// ── Fields ──────────────────────────────────────────────────────────────────

export const PeriodFields = ({
  start,
  end,
  startError,
  endError,
  startLocked = false,
}: {
  start: UseFormRegisterReturn;
  end: UseFormRegisterReturn;
  startError?: string;
  endError?: string;
  /** After handover only the end can change. */
  startLocked?: boolean;
}) => (
  <div className="grid items-start gap-4 sm:grid-cols-2">
    <div className="grid gap-2">
      <Label htmlFor="booking-start">Starts</Label>
      <Input
        id="booking-start"
        type="datetime-local"
        // readOnly, not disabled: react-hook-form drops disabled values.
        readOnly={startLocked}
        className={startLocked ? "bg-muted" : undefined}
        {...errorProps("booking-start-error", startError)}
        {...start}
      />
      {startLocked && (
        <p className="text-muted-foreground text-xs">
          Already handed over; the start can&apos;t change.
        </p>
      )}
      <FieldError id="booking-start-error" message={startError} />
    </div>
    <div className="grid gap-2">
      <Label htmlFor="booking-end">Ends</Label>
      <Input
        id="booking-end"
        type="datetime-local"
        {...errorProps("booking-end-error", endError)}
        {...end}
      />
      <FieldError id="booking-end-error" message={endError} />
    </div>
  </div>
);

export const RateFields = ({
  rateType,
  onRateTypeChange,
  amount,
  rateTypeError,
  amountError,
  startsAt,
  endsAt,
  amountValue,
}: {
  rateType: RateType | undefined;
  onRateTypeChange: (rateType: RateType) => void;
  amount: UseFormRegisterReturn;
  rateTypeError?: string;
  amountError?: string;
  /** Current values, for the live estimate. */
  startsAt: string;
  endsAt: string;
  amountValue: string;
}) => {
  const estimate = estimateAmount(rateType, amountValue, startsAt, endsAt);
  return (
    <div className="grid gap-2">
      <div className="grid items-start gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="booking-rate-type">Rate</Label>
          <Select
            value={rateType ?? ""}
            onValueChange={(v) => onRateTypeChange(v as RateType)}
          >
            <SelectTrigger
              id="booking-rate-type"
              className="w-full"
              {...errorProps("booking-rate-type-error", rateTypeError)}
            >
              <SelectValue placeholder="Choose a rate" />
            </SelectTrigger>
            <SelectContent>
              {RATE_TYPES.map((t) => (
                <SelectItem key={t} value={t}>
                  {RATE_TYPE_LABELS[t]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FieldError id="booking-rate-type-error" message={rateTypeError} />
        </div>
        {rateType !== "FREE" && (
          <div className="grid gap-2">
            <Label htmlFor="booking-rate-amount">Amount (LKR)</Label>
            <Input
              id="booking-rate-amount"
              inputMode="decimal"
              placeholder="8000.00"
              {...errorProps("booking-rate-amount-error", amountError)}
              {...amount}
            />
            <FieldError id="booking-rate-amount-error" message={amountError} />
          </div>
        )}
      </div>
      {rateType && (
        <p className="text-muted-foreground text-sm" aria-live="polite">
          {rateType === "PER_KM"
            ? "Calculated on return from the distance driven."
            : estimate === null
              ? "Estimate: enter the amount and period."
              : `Estimate: ${formatLkr(String(estimate))} for the planned period.`}
        </p>
      )}
    </div>
  );
};
