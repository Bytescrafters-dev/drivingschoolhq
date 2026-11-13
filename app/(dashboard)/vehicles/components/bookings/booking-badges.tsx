import { Badge } from "@/components/ui/badge";
import { AMBER_BADGE } from "@/components/licences/expiry";
import { BOOKING_STATUS_LABELS } from "@/shared/constants/bookings";
import type { BookingStatus } from "@/types/vehicle-booking";

export const BookingStatusBadge = ({ status }: { status: BookingStatus }) => {
  const label = BOOKING_STATUS_LABELS[status];
  switch (status) {
    case "ACTIVE":
      return (
        <Badge className="border-transparent bg-sky-100 text-sky-900 dark:bg-sky-500/20 dark:text-sky-200">
          {label}
        </Badge>
      );
    case "SCHEDULED":
      return <Badge variant="secondary">{label}</Badge>;
    case "COMPLETED":
      return (
        <Badge className="border-transparent bg-emerald-100 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-200">
          {label}
        </Badge>
      );
    default:
      return (
        <Badge variant="outline" className="text-muted-foreground">
          {label}
        </Badge>
      );
  }
};

/** Overdue (ACTIVE past its end) / handover late (SCHEDULED past its start). */
export const BookingFlags = ({
  overdue,
  handoverLate,
}: {
  overdue: boolean;
  handoverLate: boolean;
}) => (
  <>
    {overdue && <Badge variant="destructive">Overdue</Badge>}
    {handoverLate && <Badge className={AMBER_BADGE}>Handover late</Badge>}
  </>
);
