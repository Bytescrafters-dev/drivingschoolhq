"use client";

import { useState } from "react";
import { PencilIcon, WrenchIcon } from "lucide-react";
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
import { useVehicleMaintenance } from "@/hooks/vehicles/useVehicles";
import { formatCalendarDate, formatDateTime } from "@/lib/dates";
import { formatKm, formatLkr } from "@/lib/vehicles";
import {
  MAINTENANCE_TYPES,
  MAINTENANCE_TYPE_LABELS,
} from "@/shared/constants/vehicles";
import type { MaintenanceRecord, MaintenanceType } from "@/types/vehicle";

const ALL = "all";
const DEFAULT_SIZE = 10;
const dash = <span className="text-muted-foreground">—</span>;

export const MaintenanceCard = ({
  vehicleId,
  onRecord,
  onEdit,
}: {
  vehicleId: string;
  /** Omitted when the vehicle is read-only for the user. */
  onRecord?: () => void;
  onEdit?: (record: MaintenanceRecord) => void;
}) => {
  const [type, setType] = useState<MaintenanceType | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_SIZE);
  const history = useVehicleMaintenance(vehicleId, { type, page, pageSize });

  let body;
  if (history.isPending) {
    body = (
      <div className="grid gap-2" aria-busy="true">
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} className="h-8 w-full" />
        ))}
        <span className="sr-only">Loading maintenance history</span>
      </div>
    );
  } else if (history.isError) {
    body = (
      <div className="flex items-center gap-3 text-sm">
        <span className="text-muted-foreground">
          Couldn&apos;t load the maintenance history.
        </span>
        <Button
          variant="outline"
          size="sm"
          onClick={() => history.refetch()}
          disabled={history.isFetching}
        >
          Retry
        </Button>
      </div>
    );
  } else if (history.data.items.length === 0) {
    body = (
      <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed p-8 text-center">
        <WrenchIcon className="text-muted-foreground size-6" aria-hidden />
        <p className="text-sm font-medium">
          {type
            ? `No ${MAINTENANCE_TYPE_LABELS[type].toLowerCase()} records.`
            : "No maintenance recorded yet."}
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
                <TableHead>Date</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Description</TableHead>
                <TableHead className="text-right">Odometer</TableHead>
                <TableHead>Provider</TableHead>
                <TableHead className="text-right">Cost</TableHead>
                <TableHead>Next service</TableHead>
                <TableHead>Recorded by</TableHead>
                {onEdit && (
                  <TableHead>
                    <span className="sr-only">Actions</span>
                  </TableHead>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {history.data.items.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="align-top whitespace-nowrap">
                    {formatDateTime(r.performedAt)}
                  </TableCell>
                  <TableCell className="align-top whitespace-nowrap">
                    {MAINTENANCE_TYPE_LABELS[r.maintenanceType]}
                  </TableCell>
                  <TableCell className="max-w-72 align-top whitespace-normal">
                    <p className="line-clamp-2" title={r.description}>
                      {r.description}
                    </p>
                    {r.notes && (
                      <p
                        className="text-muted-foreground line-clamp-1 text-xs"
                        title={r.notes}
                      >
                        {r.notes}
                      </p>
                    )}
                  </TableCell>
                  <TableCell className="text-right align-top whitespace-nowrap tabular-nums">
                    {r.odometerKm === null ? dash : formatKm(r.odometerKm)}
                  </TableCell>
                  <TableCell className="align-top">
                    {r.serviceProvider ?? dash}
                  </TableCell>
                  <TableCell className="text-right align-top whitespace-nowrap tabular-nums">
                    {r.cost === null ? dash : formatLkr(r.cost)}
                  </TableCell>
                  <TableCell className="align-top whitespace-nowrap">
                    {r.nextServiceDate || r.nextServiceOdometerKm !== null ? (
                      <span className="flex flex-col">
                        {r.nextServiceDate && (
                          <span>{formatCalendarDate(r.nextServiceDate)}</span>
                        )}
                        {r.nextServiceOdometerKm !== null && (
                          <span className="tabular-nums">
                            {formatKm(r.nextServiceOdometerKm)}
                          </span>
                        )}
                      </span>
                    ) : (
                      dash
                    )}
                  </TableCell>
                  <TableCell className="align-top">
                    {r.recordedBy?.fullName ?? dash}
                  </TableCell>
                  {onEdit && (
                    <TableCell className="text-right align-top">
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Edit maintenance from ${formatDateTime(r.performedAt)}`}
                        onClick={() => onEdit(r)}
                      >
                        <PencilIcon />
                      </Button>
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <ListPagination
          id="maintenance-page-size"
          page={history.data.page}
          pageSize={history.data.pageSize}
          total={history.data.total}
          disabled={history.isFetching}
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
        <CardTitle>Maintenance</CardTitle>
        <CardDescription>
          Completed services, repairs and inspections, newest first.
        </CardDescription>
        {onRecord && (
          <CardAction>
            <Button size="sm" onClick={onRecord}>
              <WrenchIcon />
              Record maintenance
            </Button>
          </CardAction>
        )}
      </CardHeader>
      <CardContent className="grid gap-4">
        <Select
          value={type ?? ALL}
          onValueChange={(v) => {
            setType(v === ALL ? null : (v as MaintenanceType));
            setPage(1);
          }}
        >
          <SelectTrigger className="w-full sm:w-52" aria-label="Filter by type">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All types</SelectItem>
            {MAINTENANCE_TYPES.map((t) => (
              <SelectItem key={t} value={t}>
                {MAINTENANCE_TYPE_LABELS[t]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {body}
      </CardContent>
    </Card>
  );
};
