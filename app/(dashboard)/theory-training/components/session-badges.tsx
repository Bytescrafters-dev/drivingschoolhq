import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { THEORY_SESSION_STATUS_LABELS } from "@/shared/constants/theory-training";
import type { TheorySession, TheorySessionStatus } from "@/types/theory-training";

const STATUS_STYLES: Record<TheorySessionStatus, string> = {
  SCHEDULED: "",
  IN_PROGRESS: "border-transparent bg-sky-100 text-sky-900 dark:bg-sky-500/20 dark:text-sky-200",
  COMPLETED: "border-transparent bg-emerald-100 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-200",
  CANCELLED: "text-muted-foreground",
};

export const SessionStatusBadge = ({ status }: { status: TheorySessionStatus }) => (
  <Badge variant="outline" className={cn(STATUS_STYLES[status])}>
    {THEORY_SESSION_STATUS_LABELS[status] ?? status}
  </Badge>
);

/** Overdue / Full / Over capacity / Unassigned. */
export const SessionFlags = ({
  session,
}: {
  session: Pick<TheorySession, "isOverdue" | "isFull" | "isOverCapacity" | "trainer" | "status">;
}) => (
  <>
    {session.isOverdue && (
      <Badge className="border-transparent bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200">
        Overdue
      </Badge>
    )}
    {session.isOverCapacity ? (
      <Badge className="border-transparent bg-red-100 text-red-900 dark:bg-red-500/20 dark:text-red-200">
        Over capacity
      </Badge>
    ) : (
      session.isFull && <Badge variant="secondary">Full</Badge>
    )}
    {!session.trainer && (session.status === "SCHEDULED" || session.status === "IN_PROGRESS") && (
      <Badge variant="outline" className="border-amber-300 text-amber-800 dark:text-amber-300">
        No trainer
      </Badge>
    )}
  </>
);
