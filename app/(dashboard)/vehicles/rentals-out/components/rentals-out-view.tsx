"use client";

import Link from "next/link";
import { HandCoinsIcon } from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ListPagination } from "@/components/common/list-pagination";
import { NoPermissionState } from "@/components/common/no-permission-state";
import { PageSectionHeader } from "@/components/common/page-section-header";
import { useActiveBranch } from "@/components/branches/active-branch-provider";
import { usePermissions } from "@/hooks/auth/usePermissions";
import { useRentalsOut } from "@/hooks/vehicles/useVehicleBookings";
import { formatPeriod } from "@/lib/bookings";
import { formatLkr } from "@/lib/vehicles";
import { RATE_TYPE_LABELS } from "@/shared/constants/bookings";
import { DEFAULT_PAGE_SIZE } from "@/shared/constants/common";
import { VEHICLES } from "@/shared/constants/pageUrls";
import { TenantPermission } from "@/shared/constants/permissions";
import type { VehicleRentalOut } from "@/types/vehicle-booking";
import {
  BookingFlags,
  BookingStatusBadge,
} from "../../components/bookings/booking-badges";
import {
  BookingListEmpty,
  BookingListError,
  BookingListSkeleton,
  BookingStatusFilter,
  RentalAmount,
} from "../../components/bookings/booking-list-parts";
import { BookingSheet } from "../../components/bookings/booking-sheet";
import { useBookingListUrl } from "../../components/bookings/use-booking-list-url";

const RentalsTable = ({
  rentals,
  onOpen,
}: {
  rentals: VehicleRentalOut[];
  onOpen: (rental: VehicleRentalOut) => void;
}) => (
  <div className="overflow-x-auto rounded-lg border">
    <Table>
      <TableHeader className="bg-muted">
        <TableRow>
          <TableHead>Vehicle</TableHead>
          <TableHead>Renter</TableHead>
          <TableHead>Period</TableHead>
          <TableHead>Rate</TableHead>
          <TableHead className="text-right">Amount</TableHead>
          <TableHead>Status</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rentals.map((r) => (
          <TableRow key={r.id}>
            <TableCell className="align-top">
              <button
                type="button"
                className="font-mono font-medium underline-offset-4 hover:underline"
                onClick={() => onOpen(r)}
              >
                {r.vehicle.registrationNumber}
              </button>
              <div className="text-muted-foreground text-xs">
                {r.vehicle.make} {r.vehicle.model}
              </div>
            </TableCell>
            <TableCell className="align-top">
              {r.renter.name}
              {r.renter.phone && (
                <div className="text-muted-foreground text-xs">{r.renter.phone}</div>
              )}
            </TableCell>
            <TableCell className="align-top whitespace-nowrap">
              {formatPeriod(r.startsAt, r.endsAt)}
            </TableCell>
            <TableCell className="align-top whitespace-nowrap">
              {RATE_TYPE_LABELS[r.rateType]}
              {r.rateType !== "FREE" && (
                <div className="text-muted-foreground text-xs">
                  {formatLkr(r.rateAmount)}
                </div>
              )}
            </TableCell>
            <TableCell className="text-right align-top whitespace-nowrap tabular-nums">
              <RentalAmount pricing={r} />
            </TableCell>
            <TableCell className="align-top">
              <div className="flex flex-wrap gap-1">
                <BookingStatusBadge status={r.status} />
                <BookingFlags overdue={r.overdue} handoverLate={r.handoverLate} />
              </div>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  </div>
);

export const RentalsOutView = () => {
  const { state, update } = useBookingListUrl();
  const { hasPermission } = usePermissions();
  const canView = hasPermission(TenantPermission.VEHICLES_VIEW);
  const { branch } = useActiveBranch();
  const list = useRentalsOut(
    { status: state.status, page: state.page, pageSize: state.pageSize },
    canView,
  );

  if (!canView) {
    return (
      <NoPermissionState message="Ask your school owner or admin for access to vehicles." />
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <PageSectionHeader
        title={`Rentals out — ${branch?.name ?? "this branch"}`}
        description="This branch's vehicles rented to outside parties."
      />

      <BookingStatusFilter
        value={state.status}
        onChange={(v) => update({ status: v })}
      />

      {list.isPending ? (
        <BookingListSkeleton label="Loading rentals" />
      ) : list.isError ? (
        <BookingListError
          what="rentals"
          onRetry={() => list.refetch()}
          retrying={list.isFetching}
        />
      ) : list.data.items.length === 0 ? (
        <BookingListEmpty
          icon={<HandCoinsIcon className="text-muted-foreground size-6" aria-hidden />}
        >
          <p className="font-medium">
            {state.status ? "No rentals with this status." : "No rentals out yet."}
          </p>
          <p className="text-muted-foreground text-sm">
            Rentals are booked from a vehicle&apos;s page in{" "}
            <Link href={VEHICLES} className="underline underline-offset-4">
              Fleet
            </Link>
            .
          </p>
        </BookingListEmpty>
      ) : (
        <div className="flex flex-col gap-4">
          <RentalsTable
            rentals={list.data.items}
            onOpen={(r) => update({ view: r.id })}
          />
          <ListPagination
            id="rentals-out-page-size"
            page={list.data.page}
            pageSize={list.data.pageSize}
            total={list.data.total}
            disabled={list.isFetching}
            onPageChange={(page) => update({ page: String(page) })}
            onPageSizeChange={(size) =>
              update({ size: size === DEFAULT_PAGE_SIZE ? null : String(size) })
            }
          />
        </div>
      )}

      <BookingSheet
        booking={state.viewId ? { kind: "rentalOut", id: state.viewId } : null}
        onOpenChange={(open) => !open && update({ view: null })}
      />
    </div>
  );
};
