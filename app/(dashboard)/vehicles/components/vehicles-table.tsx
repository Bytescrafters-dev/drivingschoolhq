"use client";

import Link from "next/link";
import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
} from "@tanstack/react-table";
import { CheckIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { describeUsage, formatShortDate } from "@/lib/bookings";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatKm } from "@/lib/vehicles";
import { vehicleDetail } from "@/shared/constants/pageUrls";
import type { Vehicle } from "@/types/vehicle";
import { BookingFlags } from "./bookings/booking-badges";
import {
  ClassNotOfferedBadge,
  CertificateBadge,
  ComplianceChip,
  NextService,
  VehicleStatusBadge,
  isClassNotOffered,
} from "./vehicle-badges";
import {
  VehicleActionsMenu,
  type VehicleRowHandlers,
} from "./vehicle-actions-menu";

const HEADERS = [
  "Registration",
  "Class",
  "Make & model",
  "Status",
  "Odometer",
  "Revenue licence",
  "Insurance",
  "Next service",
  "Dual controls",
  "",
];

export const VehiclesTableSkeleton = () => (
  <div className="overflow-hidden rounded-lg border" aria-busy="true">
    <Table>
      <TableHeader>
        <TableRow>
          {HEADERS.map((h, i) => (
            <TableHead key={i}>{h}</TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {Array.from({ length: 5 }, (_, row) => (
          <TableRow key={row}>
            {HEADERS.map((_, col) => (
              <TableCell key={col}>
                <Skeleton className="h-5 w-full max-w-28" />
              </TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
    <span className="sr-only">Loading vehicles</span>
  </div>
);

type Props = VehicleRowHandlers & {
  vehicles: Vehicle[];
  busyId: string | null;
};

export const VehiclesTable = ({ vehicles, busyId, ...handlers }: Props) => {
  // One page of rows: rebuilding columns each render is fine.
  const columns: ColumnDef<Vehicle>[] = [
    {
      id: "registration",
      header: "Registration",
      cell: ({ row }) => {
        const v = row.original;
        return (
          <div className="flex flex-col items-start gap-1">
            <Link
              href={vehicleDetail(v.id)}
              className="font-mono font-medium whitespace-nowrap underline-offset-4 hover:underline"
            >
              {v.registrationNumber}
            </Link>
            {v.viewerAccess === "BORROWER" && (
              <Badge variant="outline">Borrowed</Badge>
            )}
            {v.ownershipType === "EXTERNAL" && (
              <Badge variant="outline">Rented in</Badge>
            )}
          </div>
        );
      },
    },
    {
      id: "class",
      header: "Class",
      cell: ({ row }) => (
        <span title={row.original.vehicleClass.name}>
          {row.original.vehicleClass.code}
        </span>
      ),
    },
    {
      id: "makeModel",
      header: "Make & model",
      cell: ({ row }) => {
        const v = row.original;
        return (
          <span>
            {v.make} {v.model}
            {v.year && <span className="text-muted-foreground"> · {v.year}</span>}
          </span>
        );
      },
    },
    {
      id: "status",
      header: "Status",
      cell: ({ row }) => {
        const v = row.original;
        const usage = describeUsage(v);
        const away = v.readiness.blockers.some(
          (b) => b.code === "VEHICLE_ON_LOAN" || b.code === "VEHICLE_RENTED_OUT",
        );
        const notOnRental = v.readiness.blockers.some(
          (b) => b.code === "VEHICLE_NOT_ON_RENTAL",
        );
        return (
          <div className="flex max-w-56 flex-col items-start gap-1">
            <div className="flex flex-wrap gap-1">
              <VehicleStatusBadge status={v.status} />
              {isClassNotOffered(v) && <ClassNotOfferedBadge />}
              {away && <Badge variant="secondary">Not available here</Badge>}
              {notOnRental && <Badge variant="secondary">Not on rental</Badge>}
              {v.usage && (
                <BookingFlags
                  overdue={v.usage.overdue}
                  handoverLate={v.usage.handoverLate}
                />
              )}
            </div>
            {usage && <span className="text-xs">{usage}</span>}
            {v.nextBooking && (
              <span className="text-muted-foreground text-xs">
                Booked from {formatShortDate(v.nextBooking.startsAt)}
              </span>
            )}
          </div>
        );
      },
    },
    {
      id: "odometer",
      header: "Odometer",
      cell: ({ row }) => (
        <span className="whitespace-nowrap tabular-nums">
          {formatKm(row.original.currentOdometerKm)}
        </span>
      ),
    },
    {
      id: "revenueLicence",
      header: "Revenue licence",
      cell: ({ row }) =>
        row.original.status === "RETIRED" ? (
          <span className="text-muted-foreground">—</span>
        ) : (
          <ComplianceChip vehicle={row.original} which="revenueLicence" />
        ),
    },
    {
      id: "insurance",
      header: "Insurance",
      cell: ({ row }) =>
        row.original.status === "RETIRED" ? (
          <span className="text-muted-foreground">—</span>
        ) : (
          <ComplianceChip vehicle={row.original} which="insurance" />
        ),
    },
    {
      id: "certificate",
      header: "DMT certificate",
      cell: ({ row }) => <CertificateBadge summary={row.original.trainingVehicleCertificate} />,
    },
    {
      id: "nextService",
      header: "Next service",
      cell: ({ row }) => <NextService vehicle={row.original} />,
    },
    {
      id: "dual",
      header: "Dual controls",
      cell: ({ row }) =>
        row.original.hasDualControls ? (
          <CheckIcon className="size-4" aria-label="Dual controls" />
        ) : (
          <span className="text-muted-foreground">
            <span aria-hidden>—</span>
            <span className="sr-only">No dual controls</span>
          </span>
        ),
    },
    {
      id: "actions",
      header: () => <span className="sr-only">Actions</span>,
      cell: ({ row }) => (
        <div className="flex justify-end">
          <VehicleActionsMenu
            vehicle={row.original}
            busy={busyId === row.original.id}
            {...handlers}
          />
        </div>
      ),
    },
  ];

  const table = useReactTable({
    data: vehicles,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getRowId: (row) => row.id,
  });

  return (
    <div className="overflow-x-auto rounded-lg border">
      <Table>
        <TableHeader>
          {table.getHeaderGroups().map((group) => (
            <TableRow key={group.id}>
              {group.headers.map((header) => (
                <TableHead key={header.id} className="whitespace-nowrap">
                  {flexRender(
                    header.column.columnDef.header,
                    header.getContext(),
                  )}
                </TableHead>
              ))}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>
          {table.getRowModel().rows.map((row) => (
            <TableRow key={row.id}>
              {row.getVisibleCells().map((cell) => (
                <TableCell key={cell.id} className="align-top">
                  {flexRender(cell.column.columnDef.cell, cell.getContext())}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
};
