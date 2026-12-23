import { WrenchIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatCalendarDate, formatDate } from "@/lib/dates";
import { formatKm, serviceDue } from "@/lib/vehicles";
import { MAINTENANCE_TYPE_LABELS } from "@/shared/constants/vehicles";
import type { Vehicle } from "@/types/vehicle";
import { ServiceStatusChip } from "./vehicle-badges";

/** Last and next service, with the due-soon / overdue chip. */
export const ServiceSummaryCard = ({
  vehicle,
  onRecordService,
}: {
  vehicle: Vehicle;
  /** Omitted when the vehicle is read-only for the user. */
  onRecordService?: () => void;
}) => {
  const { service } = vehicle;
  const retired = vehicle.status === "RETIRED";

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2">
          Service reminders
          {!retired && <ServiceStatusChip vehicle={vehicle} />}
        </CardTitle>
        {onRecordService && (
          <CardAction>
            <Button size="sm" variant="outline" onClick={onRecordService}>
              <WrenchIcon />
              Record upcoming service
            </Button>
          </CardAction>
        )}
      </CardHeader>
      <CardContent>
        {service ? (
          <dl className="grid gap-4 sm:grid-cols-3">
            <div className="grid gap-1">
              <dt className="text-muted-foreground text-xs">Last service</dt>
              <dd className="text-sm font-medium">
                {MAINTENANCE_TYPE_LABELS[service.lastServiceType]},{" "}
                {formatDate(service.lastServiceAt)}
              </dd>
            </div>
            <div className="grid gap-1">
              <dt className="text-muted-foreground text-xs">
                Next service date
              </dt>
              <dd className="text-sm font-medium">
                {service.nextServiceDate ? (
                  <>
                    {formatCalendarDate(service.nextServiceDate)}
                    {!retired && serviceDue(service).date && (
                      <span className="text-muted-foreground font-normal">
                        {" "}
                        · {serviceDue(service).date}
                      </span>
                    )}
                  </>
                ) : (
                  "—"
                )}
              </dd>
            </div>
            <div className="grid gap-1">
              <dt className="text-muted-foreground text-xs">Next service km</dt>
              <dd className="text-sm font-medium tabular-nums">
                {service.nextServiceOdometerKm !== null ? (
                  <>
                    {formatKm(service.nextServiceOdometerKm)}
                    {!retired && serviceDue(service).km && (
                      <span className="text-muted-foreground font-normal">
                        {" "}
                        · {serviceDue(service).km}
                      </span>
                    )}
                  </>
                ) : (
                  "—"
                )}
              </dd>
            </div>
          </dl>
        ) : (
          <p className="text-muted-foreground text-sm">
            No service plan yet. Record a service with a next service date or km
            to get reminders.
          </p>
        )}
      </CardContent>
    </Card>
  );
};
