import { AlertTriangleIcon, ShieldAlertIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import {
  ATTENTION_SUMMARY_CODES,
  CLASS_TEST_SUMMARY_LABELS,
  OWN_VEHICLE_RESTRICTION,
  PRACTICAL_TEST_RESULT_LABELS,
  PRACTICAL_TEST_STATUS_LABELS,
  REVIEW_REASON_LABELS,
  VEHICLE_RESTRICTION_LABELS,
} from "@/shared/constants/practical-tests";
import type {
  ClassTestSummaryCode,
  PracticalTestResult,
  PracticalTestStatus,
  ReviewReason,
  VehicleRestriction,
} from "@/types/practical-test";

const GREEN = "border-transparent bg-emerald-100 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-200";
const RED = "border-transparent bg-red-100 text-red-900 dark:bg-red-500/20 dark:text-red-200";
const SKY = "border-transparent bg-sky-100 text-sky-900 dark:bg-sky-500/20 dark:text-sky-200";
const AMBER = "border-transparent bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200";

const STATUS_STYLES: Record<string, string> = {
  PASSED: GREEN,
  FAILED: RED,
  SCHEDULED: SKY,
  AWAITING_RESULT: AMBER,
  ABSENT: AMBER,
  NOT_CONDUCTED: AMBER,
  CANCELLED: "text-muted-foreground",
};

/** "Passed" / "Failed" for recorded results, otherwise the status. */
export const AttemptBadge = ({
  attempt,
}: {
  attempt: { status: PracticalTestStatus; result: PracticalTestResult | null };
}) => {
  const key = attempt.status === "COMPLETED" && attempt.result ? attempt.result : attempt.status;
  const label =
    attempt.status === "COMPLETED" && attempt.result
      ? PRACTICAL_TEST_RESULT_LABELS[attempt.result]
      : PRACTICAL_TEST_STATUS_LABELS[attempt.status];
  return (
    <Badge variant="outline" className={STATUS_STYLES[key] ?? ""}>
      {label ?? attempt.status}
    </Badge>
  );
};

const SUMMARY_STYLES: Partial<Record<ClassTestSummaryCode, string>> = {
  PASSED: GREEN,
  SCHEDULED: SKY,
  REVIEW_REQUIRED: RED,
};

export const ClassSummaryBadge = ({ code }: { code: ClassTestSummaryCode }) => (
  <Badge
    variant="outline"
    className={cn(SUMMARY_STYLES[code] ?? (ATTENTION_SUMMARY_CODES.has(code) ? AMBER : ""))}
  >
    {CLASS_TEST_SUMMARY_LABELS[code] ?? code}
  </Badge>
);

/** A pass that doesn't count until a manager resolves the review. */
export const ReviewBadge = ({ reason }: { reason: ReviewReason }) => (
  <Badge variant="destructive" title={REVIEW_REASON_LABELS[reason]}>
    <ShieldAlertIcon aria-hidden />
    Under review
  </Badge>
);

/** Medical vehicle restrictions; the own-vehicle one stands out (it's acted on). */
export const RestrictionFlags = ({ restrictions }: { restrictions: VehicleRestriction[] }) => {
  if (restrictions.length === 0) return null;
  return (
    <span className="flex flex-wrap gap-1.5">
      {restrictions.map((r) =>
        r === OWN_VEHICLE_RESTRICTION ? (
          <Badge key={r} className={cn(RED, "font-semibold")}>
            <AlertTriangleIcon aria-hidden />
            {VEHICLE_RESTRICTION_LABELS[r]}
          </Badge>
        ) : (
          <Badge key={r} variant="outline" className={AMBER}>
            {VEHICLE_RESTRICTION_LABELS[r] ?? r}
          </Badge>
        ),
      )}
    </span>
  );
};
