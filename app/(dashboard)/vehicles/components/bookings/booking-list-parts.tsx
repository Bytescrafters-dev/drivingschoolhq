"use client";

import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { formatLkr } from "@/lib/vehicles";
import {
  BOOKING_STATUSES,
  BOOKING_STATUS_LABELS,
} from "@/shared/constants/bookings";
import type { BookingStatus, RentalPricing } from "@/types/vehicle-booking";

const ALL = "all";

export const BookingStatusFilter = ({
  value,
  onChange,
}: {
  value: BookingStatus | null;
  onChange: (value: string | null) => void;
}) => (
  <Select
    value={value ?? ALL}
    onValueChange={(v) => onChange(v === ALL ? null : v)}
  >
    <SelectTrigger className="w-full sm:w-48" aria-label="Filter by status">
      <SelectValue />
    </SelectTrigger>
    <SelectContent>
      <SelectItem value={ALL}>All statuses</SelectItem>
      {BOOKING_STATUSES.map((s) => (
        <SelectItem key={s} value={s}>
          {BOOKING_STATUS_LABELS[s]}
        </SelectItem>
      ))}
    </SelectContent>
  </Select>
);

export const BookingListSkeleton = ({ label }: { label: string }) => (
  <div className="grid gap-2" aria-busy="true">
    {Array.from({ length: 5 }, (_, i) => (
      <Skeleton key={i} className="h-10 w-full" />
    ))}
    <span className="sr-only">{label}</span>
  </div>
);

export const BookingListError = ({
  what,
  onRetry,
  retrying,
}: {
  what: string;
  onRetry: () => void;
  retrying: boolean;
}) => (
  <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed p-10 text-center">
    <p className="font-medium">Couldn&apos;t load {what}</p>
    <p className="text-muted-foreground text-sm">
      Check your connection and try again.
    </p>
    <Button variant="outline" onClick={onRetry} disabled={retrying}>
      {retrying ? "Retrying..." : "Retry"}
    </Button>
  </div>
);

export const BookingListEmpty = ({
  icon,
  children,
}: {
  icon: ReactNode;
  children: ReactNode;
}) => (
  <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed p-10 text-center">
    {icon}
    {children}
  </div>
);

/** Final amount once returned, otherwise the planned estimate. */
export const RentalAmount = ({ pricing }: { pricing: RentalPricing }) => {
  if (pricing.finalAmount !== null) {
    return <span className="font-medium">{formatLkr(pricing.finalAmount)}</span>;
  }
  if (pricing.estimatedAmount === null) {
    return <span className="text-muted-foreground">On return</span>;
  }
  return (
    <span>
      {formatLkr(pricing.estimatedAmount)}
      <span className="text-muted-foreground text-xs"> est.</span>
    </span>
  );
};
