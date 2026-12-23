import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import {
  ASSIGNMENT_LABELS,
  PRACTICAL_ATTENDANCE_LABELS,
  PRACTICAL_OUTCOME_LABELS,
  SESSION_LABELS,
} from "@/shared/constants/practical-training";
import type {
  AssignmentStatus,
  PracticalAttendance,
  PracticalOutcome,
  PracticalSession,
  PracticalSessionLabel,
} from "@/types/practical-training";

const AMBER = "border-transparent bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200";
const RED = "border-transparent bg-red-100 text-red-900 dark:bg-red-500/20 dark:text-red-200";
const SKY = "border-transparent bg-sky-100 text-sky-900 dark:bg-sky-500/20 dark:text-sky-200";
const GREEN = "border-transparent bg-emerald-100 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-200";

const LABEL_STYLES: Record<PracticalSessionLabel, string> = {
  AWAITING_VEHICLE: AMBER,
  AWAITING_INSTRUCTOR: AMBER,
  AWAITING_ACCEPTANCE: "",
  INSTRUCTOR_DECLINED: RED,
  INSTRUCTOR_WITHDREW: RED,
  OPEN_FOR_ENROLMENT: GREEN,
  NEEDS_REVIEW: RED,
  OVERDUE: AMBER,
  IN_PROGRESS: SKY,
  COMPLETED: GREEN,
  CANCELLED: "text-muted-foreground",
};

/** The derived session label (never a stored status). */
export const SessionLabelBadge = ({ label }: { label: PracticalSessionLabel }) => (
  <Badge variant="outline" className={cn(LABEL_STYLES[label])}>
    {SESSION_LABELS[label] ?? label}
  </Badge>
);

/** Over capacity / Full / Overrunning. */
export const SessionFlags = ({
  session,
}: {
  session: Pick<PracticalSession, "isFull" | "isOverCapacity" | "isOverrunning">;
}) => (
  <>
    {session.isOverCapacity ? (
      <Badge className={RED}>Over capacity</Badge>
    ) : (
      session.isFull && <Badge variant="secondary">Full</Badge>
    )}
    {session.isOverrunning && <Badge className={AMBER}>Past its end</Badge>}
  </>
);

const ASSIGNMENT_STYLES: Record<AssignmentStatus, string> = {
  PENDING_ACCEPTANCE: "",
  ACCEPTED: GREEN,
  DECLINED: RED,
  WITHDRAWN: RED,
};

export const AssignmentBadge = ({ status, stale }: { status: AssignmentStatus; stale?: boolean }) => (
  <Badge variant="outline" className={cn(stale ? "" : ASSIGNMENT_STYLES[status])}>
    {stale ? "Must accept the changes" : ASSIGNMENT_LABELS[status]}
  </Badge>
);

const ATTENDANCE_STYLES: Record<PracticalAttendance, string> = {
  PENDING: "",
  ATTENDED: GREEN,
  ABSENT: AMBER,
  CANCELLED: "text-muted-foreground",
};

export const PracticalAttendanceBadge = ({ status }: { status: PracticalAttendance }) => (
  <Badge variant="outline" className={cn(ATTENDANCE_STYLES[status])}>
    {PRACTICAL_ATTENDANCE_LABELS[status]}
  </Badge>
);

export const PracticalOutcomeBadge = ({ outcome }: { outcome: PracticalOutcome }) => (
  <Badge variant="outline" className={cn(outcome === "SUFFICIENT" ? GREEN : AMBER)}>
    {PRACTICAL_OUTCOME_LABELS[outcome]}
  </Badge>
);
