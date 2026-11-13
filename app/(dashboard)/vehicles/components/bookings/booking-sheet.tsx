"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import {
  LogInIcon,
  LogOutIcon,
  PencilIcon,
  SearchXIcon,
  XCircleIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { useBooking } from "@/hooks/vehicles/useVehicleBookings";
import { ApiError } from "@/lib/api/client";
import { formatDateTime } from "@/lib/dates";
import { formatKm, formatLkr } from "@/lib/vehicles";
import {
  BOOKING_TYPE_LABELS,
  RATE_TYPE_LABELS,
} from "@/shared/constants/bookings";
import { vehicleDetail } from "@/shared/constants/pageUrls";
import type {
  AnyBooking,
  BookingKind,
  Person,
  RentalPricing,
} from "@/types/vehicle-booking";
import { BookingFlags, BookingStatusBadge } from "./booking-badges";
import { BookingEventDialog, type BookingEvent } from "./booking-event-dialog";
import { CancelBookingDialog } from "./cancel-booking-dialog";
import { EditBookingDialog } from "./edit-booking-dialog";

const Row = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="grid gap-1">
    <dt className="text-muted-foreground text-xs">{label}</dt>
    <dd className="text-sm break-words">{children}</dd>
  </div>
);

/** "15 Nov 2026, 09:00 · by Nimal" */
const When = ({ at, by }: { at: string | null; by: Person | null }) =>
  at ? (
    <>
      {formatDateTime(at)}
      {by && <span className="text-muted-foreground"> · by {by.fullName}</span>}
    </>
  ) : (
    <span className="text-muted-foreground">—</span>
  );

const Pricing = ({ pricing }: { pricing: RentalPricing }) => {
  const overridden =
    pricing.finalAmount !== null &&
    pricing.computedFinalAmount !== null &&
    pricing.finalAmount !== pricing.computedFinalAmount;
  // Returned with an override because the rate's amount was too large to
  // store: there's no computed amount to compare with.
  const enteredByHand =
    pricing.finalAmount !== null && pricing.computedFinalAmount === null;
  return (
    <>
      <Row label="Rate">
        {RATE_TYPE_LABELS[pricing.rateType]}
        {pricing.rateType !== "FREE" && ` · ${formatLkr(pricing.rateAmount)}`}
      </Row>
      <Row label="Estimate">
        {pricing.rateType === "PER_KM" && pricing.estimatedAmount === null
          ? "Calculated on return"
          : formatLkr(pricing.estimatedAmount)}
      </Row>
      {pricing.finalAmount !== null && (
        <Row label="Final amount">
          <span className="font-medium">{formatLkr(pricing.finalAmount)}</span>
          {overridden && (
            <span className="text-muted-foreground">
              {" "}
              · overridden (the rate gave {formatLkr(pricing.computedFinalAmount)})
            </span>
          )}
          {enteredByHand && (
            <span className="text-muted-foreground"> · entered by hand</span>
          )}
        </Row>
      )}
    </>
  );
};

const Parties = ({ booking }: { booking: AnyBooking }) => {
  switch (booking.type) {
    case "INTERNAL_LOAN":
      return (
        <>
          <Row label="Lent by">{booking.lenderBranch.name}</Row>
          <Row label="Borrowed by">{booking.borrowerBranch.name}</Row>
        </>
      );
    case "RENTAL_OUT":
      return (
        <Row label="Renter">
          {booking.renter.name}
          {booking.renter.phone && <div>{booking.renter.phone}</div>}
          {booking.renter.reference && (
            <div className="text-muted-foreground">{booking.renter.reference}</div>
          )}
        </Row>
      );
    default:
      return (
        <>
          <Row label="Renting branch">{booking.branch.name}</Row>
          <Row label="Provider">
            {booking.provider.name}
            {booking.provider.contact && <div>{booking.provider.contact}</div>}
          </Row>
        </>
      );
  }
};

type OpenDialog = { kind: "event"; event: BookingEvent } | { kind: "edit" } | { kind: "cancel" };

const BookingDetail = ({ kind, id }: { kind: BookingKind; id: string }) => {
  const query = useBooking(kind, id);
  const [dialog, setDialog] = useState<OpenDialog | null>(null);

  if (query.isPending) {
    return (
      <div className="grid gap-4 px-4" aria-busy="true">
        <SheetTitle className="sr-only">Loading booking</SheetTitle>
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-10 w-full" />
        ))}
      </div>
    );
  }
  if (query.error instanceof ApiError && query.error.status === 404) {
    return (
      <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
        <SearchXIcon className="text-muted-foreground size-6" aria-hidden />
        <SheetTitle>Booking not found</SheetTitle>
        <SheetDescription>
          It doesn&apos;t exist or you can&apos;t see it.
        </SheetDescription>
      </div>
    );
  }
  if (query.isError) {
    return (
      <div className="flex flex-col items-center gap-3 px-4 py-10 text-center">
        <SheetTitle>Couldn&apos;t load this booking</SheetTitle>
        <Button
          variant="outline"
          onClick={() => query.refetch()}
          disabled={query.isFetching}
        >
          Retry
        </Button>
      </div>
    );
  }

  const b = query.data;
  const open = b.status === "SCHEDULED" || b.status === "ACTIVE";
  const close = (isOpen: boolean) => !isOpen && setDialog(null);

  return (
    <>
      <SheetHeader>
        <SheetTitle>
          {BOOKING_TYPE_LABELS[b.type]} ·{" "}
          <span className="font-mono">{b.vehicle.registrationNumber}</span>
        </SheetTitle>
        <SheetDescription asChild>
          <div className="flex flex-wrap items-center gap-2">
            <BookingStatusBadge status={b.status} />
            <BookingFlags overdue={b.overdue} handoverLate={b.handoverLate} />
          </div>
        </SheetDescription>
      </SheetHeader>

      <div className="flex flex-wrap gap-2 px-4">
        {b.canOperate && b.status === "SCHEDULED" && (
          <Button size="sm" onClick={() => setDialog({ kind: "event", event: "handover" })}>
            <LogOutIcon />
            Hand over
          </Button>
        )}
        {b.canOperate && b.status === "ACTIVE" && (
          <Button size="sm" onClick={() => setDialog({ kind: "event", event: "return" })}>
            <LogInIcon />
            Record return
          </Button>
        )}
        {b.canManage && open && (
          <Button size="sm" variant="outline" onClick={() => setDialog({ kind: "edit" })}>
            <PencilIcon />
            Edit
          </Button>
        )}
        {b.canManage && b.status === "SCHEDULED" && (
          <Button
            size="sm"
            variant="outline"
            className="text-destructive"
            onClick={() => setDialog({ kind: "cancel" })}
          >
            <XCircleIcon />
            Cancel
          </Button>
        )}
      </div>

      <dl className="grid gap-4 px-4 pb-4">
        <Row label="Vehicle">
          {/* A rental cancelled before handover may not keep the vehicle
              visible, so don't link to a page that would be "not found". */}
          {b.status === "CANCELLED" && !b.handedOverAt ? (
            <span className="font-mono">{b.vehicle.registrationNumber}</span>
          ) : (
            <Link
              href={vehicleDetail(b.vehicle.id)}
              className="underline underline-offset-4"
            >
              {b.vehicle.registrationNumber}
            </Link>
          )}{" "}
          · {b.vehicle.make} {b.vehicle.model} · Class {b.vehicle.vehicleClass.code}
        </Row>
        <Parties booking={b} />
        <Row label="Planned">
          {formatDateTime(b.startsAt)} → {formatDateTime(b.endsAt)}
        </Row>
        <Row label="Handed over">
          <When at={b.handedOverAt} by={b.handedOverBy} />
          {b.handoverOdometerKm !== null && (
            <div className="tabular-nums">{formatKm(b.handoverOdometerKm)}</div>
          )}
        </Row>
        <Row label="Returned">
          <When at={b.returnedAt} by={b.returnedBy} />
          {b.returnOdometerKm !== null && (
            <div className="tabular-nums">{formatKm(b.returnOdometerKm)}</div>
          )}
        </Row>
        {b.distanceKm !== null && (
          <Row label="Distance">
            <span className="font-medium tabular-nums">{formatKm(b.distanceKm)}</span>
          </Row>
        )}
        {b.type !== "INTERNAL_LOAN" && <Pricing pricing={b} />}
        {b.cancelledAt && (
          <Row label="Cancelled">
            <When at={b.cancelledAt} by={b.cancelledBy} />
            {b.cancelReason && <div>{b.cancelReason}</div>}
          </Row>
        )}
        <Row label="Notes">
          {b.notes ?? <span className="text-muted-foreground">—</span>}
        </Row>
        <Row label="Booked">
          <When at={b.createdAt} by={b.createdBy} />
        </Row>
      </dl>

      <BookingEventDialog
        kind={kind}
        booking={b}
        event={dialog?.kind === "event" ? dialog.event : null}
        onOpenChange={close}
      />
      <EditBookingDialog
        kind={kind}
        booking={b}
        open={dialog?.kind === "edit"}
        onOpenChange={close}
      />
      <CancelBookingDialog
        kind={kind}
        booking={b}
        open={dialog?.kind === "cancel"}
        onOpenChange={close}
      />
    </>
  );
};

/** One loan or rental, with its handover / return / edit / cancel actions. */
export const BookingSheet = ({
  booking,
  onOpenChange,
}: {
  /** Null while closed. */
  booking: { kind: BookingKind; id: string } | null;
  onOpenChange: (open: boolean) => void;
}) => (
  <Sheet open={booking !== null} onOpenChange={onOpenChange}>
    <SheetContent className="w-full overflow-y-auto sm:max-w-md">
      {booking && (
        <BookingDetail
          key={`${booking.kind}-${booking.id}`}
          kind={booking.kind}
          id={booking.id}
        />
      )}
    </SheetContent>
  </Sheet>
);
