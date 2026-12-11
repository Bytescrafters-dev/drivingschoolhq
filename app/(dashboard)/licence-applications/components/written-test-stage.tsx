"use client";

import { useState } from "react";
import {
  CalendarPlusIcon,
  ChevronDownIcon,
  ClipboardCheckIcon,
  HistoryIcon,
  MoreHorizontalIcon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { AppointmentDialog, CancelAppointmentDialog, type AppointmentMode } from "@/components/written-tests/appointment-dialog";
import { CorrectResultDialog, HistoricalDialog } from "@/components/written-tests/manager-dialogs";
import { FeeDialog, OutcomeDialog } from "@/components/written-tests/outcome-dialogs";
import { AppointmentBadge, NeedsReviewBadge } from "@/components/written-tests/written-test-badges";
import { WRITTEN_TEST_HISTORY_PAGE_SIZE, useApplicationWrittenTests } from "@/hooks/written-tests/useWrittenTests";
import { formatCalendarDate, formatDateTime } from "@/lib/dates";
import { cn, formatLKR } from "@/lib/utils";
import { isOpenStatus } from "@/lib/licence-applications";
import {
  appointmentWhen,
  eventChanges,
  scoreText,
  writtenTestNeedsAttention,
  writtenTestSummaryText,
} from "@/lib/written-tests";
import {
  EXAM_LANGUAGE_LABELS,
  EXAM_METHOD_LABELS,
  WRITTEN_TEST_EVENT_LABELS,
  WRITTEN_TEST_FIELD_LABELS,
  WRITTEN_TEST_RESULT_LABELS,
  WRITTEN_TEST_STATUS_LABELS,
} from "@/shared/constants/written-tests";
import type { WrittenTestAttempt, WrittenTestOverview, WrittenTestSummary } from "@/types/written-test";

export type WrittenTestAccess = {
  applicationId: string;
  /** WRITTEN_TEST_VIEW: the expanded details. */
  canView: boolean;
  /** canWrite(WRITTEN_TEST_MANAGE): hidden while the school is read-only. */
  canManage: boolean;
  /** canWrite(WRITTEN_TEST_CORRECT). */
  canCorrect: boolean;
  /** canWrite(APPLICATION_PRICE_REVISE) and APPLICATION_FINANCE_VIEW. */
  canAddFee: boolean;
  /** canWrite(THEORY_TRAINING_CORRECT): offered with a failed result. */
  canReopenTheory: boolean;
};

/** The collapsed accordion line. */
export const WrittenTestHeaderLine = ({ summary }: { summary: WrittenTestSummary }) => (
  <span className="flex flex-wrap items-center gap-2 text-xs font-normal">
    <span
      className={cn(
        summary.summaryCode === "NOT_REQUIRED"
          ? "text-muted-foreground"
          : writtenTestNeedsAttention(summary)
            ? "text-amber-700 dark:text-amber-400"
            : "text-foreground",
      )}
    >
      {writtenTestSummaryText(summary, formatCalendarDate)}
    </span>
    {summary.needsReview && <NeedsReviewBadge />}
  </span>
);

const CountsLine = ({ counts }: { counts: WrittenTestSummary["counts"] }) => (
  <p className="text-muted-foreground text-sm">
    {[
      `${counts.appointments} appointment${counts.appointments === 1 ? "" : "s"}`,
      counts.passed > 0 && `${counts.passed} passed`,
      counts.failed > 0 && `${counts.failed} failed`,
      counts.absent > 0 && `${counts.absent} absent`,
      counts.cancelled > 0 && `${counts.cancelled} cancelled`,
    ]
      .filter(Boolean)
      .join(" · ")}
  </p>
);

/** History values as text: dates, enums and blanks. */
const fieldValue = (field: string, value: unknown): string => {
  if (value === null || value === undefined || value === "") return "—";
  const s = String(value);
  switch (field) {
    case "scheduledDate":
    case "actualExamDate":
      return formatCalendarDate(s);
    case "language":
      return EXAM_LANGUAGE_LABELS[s as keyof typeof EXAM_LANGUAGE_LABELS] ?? s;
    case "method":
      return EXAM_METHOD_LABELS[s as keyof typeof EXAM_METHOD_LABELS] ?? s;
    case "status":
      return WRITTEN_TEST_STATUS_LABELS[s as keyof typeof WRITTEN_TEST_STATUS_LABELS] ?? s;
    case "result":
      return WRITTEN_TEST_RESULT_LABELS[s as keyof typeof WRITTEN_TEST_RESULT_LABELS] ?? s;
    default:
      return s;
  }
};

/** Shown for "what changed" (scheduling and recording events list every field). */
const SHOW_CHANGES = new Set(["RESCHEDULED", "APPOINTMENT_CORRECTED", "RESULT_CORRECTED"]);

const Events = ({ attempt }: { attempt: WrittenTestAttempt }) => {
  const count = attempt.history.length + attempt.acknowledgements.length;
  if (count === 0) return null;
  return (
    <Collapsible>
      <CollapsibleTrigger className="text-muted-foreground hover:text-foreground group flex items-center gap-1 text-xs">
        <HistoryIcon className="size-3" aria-hidden />
        History ({attempt.history.length})
        {attempt.acknowledgements.length > 0 && ` · ${attempt.acknowledgements.length} warning${attempt.acknowledgements.length === 1 ? "" : "s"} reviewed`}
        <ChevronDownIcon className="size-3 transition-transform group-data-[state=open]:rotate-180" aria-hidden />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <ul className="mt-2 grid gap-2 border-l pl-3">
          {attempt.history.map((e) => {
            const changes = SHOW_CHANGES.has(e.kind) ? eventChanges(e.previous, e.next) : [];
            return (
              <li key={e.id} className="text-xs">
                <span className="font-medium">
                  {WRITTEN_TEST_EVENT_LABELS[e.kind as keyof typeof WRITTEN_TEST_EVENT_LABELS] ?? e.kind}
                </span>
                <span className="text-muted-foreground">
                  {" "}
                  · {formatDateTime(e.createdAt)} · {e.actor.fullName}
                </span>
                {changes.length > 0 && (
                  <ul className="mt-0.5 grid gap-0.5">
                    {changes.map((c) => (
                      <li key={c.field}>
                        {WRITTEN_TEST_FIELD_LABELS[c.field] ?? c.field}: {fieldValue(c.field, c.before)} →{" "}
                        {fieldValue(c.field, c.after)}
                      </li>
                    ))}
                  </ul>
                )}
                {e.notes && <div className="text-muted-foreground whitespace-pre-line">{e.notes}</div>}
              </li>
            );
          })}
          {attempt.acknowledgements.map((a) => (
            <li key={a.id} className="text-xs">
              <span className="font-medium">Warning reviewed</span>
              <span className="text-muted-foreground">
                {" "}
                · {a.warningCode === "THEORY_TRAINING_INCOMPLETE" ? "theory training incomplete" : a.warningCode.startsWith("REGULATORY_GUIDELINE") ? `guideline ${String(a.details?.ruleCode ?? "")}`.trim() : a.warningCode}{" "}
                · {formatDateTime(a.createdAt)} · {a.actor.fullName}
              </span>
            </li>
          ))}
        </ul>
      </CollapsibleContent>
    </Collapsible>
  );
};

type Dialog =
  | { kind: "appointment"; mode: AppointmentMode; attempt: WrittenTestAttempt | null }
  | { kind: "cancel" | "outcome" | "fee" | "correct"; attempt: WrittenTestAttempt }
  | { kind: "historical" };

const AttemptRow = ({
  attempt: a,
  overview,
  access,
  byId,
  onAction,
}: {
  attempt: WrittenTestAttempt;
  overview: WrittenTestOverview;
  access: WrittenTestAccess;
  byId: Map<string, WrittenTestAttempt>;
  onAction: (d: Dialog) => void;
}) => {
  const caps = overview.capabilities;
  const open = isOpenStatus(overview.applicationStatus);
  const active = overview.applicationStatus === "ACTIVE";
  const scheduled = a.status === "SCHEDULED";
  const canOutcome = access.canManage && caps.canRecordOutcome && (scheduled || a.status === "AWAITING_RESULT");
  const canReschedule = access.canManage && scheduled && active;
  const canFix = access.canManage && scheduled && open;
  const canCancel = access.canManage && scheduled;
  const canFee =
    access.canAddFee && caps.canAddFee && a.status === "COMPLETED" && a.result === "FAILED" && !a.reExaminationFee;
  const canCorrect = access.canCorrect && caps.canCorrect && (a.status === "COMPLETED" || a.status === "ABSENT");
  const from = a.rescheduledFromAttemptId ? byId.get(a.rescheduledFromAttemptId) : undefined;
  const replacedBy = [...byId.values()].find((x) => x.rescheduledFromAttemptId === a.id);
  const score = scoreText(a);
  const menu = canReschedule || canFix || canCancel || canFee || canCorrect;

  return (
    <li className={cn("grid gap-1.5 py-3", a.status === "CANCELLED" && "text-muted-foreground")}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium">Appointment {a.appointmentNumber}</span>
        <AppointmentBadge appointment={a} />
        {a.historical && <Badge variant="secondary">Recorded later</Badge>}
        <span className="text-sm">{appointmentWhen(a.appointment, formatCalendarDate)}</span>
        <span className="ml-auto flex flex-wrap items-center gap-1">
          {canOutcome && (
            <Button size="sm" onClick={() => onAction({ kind: "outcome", attempt: a })}>
              <ClipboardCheckIcon />
              {a.status === "AWAITING_RESULT" ? "Record result" : "Record outcome"}
            </Button>
          )}
          {menu && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="icon" variant="ghost" className="size-8" aria-label={`More for appointment ${a.appointmentNumber}`}>
                  <MoreHorizontalIcon />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {canReschedule && (
                  <DropdownMenuItem onSelect={() => onAction({ kind: "appointment", mode: "reschedule", attempt: a })}>
                    Reschedule
                  </DropdownMenuItem>
                )}
                {canFix && (
                  <DropdownMenuItem onSelect={() => onAction({ kind: "appointment", mode: "fix", attempt: a })}>
                    Fix a typo
                  </DropdownMenuItem>
                )}
                {canFee && (
                  <DropdownMenuItem onSelect={() => onAction({ kind: "fee", attempt: a })}>
                    Add re-examination fee
                  </DropdownMenuItem>
                )}
                {canCorrect && (
                  <DropdownMenuItem onSelect={() => onAction({ kind: "correct", attempt: a })}>
                    Correct result
                  </DropdownMenuItem>
                )}
                {canCancel && (
                  <DropdownMenuItem className="text-destructive" onSelect={() => onAction({ kind: "cancel", attempt: a })}>
                    Cancel appointment
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </span>
      </div>
      <p className="text-muted-foreground text-xs">
        {[
          a.appointment.location,
          a.appointment.language && EXAM_LANGUAGE_LABELS[a.appointment.language],
          a.appointment.method && EXAM_METHOD_LABELS[a.appointment.method],
          a.appointment.examReference && `Ref ${a.appointment.examReference}`,
          `Recorded by ${a.scheduledBy.fullName}`,
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
      {a.appointment.notes && <p className="text-muted-foreground text-xs whitespace-pre-line">{a.appointment.notes}</p>}
      {(a.actualExamDate || score || a.resultReference) && (
        <p className="text-sm">
          {[
            a.actualExamDate && `Sat the exam ${formatCalendarDate(a.actualExamDate)}`,
            score,
            a.resultReference && `Result ref ${a.resultReference}`,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      )}
      {a.resultNotes && <p className="text-sm whitespace-pre-line">{a.resultNotes}</p>}
      {a.absenceNotes && <p className="text-muted-foreground text-xs">Absence: {a.absenceNotes}</p>}
      {a.cancellation && (
        <p className="text-muted-foreground text-xs">
          Cancelled {formatDateTime(a.cancellation.at)}
          {a.cancellation.by && ` by ${a.cancellation.by.fullName}`}
          {a.cancellation.reason && `: ${a.cancellation.reason}`}
          {replacedBy && ` · Replaced by appointment ${replacedBy.appointmentNumber}`}
        </p>
      )}
      {a.rescheduledFromAttemptId && (
        <p className="text-muted-foreground text-xs">
          Rescheduled from {from ? `appointment ${from.appointmentNumber}` : "an earlier appointment"}
        </p>
      )}
      {a.reExaminationFee && (
        <p className="text-xs">
          Re-examination fee: price {a.reExaminationFee.previousAmount ? formatLKR(a.reExaminationFee.previousAmount) : "—"} →{" "}
          {formatLKR(a.reExaminationFee.agreedAmount)} · {formatDateTime(a.reExaminationFee.agreedAt)} ·{" "}
          {a.reExaminationFee.agreedBy.fullName}
        </p>
      )}
      <Events attempt={a} />
    </li>
  );
};

const WrittenTestDetails = ({ access }: { access: WrittenTestAccess }) => {
  const [page, setPage] = useState(1);
  const query = useApplicationWrittenTests(access.applicationId, page, true);
  const [dialog, setDialog] = useState<Dialog | null>(null);

  if (query.isPending) {
    return (
      <div className="grid gap-2" aria-busy="true">
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-24 w-full" />
        <span className="sr-only">Loading the written test</span>
      </div>
    );
  }
  if (query.isError) {
    return (
      <div className="flex items-center gap-3 rounded-md border border-dashed p-4 text-sm">
        Couldn&apos;t load the written test.
        <Button variant="outline" size="sm" onClick={() => query.refetch()} disabled={query.isFetching}>
          Retry
        </Button>
      </div>
    );
  }

  const o = query.data;
  const { summary, capabilities: caps, history } = o;
  const byId = new Map(history.items.map((a) => [a.id, a]));
  const canSchedule = access.canManage && caps.canSchedule;
  const canHistorical = access.canCorrect && caps.canRecordHistorical;
  const pages = Math.max(1, Math.ceil(history.total / WRITTEN_TEST_HISTORY_PAGE_SIZE));
  const close = (open: boolean) => !open && setDialog(null);
  const attemptOf = (d: Dialog | null) => (d && "attempt" in d ? d.attempt : null);
  const closed = !isOpenStatus(o.applicationStatus);

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1 text-sm">
          {summary.effectivePass && (
            <span className="font-medium text-emerald-700 dark:text-emerald-400">
              Passed{summary.effectivePass.actualExamDate ? ` ${formatCalendarDate(summary.effectivePass.actualExamDate)}` : ""}
            </span>
          )}
          {summary.currentAppointment && (
            <span>
              Open: appointment {summary.currentAppointment.appointmentNumber},{" "}
              {appointmentWhen(summary.currentAppointment, formatCalendarDate)}{" "}
              <AppointmentBadge appointment={summary.currentAppointment} />
            </span>
          )}
          {summary.lastOutcome && !summary.effectivePass && (
            <span className="text-muted-foreground">
              Last: appointment {summary.lastOutcome.appointmentNumber}{" "}
              <AppointmentBadge appointment={summary.lastOutcome} />
            </span>
          )}
          <CountsLine counts={summary.counts} />
          {summary.needsReview && (
            <p className="text-destructive text-sm">
              A pass sits next to an open appointment. Record or cancel the open one.
            </p>
          )}
          {summary.onHold && (
            <p className="text-sm text-amber-700 dark:text-amber-400">
              On hold: new appointments can&apos;t be scheduled, but you can still record what happened.
            </p>
          )}
          {o.applicationStatus === "DRAFT" && (
            <p className="text-muted-foreground text-sm">Activate the application before scheduling the exam.</p>
          )}
          {summary.closedWithOpenAppointment && (
            <p className="text-sm text-amber-700 dark:text-amber-400">
              Closed with an open appointment: closing doesn&apos;t cancel the DMT exam. Record a cancellation if needed.
            </p>
          )}
        </div>
        {(canSchedule || canHistorical) && (
          <div className="flex flex-wrap gap-2">
            {canSchedule && (
              <Button size="sm" onClick={() => setDialog({ kind: "appointment", mode: "schedule", attempt: null })}>
                <CalendarPlusIcon />
                Record appointment
              </Button>
            )}
            {canHistorical && (
              <Button size="sm" variant="outline" onClick={() => setDialog({ kind: "historical" })}>
                Record a past exam
              </Button>
            )}
          </div>
        )}
      </div>

      {history.total === 0 ? (
        <p className="text-muted-foreground text-sm">No appointments recorded yet.</p>
      ) : (
        <div className="grid gap-2">
          <h4 className="text-sm font-medium">Appointments ({history.total})</h4>
          <ul className="divide-y" aria-busy={query.isFetching}>
            {history.items.map((a) => (
              <AttemptRow key={a.id} attempt={a} overview={o} access={access} byId={byId} onAction={setDialog} />
            ))}
          </ul>
          {pages > 1 && (
            <div className="flex items-center justify-end gap-2 text-sm">
              <span className="text-muted-foreground">
                Page {page} of {pages}
              </span>
              <Button size="sm" variant="outline" onClick={() => setPage(page - 1)} disabled={query.isFetching || page <= 1}>
                Newer
              </Button>
              <Button size="sm" variant="outline" onClick={() => setPage(page + 1)} disabled={query.isFetching || page >= pages}>
                Older
              </Button>
            </div>
          )}
        </div>
      )}

      <AppointmentDialog
        mode={dialog?.kind === "appointment" ? dialog.mode : "schedule"}
        applicationId={access.applicationId}
        attempt={dialog?.kind === "appointment" ? dialog.attempt : null}
        open={dialog?.kind === "appointment"}
        onOpenChange={close}
      />
      <CancelAppointmentDialog
        applicationId={access.applicationId}
        attempt={dialog?.kind === "cancel" ? attemptOf(dialog) : null}
        open={dialog?.kind === "cancel"}
        onOpenChange={close}
      />
      <OutcomeDialog
        applicationId={access.applicationId}
        attempt={dialog?.kind === "outcome" ? attemptOf(dialog) : null}
        canAddFee={access.canAddFee && caps.canAddFee}
        canReopenTheory={access.canReopenTheory}
        open={dialog?.kind === "outcome"}
        onOpenChange={close}
      />
      <FeeDialog
        applicationId={access.applicationId}
        attempt={dialog?.kind === "fee" ? attemptOf(dialog) : null}
        open={dialog?.kind === "fee"}
        onOpenChange={close}
      />
      <CorrectResultDialog
        applicationId={access.applicationId}
        attempt={dialog?.kind === "correct" ? attemptOf(dialog) : null}
        applicationClosed={closed}
        open={dialog?.kind === "correct"}
        onOpenChange={close}
      />
      <HistoricalDialog applicationId={access.applicationId} open={dialog?.kind === "historical"} onOpenChange={close} />
    </div>
  );
};

/** The WRITTEN_TEST stage body. */
export const WrittenTestStage = ({
  summary,
  access,
}: {
  summary: WrittenTestSummary | null | undefined;
  access: WrittenTestAccess;
}) => {
  if (!summary) {
    return <p className="text-muted-foreground text-sm">Written test tracking isn&apos;t available for this application.</p>;
  }
  const inactive = summary.summaryCode === "NOT_REQUIRED" || summary.summaryCode === "PENDING_CONFIRMATION";
  const note = inactive && (
    <p className="text-muted-foreground text-sm">
      {summary.summaryCode === "NOT_REQUIRED"
        ? "Not needed for this application. Exempt never means passed."
        : "Confirm with the DMT whether it's required (below) before recording an appointment."}
    </p>
  );
  if (inactive && summary.counts.appointments === 0) return note;
  if (!access.canView) {
    return (
      <div className="grid gap-2">
        {note}
        <CountsLine counts={summary.counts} />
      </div>
    );
  }
  return (
    <div className="grid gap-3">
      {note}
      <WrittenTestDetails access={access} />
    </div>
  );
};
