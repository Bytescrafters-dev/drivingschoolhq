"use client";

import { useState } from "react";
import { ArrowRightLeftIcon, CalendarClockIcon, HandCoinsIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ListPagination } from "@/components/common/list-pagination";
import { useVehicleBookings } from "@/hooks/vehicles/useVehicleBookings";
import { bookingCounterparty, formatPeriod } from "@/lib/bookings";
import {
  BOOKING_KIND_OF_TYPE,
  BOOKING_STATUSES,
  BOOKING_STATUS_LABELS,
  BOOKING_TYPE_LABELS,
} from "@/shared/constants/bookings";
import type { BookingKind, BookingStatus } from "@/types/vehicle-booking";
import { BookingFlags, BookingStatusBadge } from "./booking-badges";

const ALL = "all";

/** The vehicle's loans and rentals (one timeline), newest start first. */
export const BookingsCard = ({
  vehicleId,
  onOpenBooking,
  onLend,
  onRentOut,
}: {
  vehicleId: string;
  onOpenBooking: (booking: { kind: BookingKind; id: string }) => void;
  /** Omitted when the user can't book from here. */
  onLend?: () => void;
  onRentOut?: () => void;
}) => {
  const [status, setStatus] = useState<BookingStatus | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const list = useVehicleBookings(vehicleId, { status, page, pageSize });

  let body;
  if (list.isPending) {
    body = (
      <div className="grid gap-2" aria-busy="true">
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} className="h-8 w-full" />
        ))}
        <span className="sr-only">Loading bookings</span>
      </div>
    );
  } else if (list.isError) {
    body = (
      <div className="flex items-center gap-3 text-sm">
        <span className="text-muted-foreground">Couldn&apos;t load bookings.</span>
        <Button
          variant="outline"
          size="sm"
          onClick={() => list.refetch()}
          disabled={list.isFetching}
        >
          Retry
        </Button>
      </div>
    );
  } else if (list.data.items.length === 0) {
    body = (
      <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed p-8 text-center">
        <CalendarClockIcon className="text-muted-foreground size-6" aria-hidden />
        <p className="text-sm font-medium">
          {status ? "No bookings with this status." : "No loans or rentals yet."}
        </p>
      </div>
    );
  } else {
    body = (
      <div className="grid gap-4">
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader className="bg-muted">
              <TableRow>
                <TableHead>Type</TableHead>
                <TableHead>With</TableHead>
                <TableHead>Period</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.data.items.map((b) => (
                <TableRow key={b.id}>
                  <TableCell className="whitespace-nowrap">
                    <button
                      type="button"
                      className="font-medium underline-offset-4 hover:underline"
                      onClick={() =>
                        onOpenBooking({ kind: BOOKING_KIND_OF_TYPE[b.type], id: b.id })
                      }
                    >
                      {BOOKING_TYPE_LABELS[b.type]}
                    </button>
                  </TableCell>
                  <TableCell>{bookingCounterparty(b)}</TableCell>
                  <TableCell className="whitespace-nowrap">
                    {formatPeriod(b.startsAt, b.endsAt)}
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      <BookingStatusBadge status={b.status} />
                      <BookingFlags overdue={b.overdue} handoverLate={b.handoverLate} />
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <ListPagination
          id="bookings-page-size"
          page={list.data.page}
          pageSize={list.data.pageSize}
          total={list.data.total}
          disabled={list.isFetching}
          onPageChange={setPage}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setPage(1);
          }}
        />
      </div>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Loans &amp; rentals</CardTitle>
        <CardDescription>
          Periods the vehicle is away from its home branch.
        </CardDescription>
        {(onLend || onRentOut) && (
          <CardAction className="flex flex-wrap gap-2">
            {onLend && (
              <Button size="sm" variant="outline" onClick={onLend}>
                <ArrowRightLeftIcon />
                Lend to branch
              </Button>
            )}
            {onRentOut && (
              <Button size="sm" variant="outline" onClick={onRentOut}>
                <HandCoinsIcon />
                Rent out
              </Button>
            )}
          </CardAction>
        )}
      </CardHeader>
      <CardContent className="grid gap-4">
        <Select
          value={status ?? ALL}
          onValueChange={(v) => {
            setStatus(v === ALL ? null : (v as BookingStatus));
            setPage(1);
          }}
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
        {body}
      </CardContent>
    </Card>
  );
};
