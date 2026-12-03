"use client";

import { useState } from "react";
import Link from "next/link";
import { BusIcon, PlusIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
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
import { useRentalsIn } from "@/hooks/vehicles/useVehicleBookings";
import { formatPeriod } from "@/lib/bookings";
import { formatKm, formatLkr } from "@/lib/vehicles";
import { RATE_TYPE_LABELS } from "@/shared/constants/bookings";
import { DEFAULT_PAGE_SIZE } from "@/shared/constants/common";
import { vehicleDetail } from "@/shared/constants/pageUrls";
import { TenantPermission } from "@/shared/constants/permissions";
import type { VehicleRentalIn } from "@/types/vehicle-booking";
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
import { RentInDialog } from "../../components/bookings/rent-in-dialog";
import { useBookingListUrl } from "../../components/bookings/use-booking-list-url";

const RentalsTable = ({
  rentals,
  onOpen,
}: {
  rentals: VehicleRentalIn[];
  onOpen: (rental: VehicleRentalIn) => void;
}) => (
  <div className="overflow-x-auto rounded-lg border">
    <Table>
      <TableHeader className="bg-muted">
        <TableRow>
          <TableHead>Vehicle</TableHead>
          <TableHead>Provider</TableHead>
          <TableHead>Period</TableHead>
          <TableHead>Rate</TableHead>
          <TableHead className="text-right">Amount</TableHead>
          <TableHead className="text-right">Distance</TableHead>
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
                {r.vehicle.make} {r.vehicle.model} · Class{" "}
                {r.vehicle.vehicleClass.code}
                {/* Cancelled before handover: the vehicle may not be visible. */}
                {!(r.status === "CANCELLED" && !r.handedOverAt) && (
                  <>
                    {" · "}
                    <Link
                      href={vehicleDetail(r.vehicle.id)}
                      className="underline underline-offset-4"
                    >
                      Vehicle
                    </Link>
                  </>
                )}
              </div>
            </TableCell>
            <TableCell className="align-top">
              {r.provider.name}
              {r.provider.contact && (
                <div className="text-muted-foreground text-xs">
                  {r.provider.contact}
                </div>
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
            <TableCell className="text-right align-top whitespace-nowrap tabular-nums">
              {r.distanceKm === null ? "—" : formatKm(r.distanceKm)}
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

export const RentalsInView = () => {
  const { state, update } = useBookingListUrl();
  const { hasPermission, canWrite } = usePermissions();
  const canView = hasPermission(TenantPermission.VEHICLES_VIEW);
  const canManage = canWrite(TenantPermission.VEHICLES_MANAGE);
  const { branch } = useActiveBranch();
  const [renting, setRenting] = useState(false);
  const list = useRentalsIn(
    { status: state.status, page: state.page, pageSize: state.pageSize },
    canView,
  );

  if (!canView) {
    return (
      <NoPermissionState message="Ask your school owner or admin for access to vehicles." />
    );
  }

  const branchName = branch?.name ?? "this branch";
  const rentButton = canManage && (
    <Button onClick={() => setRenting(true)}>
      <PlusIcon />
      Rent a vehicle
    </Button>
  );

  return (
    <div className="flex flex-col gap-6">
      <PageSectionHeader
        title={`Rentals in — ${branchName}`}
        description="Outside vehicles this branch rents, e.g. a bus for a training day."
        actions={rentButton}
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
          icon={<BusIcon className="text-muted-foreground size-6" aria-hidden />}
        >
          <p className="font-medium">
            {state.status ? "No rentals with this status." : "No rentals in yet."}
          </p>
          {!state.status && rentButton && <div className="mt-2">{rentButton}</div>}
        </BookingListEmpty>
      ) : (
        <div className="flex flex-col gap-4">
          <RentalsTable
            rentals={list.data.items}
            onOpen={(r) => update({ view: r.id })}
          />
          <ListPagination
            id="rentals-in-page-size"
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

      <RentInDialog
        open={renting}
        onOpenChange={setRenting}
        branchName={branchName}
        onBooked={(rental) => {
          toast.success(
            `${rental.vehicle.registrationNumber} booked from ${rental.provider.name}`,
          );
          update({ view: rental.id });
        }}
      />
      <BookingSheet
        booking={state.viewId ? { kind: "rentalIn", id: state.viewId } : null}
        onOpenChange={(open) => !open && update({ view: null })}
      />
    </div>
  );
};
