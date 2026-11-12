"use client";

import Link from "next/link";
import {
  ArchiveIcon,
  ExternalLinkIcon,
  GaugeIcon,
  MoreHorizontalIcon,
  RotateCcwIcon,
  ToggleRightIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { vehicleDetail } from "@/shared/constants/pageUrls";
import {
  SETTABLE_VEHICLE_STATUSES,
  VEHICLE_STATUS_LABELS,
} from "@/shared/constants/vehicles";
import type { SettableVehicleStatus, Vehicle } from "@/types/vehicle";

export type VehicleRowHandlers = {
  onRecordReading: (vehicle: Vehicle) => void;
  onSetStatus: (vehicle: Vehicle, status: SettableVehicleStatus) => void;
  onRetire: (vehicle: Vehicle) => void;
  onReactivate: (vehicle: Vehicle) => void;
};

/** Row actions; shown from the vehicle's `canOperate` / `canManage` flags. */
export const VehicleActionsMenu = ({
  vehicle,
  busy,
  onRecordReading,
  onSetStatus,
  onRetire,
  onReactivate,
}: VehicleRowHandlers & { vehicle: Vehicle; busy: boolean }) => {
  const retired = vehicle.status === "RETIRED";
  const canOperate = vehicle.canOperate && !retired;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={`Actions for ${vehicle.registrationNumber}`}
          disabled={busy}
        >
          <MoreHorizontalIcon />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuItem asChild>
          <Link href={vehicleDetail(vehicle.id)}>
            <ExternalLinkIcon />
            Open
          </Link>
        </DropdownMenuItem>
        {canOperate && (
          <>
            <DropdownMenuItem onSelect={() => onRecordReading(vehicle)}>
              <GaugeIcon />
              Record reading
            </DropdownMenuItem>
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>
                <ToggleRightIcon />
                Set status
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent>
                <DropdownMenuRadioGroup
                  value={vehicle.status}
                  onValueChange={(value) => {
                    if (value !== vehicle.status) {
                      onSetStatus(vehicle, value as SettableVehicleStatus);
                    }
                  }}
                >
                  {SETTABLE_VEHICLE_STATUSES.map((status) => (
                    <DropdownMenuRadioItem key={status} value={status}>
                      {VEHICLE_STATUS_LABELS[status]}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuSubContent>
            </DropdownMenuSub>
          </>
        )}
        {vehicle.canManage && (
          <>
            <DropdownMenuSeparator />
            {retired ? (
              <DropdownMenuItem onSelect={() => onReactivate(vehicle)}>
                <RotateCcwIcon />
                Reactivate
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem
                variant="destructive"
                onSelect={() => onRetire(vehicle)}
              >
                <ArchiveIcon />
                Retire
              </DropdownMenuItem>
            )}
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
