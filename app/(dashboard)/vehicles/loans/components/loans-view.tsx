"use client";

import Link from "next/link";
import { ArrowRightLeftIcon } from "lucide-react";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
import { useLoans } from "@/hooks/vehicles/useVehicleBookings";
import { formatPeriod } from "@/lib/bookings";
import { formatKm } from "@/lib/vehicles";
import { DEFAULT_PAGE_SIZE } from "@/shared/constants/common";
import { VEHICLES } from "@/shared/constants/pageUrls";
import { TenantPermission } from "@/shared/constants/permissions";
import type { LoanDirection, VehicleLoan } from "@/types/vehicle-booking";
import {
  BookingFlags,
  BookingStatusBadge,
} from "../../components/bookings/booking-badges";
import {
  BookingListEmpty,
  BookingListError,
  BookingListSkeleton,
  BookingStatusFilter,
} from "../../components/bookings/booking-list-parts";
import { BookingSheet } from "../../components/bookings/booking-sheet";
import { useBookingListUrl } from "../../components/bookings/use-booking-list-url";

const parseDirection = (value: string | null): LoanDirection | null =>
  value === "IN" || value === "OUT" ? value : null;

const LoansTable = ({
  loans,
  branchId,
  onOpen,
}: {
  loans: VehicleLoan[];
  branchId: string | undefined;
  onOpen: (loan: VehicleLoan) => void;
}) => (
  <div className="overflow-x-auto rounded-lg border">
    <Table>
      <TableHeader className="bg-muted">
        <TableRow>
          <TableHead>Vehicle</TableHead>
          <TableHead>Direction</TableHead>
          <TableHead>Period</TableHead>
          <TableHead>Status</TableHead>
          <TableHead className="text-right">Distance</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {loans.map((loan) => {
          const lent = loan.lenderBranch.id === branchId;
          return (
            <TableRow key={loan.id}>
              <TableCell className="align-top">
                <button
                  type="button"
                  className="font-mono font-medium underline-offset-4 hover:underline"
                  onClick={() => onOpen(loan)}
                >
                  {loan.vehicle.registrationNumber}
                </button>
                <div className="text-muted-foreground text-xs">
                  {loan.vehicle.make} {loan.vehicle.model} · Class{" "}
                  {loan.vehicle.vehicleClass.code}
                </div>
              </TableCell>
              <TableCell className="align-top">
                {lent
                  ? `Lent to ${loan.borrowerBranch.name}`
                  : `Borrowed from ${loan.lenderBranch.name}`}
              </TableCell>
              <TableCell className="align-top whitespace-nowrap">
                {formatPeriod(loan.startsAt, loan.endsAt)}
              </TableCell>
              <TableCell className="align-top">
                <div className="flex flex-wrap gap-1">
                  <BookingStatusBadge status={loan.status} />
                  <BookingFlags overdue={loan.overdue} handoverLate={loan.handoverLate} />
                </div>
              </TableCell>
              <TableCell className="text-right align-top whitespace-nowrap tabular-nums">
                {loan.distanceKm === null ? "—" : formatKm(loan.distanceKm)}
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  </div>
);

export const LoansView = () => {
  const { state, update } = useBookingListUrl();
  const direction = parseDirection(state.get("direction"));
  const { hasPermission } = usePermissions();
  const canView = hasPermission(TenantPermission.VEHICLES_VIEW);
  const { branch, branchId } = useActiveBranch();
  const list = useLoans(
    {
      direction,
      status: state.status,
      page: state.page,
      pageSize: state.pageSize,
    },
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
        title={`Loans — ${branch?.name ?? "this branch"}`}
        description="Vehicles this branch lends to, or borrows from, other branches."
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs
          value={direction ?? "ALL"}
          onValueChange={(v) => update({ direction: v === "ALL" ? null : v })}
        >
          <TabsList>
            <TabsTrigger value="ALL">All</TabsTrigger>
            <TabsTrigger value="OUT">Lent out</TabsTrigger>
            <TabsTrigger value="IN">Borrowed</TabsTrigger>
          </TabsList>
        </Tabs>
        <BookingStatusFilter
          value={state.status}
          onChange={(v) => update({ status: v })}
        />
      </div>

      {list.isPending ? (
        <BookingListSkeleton label="Loading loans" />
      ) : list.isError ? (
        <BookingListError
          what="loans"
          onRetry={() => list.refetch()}
          retrying={list.isFetching}
        />
      ) : list.data.items.length === 0 ? (
        <BookingListEmpty
          icon={
            <ArrowRightLeftIcon className="text-muted-foreground size-6" aria-hidden />
          }
        >
          <p className="font-medium">
            {state.status || direction ? "No loans match these filters." : "No loans yet."}
          </p>
          <p className="text-muted-foreground text-sm">
            Loans are booked from a vehicle&apos;s page in{" "}
            <Link href={VEHICLES} className="underline underline-offset-4">
              Fleet
            </Link>
            .
          </p>
        </BookingListEmpty>
      ) : (
        <div className="flex flex-col gap-4">
          <LoansTable
            loans={list.data.items}
            branchId={branchId}
            onOpen={(loan) => update({ view: loan.id })}
          />
          <ListPagination
            id="loans-page-size"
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
        booking={state.viewId ? { kind: "loan", id: state.viewId } : null}
        onOpenChange={(open) => !open && update({ view: null })}
      />
    </div>
  );
};

