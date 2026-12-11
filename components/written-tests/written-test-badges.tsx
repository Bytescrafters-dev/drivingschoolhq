import { Badge } from "@/components/ui/badge";
import { WRITTEN_TEST_RESULT_LABELS, WRITTEN_TEST_STATUS_LABELS } from "@/shared/constants/written-tests";
import type { AppointmentBrief } from "@/types/written-test";

const STYLES = {
  PASSED: "border-transparent bg-emerald-100 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-200",
  FAILED: "border-transparent bg-red-100 text-red-900 dark:bg-red-500/20 dark:text-red-200",
  SCHEDULED: "border-transparent bg-sky-100 text-sky-900 dark:bg-sky-500/20 dark:text-sky-200",
  AWAITING_RESULT: "border-transparent bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200",
  ABSENT: "border-transparent bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200",
  CANCELLED: "text-muted-foreground",
  COMPLETED: "",
} as const;

/** "Passed" / "Failed" for completed appointments, otherwise the status. */
export const AppointmentBadge = ({ appointment }: { appointment: Pick<AppointmentBrief, "status" | "result"> }) => {
  const key = appointment.status === "COMPLETED" && appointment.result ? appointment.result : appointment.status;
  const label =
    appointment.status === "COMPLETED" && appointment.result
      ? WRITTEN_TEST_RESULT_LABELS[appointment.result]
      : WRITTEN_TEST_STATUS_LABELS[appointment.status];
  return (
    <Badge variant="outline" className={STYLES[key] ?? ""}>
      {label ?? appointment.status}
    </Badge>
  );
};

export const OnHoldBadge = () => (
  <Badge className="border-transparent bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200">
    On hold
  </Badge>
);

export const NeedsReviewBadge = () => (
  <Badge variant="destructive" title="A pass sits next to an open appointment: resolve the open one">
    Needs review
  </Badge>
);
