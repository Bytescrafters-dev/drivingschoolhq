"use client";

import { useState, type ReactNode } from "react";
import { CalendarPlusIcon, ChevronDownIcon, HistoryIcon, LinkIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Skeleton } from "@/components/ui/skeleton";
import { AttemptActions } from "@/components/practical-tests/attempt-actions";
import { AttemptActionDialog, type AttemptAction } from "@/components/practical-tests/attempt-dialogs";
import { AttemptBadge, ClassSummaryBadge, ReviewBadge } from "@/components/practical-tests/practical-test-badges";
import { RescheduleTestDialog, ScheduleTestDialog } from "@/components/practical-tests/schedule-dialogs";
import {
  PRACTICAL_TEST_STAGE_PAGE_SIZE,
  useApplicationPracticalTests,
} from "@/hooks/practical-tests/usePracticalTests";
import { formatCalendarDate, formatDateTime } from "@/lib/dates";
import { attemptWhen, classTestLine, schedulableTestClass, vehicleLabel } from "@/lib/practical-tests";
import { cn, formatLKR } from "@/lib/utils";
import {
  ATTENTION_SUMMARY_CODES,
  OVERALL_TEST_LABELS,
  PRACTICAL_TEST_ATTENDANCE_LABELS,
  PRACTICAL_TEST_EVENT_LABELS,
  REVIEW_REASON_LABELS,
  VEHICLE_SOURCE_LABELS,
} from "@/shared/constants/practical-tests";
import type {
  AttemptBrief,
  PracticalTestAttempt,
  PracticalTestAttemptDetail,
  PracticalTestClassRow,
  PracticalTestStageSummary,
} from "@/types/practical-test";

export type PracticalTestAccess = {
  applicationId: string;
  /** PRACTICAL_TEST_VIEW: the expanded details (actions follow each attempt's hints). */
  canView: boolean;
};

/** The collapsed line of a class's PRACTICAL_TEST item. */
export const PracticalTestHeaderLine = ({ summary }: { summary: PracticalTestStageSummary }) => {
  const row = summary.class;
  if (!row) return null;
  return (
    <span
      className={cn(
        "text-xs font-normal",
        ATTENTION_SUMMARY_CODES.has(row.summaryCode) ? "font-medium text-amber-700 dark:text-amber-400" : "text-muted-foreground",
      )}
    >
      {classTestLine(row)}
    </span>
  );
};

const briefText = (b: AttemptBrief) =>
  `Appointment ${b.appointmentNumber} · ${formatCalendarDate(b.actualTestDate ?? b.scheduledDate)}`;

const Fact = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="grid gap-0.5">
    <dt className="text-muted-foreground text-xs">{label}</dt>
    <dd className="text-sm">{children}</dd>
  </div>
);

/** The class's position: open appointment, pass, review, last outcome, counts. */
const ClassFacts = ({ row, current }: { row: PracticalTestClassRow; current: PracticalTestAttempt | undefined }) => (
  <dl className="grid gap-3 sm:grid-cols-2">
    {row.currentAppointment && (
      <Fact label="Open appointment">
        <span className="flex flex-wrap items-center gap-2">
          {current ? attemptWhen(current) : briefText(row.currentAppointment)}
          <AttemptBadge attempt={row.currentAppointment} />
          {current?.status === "SCHEDULED" && current.attendance === "PRESENT" && <Badge variant="outline">Checked in</Badge>}
        </span>
      </Fact>
    )}
    {row.effectivePass && <Fact label="Passed">{formatCalendarDate(row.effectivePass.actualTestDate)}</Fact>}
    {row.passUnderReview && (
      <Fact label="Pass under review">
        <span className="flex flex-wrap items-center gap-2">
          {briefText(row.passUnderReview)}
          {row.passUnderReview.reviewReason && <ReviewBadge reason={row.passUnderReview.reviewReason} />}
        </span>
        {row.passUnderReview.reviewReason && (
          <span className="text-muted-foreground block text-xs">{REVIEW_REASON_LABELS[row.passUnderReview.reviewReason]}</span>
        )}
      </Fact>
    )}
    {row.lastOutcome && !row.effectivePass && (
      <Fact label="Last outcome">
        <span className="flex flex-wrap items-center gap-2">
          {briefText(row.lastOutcome)}
          <AttemptBadge attempt={row.lastOutcome} />
        </span>
      </Fact>
    )}
    {row.counts.appointments > 0 && (
      <Fact label="So far">
        {row.counts.appointments} appointment{row.counts.appointments === 1 ? "" : "s"} · {row.counts.passed} passed ·{" "}
        {row.counts.failed} failed
        {row.counts.absent ? ` · ${row.counts.absent} absent` : ""}
        {row.counts.notConducted ? ` · ${row.counts.notConducted} not examined` : ""}
      </Fact>
    )}
  </dl>
);

/** One attempt in the class's history, with its events. */
const AttemptRow = ({ a, actions }: { a: PracticalTestAttemptDetail; actions: ReactNode }) => (
  <li className="grid gap-2 rounded-md border p-3 text-sm">
    <div className="flex flex-wrap items-center gap-2">
      <span className="font-medium">Appointment {a.appointmentNumber}</span>
      <AttemptBadge attempt={a} />
      {a.review && <ReviewBadge reason={a.review.reason} />}
      {a.status === "SCHEDULED" && a.attendance === "PRESENT" && <Badge variant="outline">Checked in</Badge>}
      <div className="ml-auto">{actions}</div>
    </div>
    <span className="text-muted-foreground text-xs">
      {attemptWhen(a)}
      {a.examinerName ? ` · examiner ${a.examinerName}` : ""}
      {a.examReference ? ` · ref ${a.examReference}` : ""}
    </span>
    <dl className="grid gap-2 text-xs sm:grid-cols-2">
      {a.actualTestDate && <Fact label="Tested">{formatCalendarDate(a.actualTestDate)}</Fact>}
      {a.vehicle && (
        <Fact label="Vehicle">
          {vehicleLabel(a.vehicle, VEHICLE_SOURCE_LABELS)}
          {!a.vehicle.confirmed && <span className="text-muted-foreground"> (chosen, not yet confirmed)</span>}
        </Fact>
      )}
      {a.attendance !== "PENDING" && <Fact label="Attendance">{PRACTICAL_TEST_ATTENDANCE_LABELS[a.attendance]}</Fact>}
      {a.resultRecorded && (
        <Fact label="Result entered by">
          {a.resultRecorded.by?.fullName ?? "—"} · {formatDateTime(a.resultRecorded.at)}
        </Fact>
      )}
      {a.lastCorrected && (
        <Fact label="Last corrected">
          {a.lastCorrected.by?.fullName ?? "—"} · {formatDateTime(a.lastCorrected.at)}
        </Fact>
      )}
      {a.reExaminationFee && (
        <Fact label="Re-examination fee">
          Agreed price {a.reExaminationFee.previousAmount ? `${formatLKR(a.reExaminationFee.previousAmount)} → ` : ""}
          {formatLKR(a.reExaminationFee.agreedAmount)}
        </Fact>
      )}
    </dl>
    {a.resultReference && <span className="text-xs">Reference: {a.resultReference}</span>}
    {a.resultNotes && <span className="text-xs wrap-break-word">{a.resultNotes}</span>}
    {a.notConductedReason && <span className="text-xs">Not examined: {a.notConductedReason}</span>}
    {a.absenceNotes && <span className="text-xs">Absence: {a.absenceNotes}</span>}
    {a.review && (
      <span className="text-xs text-red-700 dark:text-red-400">
        Under review: {REVIEW_REASON_LABELS[a.review.reason]}
        {a.review.notes ? ` · ${a.review.notes}` : ""}
      </span>
    )}
    {a.cancellation && (
      <span className="text-muted-foreground text-xs">
        Cancelled {formatDateTime(a.cancellation.at)}
        {a.cancellation.by ? ` by ${a.cancellation.by.fullName}` : ""}
        {a.cancellation.reason ? `: ${a.cancellation.reason}` : ""}
      </span>
    )}
    {a.rescheduledFromAttemptId && (
      <span className="text-muted-foreground flex items-center gap-1 text-xs">
        <LinkIcon className="size-3" aria-hidden />
        Rescheduled from an earlier appointment
      </span>
    )}
    {a.history.length > 0 && (
      <Collapsible>
        <CollapsibleTrigger className="text-muted-foreground hover:text-foreground group flex items-center gap-1 text-xs">
          <HistoryIcon className="size-3" aria-hidden />
          Events ({a.history.length})
          <ChevronDownIcon className="size-3 transition-transform group-data-[state=open]:rotate-180" aria-hidden />
        </CollapsibleTrigger>
        <CollapsibleContent>
          <ul className="mt-2 grid gap-1 border-l pl-3">
            {a.history.map((e) => (
              <li key={e.id} className="text-xs">
                <span className="font-medium">{PRACTICAL_TEST_EVENT_LABELS[e.kind] ?? e.kind}</span>
                <span className="text-muted-foreground">
                  {" "}
                  · {formatDateTime(e.createdAt)} · {e.actor.fullName}
                </span>
                {e.notes && <div className="text-muted-foreground wrap-break-word">{e.notes}</div>}
              </li>
            ))}
          </ul>
        </CollapsibleContent>
      </Collapsible>
    )}
  </li>
);

/**
 * The expanded PRACTICAL_TEST item of one class: its position, scheduling,
 * the trial-day and manager actions, and its full attempt history. One
 * overview request per application, shared by every class item.
 */
export const PracticalTestStage = ({
  summary,
  applicationVehicleClassId,
  access,
}: {
  summary: PracticalTestStageSummary | null | undefined;
  applicationVehicleClassId: string | null;
  access: PracticalTestAccess;
}) => {
  const { applicationId, canView } = access;
  const [page, setPage] = useState(1);
  const overview = useApplicationPracticalTests(applicationId, page, canView);
  const [scheduling, setScheduling] = useState(false);
  const [action, setAction] = useState<AttemptAction | null>(null);
  const [rescheduling, setRescheduling] = useState<PracticalTestAttempt | null>(null);
  const overall = summary?.overall;
  const intro = overall && (
    <p className="text-muted-foreground text-xs">
      All classes: {OVERALL_TEST_LABELS[overall.status]} ({overall.passedClasses} of {overall.requiredClasses} passed). Recorded
      from the DMT: the school never books or grades the trial. A pass completes the class, not the application.
    </p>
  );

  if (!canView) {
    return (
      <div className="grid gap-2">
        {summary?.class && (
          <span className="flex flex-wrap items-center gap-2 text-sm">
            <ClassSummaryBadge code={summary.class.summaryCode} />
            <span className="text-muted-foreground">{classTestLine(summary.class)}</span>
          </span>
        )}
        {intro}
      </div>
    );
  }
  if (overview.isPending) return <Skeleton className="h-32 w-full" />;
  if (overview.isError) {
    return (
      <div className="flex items-center gap-3 text-sm">
        Couldn&apos;t load the practical test.
        <Button variant="outline" size="sm" onClick={() => overview.refetch()} disabled={overview.isFetching}>
          Retry
        </Button>
      </div>
    );
  }

  const { classes, history, capabilities, applicationStatus } = overview.data;
  const row = classes.find((c) => c.applicationVehicleClassId === applicationVehicleClassId);
  if (!row) {
    return (
      <div className="grid gap-2">
        {intro}
        <p className="text-muted-foreground text-sm">No practical test for this class.</p>
      </div>
    );
  }
  const mine = history.items.filter((a) => a.applicationVehicleClassId === row.applicationVehicleClassId);
  const current = row.currentAppointment ? mine.find((a) => a.id === row.currentAppointment?.id) : undefined;
  const toSchedule = classes.filter(schedulableTestClass);
  const canSchedule = capabilities.canSchedule && schedulableTestClass(row);
  const pages = Math.max(1, Math.ceil(history.total / PRACTICAL_TEST_STAGE_PAGE_SIZE));
  const actionsFor = (a: PracticalTestAttempt) => (
    <AttemptActions applicationId={applicationId} attempt={a} onAction={setAction} onReschedule={setRescheduling} />
  );

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <ClassSummaryBadge code={row.summaryCode} />
        {canSchedule && (
          <Button size="sm" variant={row.summaryCode === "FOLLOW_UP" ? "default" : "outline"} className="ml-auto" onClick={() => setScheduling(true)}>
            <CalendarPlusIcon />
            {row.counts.appointments > 0 ? "Schedule reattempt" : "Schedule practical test"}
          </Button>
        )}
      </div>
      {applicationStatus === "ON_HOLD" && (
        <p className="text-sm text-amber-700 dark:text-amber-400">
          On hold: nothing new can be scheduled. What happened at an existing appointment can still be recorded; a pass is
          flagged for review.
        </p>
      )}
      <ClassFacts row={row} current={current} />
      {current && actionsFor(current)}
      {intro}
      <p className="text-muted-foreground text-xs">Appointment numbers are the school&apos;s history, not an official DMT count.</p>

      {(mine.length > 0 || pages > 1) && (
        <Collapsible defaultOpen={mine.length <= 3}>
          <CollapsibleTrigger className="text-muted-foreground hover:text-foreground group flex items-center gap-1 text-xs">
            <HistoryIcon className="size-3" aria-hidden />
            Class {row.vehicleClassCode} history ({row.counts.appointments})
            <ChevronDownIcon className="size-3 transition-transform group-data-[state=open]:rotate-180" aria-hidden />
          </CollapsibleTrigger>
          <CollapsibleContent className="grid gap-2 pt-2">
            {mine.length === 0 ? (
              <p className="text-muted-foreground text-xs">No appointments for this class on this page.</p>
            ) : (
              <ul className="grid gap-2">
                {mine.map((a) => (
                  <AttemptRow key={a.id} a={a} actions={a.id === current?.id ? null : actionsFor(a)} />
                ))}
              </ul>
            )}
            {pages > 1 && (
              <div className="flex items-center gap-2 text-xs">
                <Button size="sm" variant="outline" disabled={page <= 1 || overview.isFetching} onClick={() => setPage((p) => p - 1)}>
                  Newer
                </Button>
                <span>
                  Page {page} of {pages}
                </span>
                <Button size="sm" variant="outline" disabled={page >= pages || overview.isFetching} onClick={() => setPage((p) => p + 1)}>
                  Older history
                </Button>
              </div>
            )}
          </CollapsibleContent>
        </Collapsible>
      )}

      <ScheduleTestDialog
        applicationId={applicationId}
        classes={toSchedule}
        initialClassId={row.applicationVehicleClassId}
        open={scheduling}
        onOpenChange={setScheduling}
      />
      <RescheduleTestDialog applicationId={applicationId} attempt={rescheduling} onOpenChange={(o) => !o && setRescheduling(null)} />
      <AttemptActionDialog applicationId={applicationId} action={action} onClose={() => setAction(null)} />
    </div>
  );
};
