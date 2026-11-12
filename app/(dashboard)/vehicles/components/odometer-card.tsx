"use client";

import { useState } from "react";
import { GaugeIcon, PencilLineIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
import { useVehicleOdometer } from "@/hooks/vehicles/useVehicles";
import { formatDateTime } from "@/lib/dates";
import { formatKm } from "@/lib/vehicles";
import { ODOMETER_SOURCE_LABELS } from "@/shared/constants/vehicles";
import type { Vehicle } from "@/types/vehicle";

const PAGE_SIZE = 10;

const History = ({ vehicleId }: { vehicleId: string }) => {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(PAGE_SIZE);
  const history = useVehicleOdometer(vehicleId, page, pageSize);

  if (history.isPending) {
    return (
      <div className="grid gap-2" aria-busy="true">
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} className="h-8 w-full" />
        ))}
        <span className="sr-only">Loading odometer history</span>
      </div>
    );
  }
  if (history.isError) {
    return (
      <div className="flex items-center gap-3 text-sm">
        <span className="text-muted-foreground">
          Couldn&apos;t load the history.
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
  }
  if (history.data.items.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">No readings recorded yet.</p>
    );
  }

  return (
    <div className="grid gap-4">
      <div className="overflow-x-auto rounded-lg border">
        <Table>
          <TableHeader className="bg-muted">
            <TableRow>
              <TableHead>Date</TableHead>
              <TableHead className="text-right">Reading</TableHead>
              <TableHead>Source</TableHead>
              <TableHead>Notes</TableHead>
              <TableHead>Recorded by</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {history.data.items.map((r) => (
              <TableRow key={r.id}>
                <TableCell className="whitespace-nowrap">
                  {formatDateTime(r.recordedAt)}
                </TableCell>
                <TableCell className="text-right whitespace-nowrap tabular-nums">
                  {formatKm(r.readingKm)}
                </TableCell>
                <TableCell>
                  {r.sourceType === "CORRECTION" ? (
                    <Badge variant="outline">Correction</Badge>
                  ) : (
                    ODOMETER_SOURCE_LABELS[r.sourceType] ?? r.sourceType
                  )}
                </TableCell>
                <TableCell className="max-w-64 break-words whitespace-normal">
                  {r.notes ?? <span className="text-muted-foreground">—</span>}
                </TableCell>
                <TableCell>
                  {r.recordedBy?.fullName ?? (
                    <span className="text-muted-foreground">—</span>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <ListPagination
        id="odometer-page-size"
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
};

export const OdometerCard = ({
  vehicle,
  onRecord,
  onCorrect,
}: {
  vehicle: Vehicle;
  /** Omitted when the user can't operate the vehicle. */
  onRecord?: () => void;
  onCorrect?: () => void;
}) => (
  <Card>
    <CardHeader>
      <CardTitle>Odometer</CardTitle>
      <CardDescription>
        Current:{" "}
        <span className="text-foreground font-medium tabular-nums">
          {formatKm(vehicle.currentOdometerKm)}
        </span>
      </CardDescription>
      {(onRecord || onCorrect) && (
        <CardAction className="flex flex-wrap gap-2">
          {onRecord && (
            <Button size="sm" onClick={onRecord}>
              <GaugeIcon />
              Record reading
            </Button>
          )}
          {onCorrect && vehicle.currentOdometerKm !== null && (
            <Button size="sm" variant="ghost" onClick={onCorrect}>
              <PencilLineIcon />
              Correct reading
            </Button>
          )}
        </CardAction>
      )}
    </CardHeader>
    <CardContent>
      <History vehicleId={vehicle.id} />
    </CardContent>
  </Card>
);
