"use client";

import Link from "next/link";
import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
} from "@tanstack/react-table";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatCustomerPhone } from "@/lib/customers";
import { customerDetail } from "@/shared/constants/pageUrls";
import type { CustomerSummary } from "@/types/customer";
import {
  CustomerIdentity,
  CustomerStatusBadge,
  SpecialAssessmentBadge,
} from "@/components/customers/customer-badges";

const HEADERS = [
  "Customer no.",
  "Name",
  "NIC / passport",
  "Phone",
  "Registered at",
  "Status",
];

export const CustomersTableSkeleton = () => (
  <div className="overflow-hidden rounded-lg border" aria-busy="true">
    <Table>
      <TableHeader>
        <TableRow>
          {HEADERS.map((h) => (
            <TableHead key={h}>{h}</TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {Array.from({ length: 6 }, (_, row) => (
          <TableRow key={row}>
            {HEADERS.map((h) => (
              <TableCell key={h}>
                <Skeleton className="h-5 w-full max-w-32" />
              </TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
    <span className="sr-only">Loading customers</span>
  </div>
);

const columns: ColumnDef<CustomerSummary>[] = [
  {
    id: "number",
    header: "Customer no.",
    cell: ({ row }) => (
      <Link
        href={customerDetail(row.original.id)}
        className="font-mono font-medium whitespace-nowrap underline-offset-4 hover:underline"
      >
        {row.original.customerNumber}
      </Link>
    ),
  },
  {
    id: "name",
    header: "Name",
    cell: ({ row }) => {
      const c = row.original;
      return (
        <div className="grid gap-0.5">
          <span className="flex items-center gap-2">
            <span className="font-medium">{c.nameWithInitials}</span>
            {c.requiresSpecialDrivingAssessment && <SpecialAssessmentBadge />}
          </span>
          <span className="text-muted-foreground text-xs">
            {c.otherNames} {c.lastName}
          </span>
        </div>
      );
    },
  },
  {
    id: "identity",
    header: "NIC / passport",
    cell: ({ row }) => (
      <CustomerIdentity
        nicNumber={row.original.nicNumber}
        passportNumber={row.original.passportNumber}
        passportCountry={row.original.passportCountry}
      />
    ),
  },
  {
    id: "phone",
    header: "Phone",
    cell: ({ row }) => (
      <span className="whitespace-nowrap tabular-nums">
        {formatCustomerPhone(row.original.phone)}
      </span>
    ),
  },
  {
    id: "branch",
    header: "Registered at",
    cell: ({ row }) => row.original.registeredBranch.name,
  },
  {
    id: "status",
    header: "Status",
    cell: ({ row }) => <CustomerStatusBadge status={row.original.status} />,
  },
];

export const CustomersTable = ({
  customers,
}: {
  customers: CustomerSummary[];
}) => {
  const table = useReactTable({
    data: customers,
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
