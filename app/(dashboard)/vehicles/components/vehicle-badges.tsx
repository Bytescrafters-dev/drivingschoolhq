import { AlertTriangleIcon, CircleAlertIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { AMBER_BADGE, daysLeftLabel } from "@/components/licences/expiry";
import { formatCalendarDate } from "@/lib/dates";
import { certificateStatusText, formatKm, serviceDue, serviceWarning } from "@/lib/vehicles";
import { VEHICLE_STATUS_LABELS } from "@/shared/constants/vehicles";
import type { TrainingCertificateSummary, Vehicle, VehicleStatus } from "@/types/vehicle";

export const VehicleStatusBadge = ({ status }: { status: VehicleStatus }) => {
  const label = VEHICLE_STATUS_LABELS[status];
  switch (status) {
    case "ACTIVE":
      return <Badge variant="success">{label}</Badge>;
    case "MAINTENANCE":
      return <Badge className={AMBER_BADGE}>{label}</Badge>;
    case "UNAVAILABLE":
      return <Badge variant="danger">{label}</Badge>;
    default:
      return (
        <Badge variant="outline" className="text-muted-foreground">
          {label}
        </Badge>
      );
  }
};

export const ClassNotOfferedBadge = () => (
  <Badge variant="destructive">Class not offered</Badge>
);

export const isClassNotOffered = (vehicle: Vehicle) =>
  vehicle.readiness.blockers.some(
    (b) => b.code === "VEHICLE_CLASS_NOT_OFFERED",
  );

export type ComplianceKind = "revenueLicence" | "insurance";

type ComplianceState =
  | { kind: "missing" }
  | { kind: "expired"; date: string }
  | { kind: "expiring"; date: string; daysLeft: number }
  | { kind: "ok"; date: string | null };

/** Warning state of the revenue licence or insurance, from `readiness`. */
export const complianceState = (
  vehicle: Vehicle,
  which: ComplianceKind,
): ComplianceState => {
  const prefix = which === "revenueLicence" ? "REVENUE_LICENCE" : "INSURANCE";
  for (const w of vehicle.readiness.warnings) {
    if (w.code === `${prefix}_NOT_RECORDED`) return { kind: "missing" };
    if (
      (w.code === "REVENUE_LICENCE_EXPIRED" ||
        w.code === "INSURANCE_EXPIRED") &&
      w.code.startsWith(prefix)
    ) {
      return { kind: "expired", date: w.expiredOn };
    }
    if (
      (w.code === "REVENUE_LICENCE_EXPIRING" ||
        w.code === "INSURANCE_EXPIRING") &&
      w.code.startsWith(prefix)
    ) {
      return { kind: "expiring", date: w.expiresOn, daysLeft: w.daysLeft };
    }
  }
  return { kind: "ok", date: vehicle[which].expiresOn };
};

/** Expiry date with a warning chip; never blocks anything. */
export const ComplianceChip = ({
  vehicle,
  which,
}: {
  vehicle: Vehicle;
  which: ComplianceKind;
}) => {
  const state = complianceState(vehicle, which);
  switch (state.kind) {
    case "missing":
      return <Badge className={AMBER_BADGE}>Not recorded</Badge>;
    case "expired":
      return (
        <span className="flex flex-col items-start gap-1">
          <span className="whitespace-nowrap">
            {formatCalendarDate(state.date)}
          </span>
          <Badge variant="destructive">
            <CircleAlertIcon aria-hidden />
            Expired
          </Badge>
        </span>
      );
    case "expiring":
      return (
        <span className="flex flex-col items-start gap-1">
          <span className="whitespace-nowrap">
            {formatCalendarDate(state.date)}
          </span>
          <Badge className={AMBER_BADGE}>
            <AlertTriangleIcon aria-hidden />
            Expires {daysLeftLabel(state.daysLeft)}
          </Badge>
        </span>
      );
    default:
      return state.date ? (
        <span className="whitespace-nowrap">
          {formatCalendarDate(state.date)}
        </span>
      ) : (
        <span className="text-muted-foreground">—</span>
      );
  }
};

/** "Due soon" (amber) or "Overdue" (red) from the SERVICE_* warning. */
export const ServiceStatusChip = ({ vehicle }: { vehicle: Vehicle }) => {
  const warning = serviceWarning(vehicle);
  if (!warning) return null;
  return warning.code === "SERVICE_OVERDUE" ? (
    <Badge variant="destructive">
      <CircleAlertIcon aria-hidden />
      Service overdue
    </Badge>
  ) : (
    <Badge className={AMBER_BADGE}>
      <AlertTriangleIcon aria-hidden />
      Service due soon
    </Badge>
  );
};

/** Next service date and/or km with what's left, plus the due chip. */
export const NextService = ({ vehicle }: { vehicle: Vehicle }) => {
  const { service } = vehicle;
  if (!service || vehicle.status === "RETIRED") {
    return <span className="text-muted-foreground">—</span>;
  }
  const due = serviceDue(service);
  return (
    <span className="flex flex-col items-start gap-1">
      {service.nextServiceDate && (
        <span className="whitespace-nowrap">
          {formatCalendarDate(service.nextServiceDate)}
          {due.date && (
            <span className="text-muted-foreground"> · {due.date}</span>
          )}
        </span>
      )}
      {service.nextServiceOdometerKm !== null && (
        <span className="whitespace-nowrap tabular-nums">
          {formatKm(service.nextServiceOdometerKm)}
          {due.km && <span className="text-muted-foreground"> · {due.km}</span>}
        </span>
      )}
      <ServiceStatusChip vehicle={vehicle} />
    </span>
  );
};

/** The DMT training vehicle certificate today (informational; never a blocker). */
export const CertificateBadge = ({ summary }: { summary: TrainingCertificateSummary | null }) => {
  if (!summary) return <span className="text-muted-foreground">—</span>;
  const text = certificateStatusText(summary);
  switch (summary.status) {
    case "VALID":
      return <Badge variant="success">{text}</Badge>;
    case "EXPIRING_SOON":
      return <Badge className={AMBER_BADGE}>{text}</Badge>;
    case "EXPIRED":
      return <Badge variant="danger">{text}</Badge>;
    default:
      return (
        <Badge variant="outline" className="text-muted-foreground">
          {text}
        </Badge>
      );
  }
};
