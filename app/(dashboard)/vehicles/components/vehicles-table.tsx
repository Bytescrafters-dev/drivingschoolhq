"use client";

import Link from "next/link";
import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
} from "@tanstack/react-table";
import { CheckIcon } from "lucide-react";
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
import {
  ClassNotOfferedBadge,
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
      <TableHeader className="bg-muted">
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
      cell: ({ row }) => (
        <Link
          href={vehicleDetail(row.original.id)}
          className="font-mono font-medium whitespace-nowrap underline-offset-4 hover:underline"
        >
          {row.original.registrationNumber}
        </Link>
      ),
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
      cell: ({ row }) => (
        <div className="flex flex-col items-start gap-1">
          <VehicleStatusBadge status={row.original.status} />
          {isClassNotOffered(row.original) && <ClassNotOfferedBadge />}
        </div>
      ),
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
        <TableHeader className="bg-muted">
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
