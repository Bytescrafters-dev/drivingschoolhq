"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { CalendarPlusIcon, ChevronDownIcon, HistoryIcon, Loader2Icon, RotateCcwIcon } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { FieldError, errorProps } from "@/components/common/field-error";
import { FormErrorAlert } from "@/components/common/form-feedback";
import { TrainingWarningsDialog, useTrainingWarnings } from "@/components/common/training-warnings-dialog";
import {
  useReopenPracticalClass,
  useSchedulePracticalClass,
} from "@/hooks/practical-training/usePracticalMutations";
import {
  PRACTICAL_HISTORY_PAGE_SIZE,
  useApplicationPractical,
  usePracticalAvailableSessions,
  usePracticalClassHistory,
} from "@/hooks/practical-training/usePracticalTraining";
import { getApiErrorCode, getApiErrorMessage, isGloballyHandledError } from "@/lib/api/error-messages";
import { formatDateTime } from "@/lib/dates";
import {
  formatDuration,
  practicalBookedLabel,
  practicalNeedsAttention,
  practicalSummaryText,
  schedulableSessions,
} from "@/lib/practical-training";
import { formatSessionTime } from "@/lib/theory-training";
import { isAcknowledgementError, type WarningAcknowledgement } from "@/lib/training-warnings";
import { cn } from "@/lib/utils";
import { practicalSessionDetail } from "@/shared/constants/pageUrls";
import {
  OVERALL_PRACTICAL_LABELS,
  PRACTICAL_ATTENDANCE_LABELS,
  PRACTICAL_EVENT_LABELS,
  PRACTICAL_OUTCOME_LABELS,
  PRACTICAL_SUMMARY_LABELS,
} from "@/shared/constants/practical-training";
import type { PracticalClass, PracticalStageSummary, TrainingMetrics } from "@/types/practical-training";
import { PracticalOutcomeBadge } from "../../practical-training/components/session-badges";
import { ReadinessSummary } from "../../practical-training/components/roster";

export type PracticalAccess = {
  applicationId: string;
  /** PRACTICAL_TRAINING_VIEW: the expanded details. */
  canView: boolean;
  /** canWrite(PRACTICAL_TRAINING_MANAGE); the class capabilities decide. */
  canManage: boolean;
  /** canWrite(PRACTICAL_TRAINING_CORRECT); the class capabilities decide. */
  canCorrect: boolean;
  /** PRACTICAL_TRAINING_VIEW or _TRAIN: open session pages. */
  canOpenSessions: boolean;
};

/** The collapsed line of a class's practical training item. */
export const PracticalHeaderLine = ({ summary }: { summary: PracticalStageSummary }) => {
  const text = practicalSummaryText(summary, PRACTICAL_SUMMARY_LABELS, formatDateTime);
  const { overall } = summary;
  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-normal">
      {text && (
        <span
          className={cn(
            practicalNeedsAttention(summary.summaryCode)
              ? "font-medium text-amber-700 dark:text-amber-400"
              : "text-muted-foreground",
          )}
        >
          {text}
        </span>
      )}
      {overall.total > 1 && (
        <span className="text-muted-foreground">
          · {overall.completed} of {overall.total} classes complete
        </span>
      )}
    </span>
  );
};

const metricsText = (m: TrainingMetrics) =>
  [
    `${m.bookings} booked`,
    `${m.attended} attended`,
    m.absent ? `${m.absent} absent` : "",
    `${m.drivingTurns} driving turn${m.drivingTurns === 1 ? "" : "s"} (${formatDuration(m.drivingSeconds)})`,
    m.attendedWithoutDriving ? `${m.attendedWithoutDriving} without driving` : "",
    m.pendingFeedback ? `${m.pendingFeedback} awaiting assessment` : "",
  ]
    .filter(Boolean)
    .join(" · ");

// ── Schedule ───────────────────────────────────────────────────────────────

const ScheduleForm = ({
  access,
  cls,
  onDone,
}: {
  access: PracticalAccess;
  cls: PracticalClass;
  onDone: () => void;
}) => {
  const sessions = usePracticalAvailableSessions(access.applicationId, cls.applicationVehicleClassId, true);
  const schedule = useSchedulePracticalClass(access.applicationId, cls.applicationVehicleClassId);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [error, setError] = useState<string>();
  const warnings = useTrainingWarnings();
  // One id per booking; the acknowledged resend reuses it.
  const requestId = useRef<{ sessionId: string; id: string } | null>(null);

  const send = (answer?: WarningAcknowledgement) => {
    if (!selectedId) return;
    if (requestId.current?.sessionId !== selectedId) {
      requestId.current = { sessionId: selectedId, id: crypto.randomUUID() };
    }
    schedule.mutate(
      { requestId: requestId.current.id, sessionId: selectedId, ...(answer ? { acknowledgement: answer } : {}) },
      {
        onSuccess: () => {
          warnings.clear();
          toast.success(`Class ${cls.vehicleClass.code} booked into the session`);
          onDone();
        },
        onError: (e) => {
          if (warnings.capture(e)) return;
          if (isGloballyHandledError(e)) onDone();
        },
      },
    );
  };

  const list = sessions.data ? schedulableSessions(sessions.data.items) : [];
  const alertError =
    schedule.error && !isAcknowledgementError(schedule.error) && !isGloballyHandledError(schedule.error)
      ? schedule.error
      : null;

  return (
    <div className="grid gap-4">
      {sessions.isPending ? (
        <div className="grid gap-2" aria-busy="true">
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
          <span className="sr-only">Loading sessions</span>
        </div>
      ) : sessions.isError ? (
        <div className="flex items-center gap-3 rounded-md border border-dashed p-4 text-sm">
          Couldn&apos;t load the sessions.
          <Button variant="outline" size="sm" onClick={() => sessions.refetch()}>
            Retry
          </Button>
        </div>
      ) : list.length === 0 ? (
        <p className="text-muted-foreground rounded-md border border-dashed p-4 text-center text-sm">
          No open class {cls.vehicleClass.code} sessions to book. Plan one under Practical training first.
        </p>
      ) : (
        <RadioGroup
          value={selectedId ?? ""}
          onValueChange={(v) => {
            setSelectedId(v);
            setError(undefined);
          }}
          aria-label="Session"
          aria-describedby={error ? "pst-session-error" : undefined}
          disabled={schedule.isPending}
          className="max-h-72 overflow-y-auto"
        >
          {list.map((s) => (
            <Label key={s.id} htmlFor={`pst-${s.id}`} className="flex items-start gap-3 rounded-md border p-3 font-normal">
              <RadioGroupItem id={`pst-${s.id}`} value={s.id} className="mt-0.5" />
              <span className="grid flex-1 gap-0.5">
                <span className="font-medium">{formatSessionTime(s.scheduledStartAt, s.scheduledEndAt)}</span>
                <span className="text-muted-foreground text-xs">
                  {[s.vehicle?.registrationNumber, s.assignment?.instructor.fullName, `Booked ${practicalBookedLabel(s)}`]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
                {s.overlapsOtherTraining && (
                  <span className="text-xs text-amber-700 dark:text-amber-400">They have other training then</span>
                )}
              </span>
              {s.isFull && <Badge variant="secondary">Full</Badge>}
            </Label>
          ))}
        </RadioGroup>
      )}
      <FieldError id="pst-session-error" message={error} />
      {sessions.data?.hasMore && (
        <p className="text-muted-foreground text-xs">Only the soonest sessions are listed.</p>
      )}
      <FormErrorAlert error={alertError} />
      <DialogFooter>
        <Button variant="outline" onClick={onDone} disabled={schedule.isPending}>
          Cancel
        </Button>
        <Button onClick={() => (selectedId ? send() : setError("Choose a session"))} disabled={schedule.isPending}>
          {schedule.isPending && <Loader2Icon className="animate-spin" />}
          Book
        </Button>
      </DialogFooter>
      <TrainingWarningsDialog
        state={warnings}
        pending={schedule.isPending}
        confirmLabel="Book anyway"
        onConfirm={(answer) => send(answer)}
      />
    </div>
  );
};

// ── Reopen ─────────────────────────────────────────────────────────────────

const ReopenForm = ({ access, cls, onDone }: { access: PracticalAccess; cls: PracticalClass; onDone: () => void }) => {
  const reopen = useReopenPracticalClass(access.applicationId, cls.applicationVehicleClassId);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string>();
  const isField = (e: unknown) => ["REASON_REQUIRED", "VALIDATION_FAILED"].includes(getApiErrorCode(e) ?? "");

  const submit = () => {
    if (!reason.trim()) {
      setError("Give a reason");
      return;
    }
    setError(undefined);
    reopen.mutate(reason.trim(), {
      onSuccess: () => {
        toast.success(`Class ${cls.vehicleClass.code} reopened (cycle ${cls.currentCycle + 1})`);
        onDone();
      },
      onError: (e) => {
        if (isGloballyHandledError(e)) onDone();
        else if (isField(e)) setError(getApiErrorMessage(e) ?? undefined);
      },
    });
  };

  return (
    <div className="grid gap-4">
      <div className="grid gap-2">
        <Label htmlFor="pro-reason">Reason</Label>
        <Textarea
          id="pro-reason"
          rows={2}
          maxLength={500}
          placeholder="e.g. Failed the official practical test: more training agreed"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          disabled={reopen.isPending}
          {...errorProps("pro-reason-error", error)}
        />
        <FieldError id="pro-reason-error" message={error} />
      </div>
      <FormErrorAlert
        error={reopen.error && !isField(reopen.error) && !isGloballyHandledError(reopen.error) ? reopen.error : null}
      />
      <DialogFooter>
        <Button variant="outline" onClick={onDone} disabled={reopen.isPending}>
          Cancel
        </Button>
        <Button onClick={submit} disabled={reopen.isPending}>
          {reopen.isPending && <Loader2Icon className="animate-spin" />}
          Reopen
        </Button>
      </DialogFooter>
    </div>
  );
};

// ── History ────────────────────────────────────────────────────────────────

const History = ({ access, cls }: { access: PracticalAccess; cls: PracticalClass }) => {
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState(1);
  const history = usePracticalClassHistory(access.applicationId, cls.applicationVehicleClassId, page, open);
  const total = history.data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PRACTICAL_HISTORY_PAGE_SIZE));
  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <CollapsibleTrigger className="text-muted-foreground hover:text-foreground group flex items-center gap-1 text-xs">
        <HistoryIcon className="size-3" aria-hidden />
        Session history
        <ChevronDownIcon className="size-3 transition-transform group-data-[state=open]:rotate-180" aria-hidden />
      </CollapsibleTrigger>
      <CollapsibleContent className="pt-2">
        {history.isPending ? (
          <Skeleton className="h-20 w-full" />
        ) : history.isError ? (
          <div className="flex items-center gap-3 text-sm">
            Couldn&apos;t load the history.
            <Button variant="outline" size="sm" onClick={() => history.refetch()}>
              Retry
            </Button>
          </div>
        ) : history.data.items.length === 0 ? (
          <p className="text-muted-foreground text-xs">No sessions yet.</p>
        ) : (
          <>
            <ul className="grid gap-2">
              {history.data.items.map((h) => (
                <li key={h.id} className="grid gap-1 rounded-md border p-3 text-xs">
                  <span className="flex flex-wrap items-center gap-2 text-sm">
                    {access.canOpenSessions ? (
                      <Link
                        href={practicalSessionDetail(h.session.id)}
                        className="font-medium underline-offset-4 hover:underline"
                      >
                        {formatSessionTime(h.session.scheduledStartAt, h.session.scheduledEndAt)}
                      </Link>
                    ) : (
                      <span className="font-medium">
                        {formatSessionTime(h.session.scheduledStartAt, h.session.scheduledEndAt)}
                      </span>
                    )}
                    <Badge variant="outline">{PRACTICAL_ATTENDANCE_LABELS[h.attendanceStatus]}</Badge>
                    {h.outcome && <PracticalOutcomeBadge outcome={h.outcome} />}
                    {h.cycle > 1 && <span className="text-muted-foreground">Cycle {h.cycle}</span>}
                  </span>
                  <span className="text-muted-foreground">
                    {[h.session.instructor?.fullName, h.session.vehicleRegistrationNumber].filter(Boolean).join(" · ")}
                    {h.turns.length > 0 &&
                      ` · drove ${h.turns.filter((t) => t.endedAt).length} time(s), ${formatDuration(h.drivingSeconds)}`}
                  </span>
                  {h.feedback && <span className="wrap-break-word">{h.feedback}</span>}
                  {h.noDrivingReason && <span>Didn&apos;t drive: {h.noDrivingReason}</span>}
                  {h.events.length > 0 && (
                    <ul className="mt-1 grid gap-0.5 border-l pl-2">
                      {h.events.map((e) => (
                        <li key={e.id}>
                          <span className="font-medium">{PRACTICAL_EVENT_LABELS[e.kind] ?? e.kind}</span>
                          {e.outcome ? ` · ${PRACTICAL_OUTCOME_LABELS[e.outcome]}` : ""}
                          <span className="text-muted-foreground">
                            {" "}
                            · {formatDateTime(e.createdAt)} · {e.actor.fullName}
                          </span>
                          {e.notes && <div className="text-muted-foreground wrap-break-word">{e.notes}</div>}
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ul>
            {pages > 1 && (
              <div className="flex items-center gap-2 pt-2 text-xs">
                <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                  Newer
                </Button>
                <span>
                  Page {page} of {pages}
                </span>
                <Button size="sm" variant="outline" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>
                  Older
                </Button>
              </div>
            )}
          </>
        )}
      </CollapsibleContent>
    </Collapsible>
  );
};

// ── Stage body ─────────────────────────────────────────────────────────────

const ClassDetails = ({ access, cls }: { access: PracticalAccess; cls: PracticalClass }) => {
  const [dialog, setDialog] = useState<"schedule" | "reopen" | null>(null);
  const canSchedule = access.canManage && cls.capabilities.canSchedule;
  const canReopen = access.canCorrect && cls.capabilities.canReopen;
  return (
    <div className="grid gap-4">
      {(canSchedule || canReopen) && (
        <div className="flex flex-wrap gap-2">
          {canSchedule && (
            <Button size="sm" onClick={() => setDialog("schedule")}>
              <CalendarPlusIcon />
              Book a session
            </Button>
          )}
          {canReopen && (
            <Button size="sm" variant="outline" onClick={() => setDialog("reopen")}>
              <RotateCcwIcon />
              Reopen
            </Button>
          )}
        </div>
      )}
      <dl className="grid gap-3 text-sm sm:grid-cols-2">
        <div className="grid gap-0.5">
          <dt className="text-muted-foreground text-xs">Latest assessment</dt>
          <dd>
            {cls.latestOutcome ? (
              <span className="grid gap-1">
                <span className="flex flex-wrap items-center gap-2">
                  <PracticalOutcomeBadge outcome={cls.latestOutcome.outcome} />
                  <span className="text-muted-foreground text-xs">{formatDateTime(cls.latestOutcome.recordedAt)}</span>
                </span>
                {cls.latestFeedback && <span className="text-xs wrap-break-word">{cls.latestFeedback}</span>}
              </span>
            ) : (
              "None yet"
            )}
          </dd>
        </div>
        <div className="grid gap-0.5">
          <dt className="text-muted-foreground text-xs">Upcoming</dt>
          <dd>
            {cls.upcoming.length === 0 ? (
              "Nothing booked"
            ) : (
              <ul className="grid gap-0.5">
                {cls.upcoming.map((u) => (
                  <li key={u.participantId}>
                    {access.canOpenSessions ? (
                      <Link href={practicalSessionDetail(u.sessionId)} className="underline-offset-4 hover:underline">
                        {formatSessionTime(u.scheduledStartAt, u.scheduledEndAt)}
                      </Link>
                    ) : (
                      formatSessionTime(u.scheduledStartAt, u.scheduledEndAt)
                    )}
                    {u.status === "IN_PROGRESS" && <span className="text-muted-foreground text-xs"> · running</span>}
                  </li>
                ))}
              </ul>
            )}
          </dd>
        </div>
        <div className="grid gap-0.5">
          <dt className="text-muted-foreground text-xs">
            {cls.currentCycle > 1 ? `This cycle (${cls.currentCycle})` : "So far"}
          </dt>
          <dd className="text-xs">{metricsText(cls.currentCycleTotals)}</dd>
        </div>
        {cls.currentCycle > 1 && (
          <div className="grid gap-0.5">
            <dt className="text-muted-foreground text-xs">All cycles</dt>
            <dd className="text-xs">{metricsText(cls.lifetimeTotals)}</dd>
          </div>
        )}
      </dl>
      {cls.drivingReadiness && (
        <div className="grid gap-1">
          <span className="text-muted-foreground text-xs">Driving conditions today (training only, not the official test)</span>
          <ReadinessSummary readiness={cls.drivingReadiness} />
        </div>
      )}
      {cls.reopenings.length > 0 && (
        <ul className="text-muted-foreground grid gap-0.5 text-xs">
          {cls.reopenings.map((r) => (
            <li key={r.cycle}>
              Reopened for cycle {r.cycle} on {formatDateTime(r.at)}: {r.reason}
            </li>
          ))}
        </ul>
      )}
      <History access={access} cls={cls} />

      <Dialog open={dialog === "schedule"} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Book class {cls.vehicleClass.code} into a session</DialogTitle>
            <DialogDescription>Open sessions of the application&apos;s branch. Booking doesn&apos;t complete anything.</DialogDescription>
          </DialogHeader>
          {dialog === "schedule" && <ScheduleForm access={access} cls={cls} onDone={() => setDialog(null)} />}
        </DialogContent>
      </Dialog>
      <Dialog open={dialog === "reopen"} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Reopen class {cls.vehicleClass.code}?</DialogTitle>
            <DialogDescription>
              Starts cycle {cls.currentCycle + 1}: the class needs a new &ldquo;Sufficient&rdquo; assessment. Bookings
              not attended yet move to the new cycle. History is kept.
            </DialogDescription>
          </DialogHeader>
          {dialog === "reopen" && <ReopenForm access={access} cls={cls} onDone={() => setDialog(null)} />}
        </DialogContent>
      </Dialog>
    </div>
  );
};

/** The expanded PRACTICAL_TRAINING item for one class. */
export const PracticalStage = ({
  summary,
  applicationVehicleClassId,
  access,
}: {
  summary: PracticalStageSummary | null | undefined;
  applicationVehicleClassId: string | null;
  access: PracticalAccess;
}) => {
  // One request for the whole application, shared by every class item.
  const overview = useApplicationPractical(access.applicationId, access.canView);
  const intro = (
    <p className="text-muted-foreground text-xs">
      Information only: unfinished training never blocks the official practical test, and a completed class says
      nothing about official eligibility.
      {summary ? ` Overall: ${OVERALL_PRACTICAL_LABELS[summary.overall.status]}.` : ""}
    </p>
  );
  if (!access.canView) return intro;
  if (overview.isPending) return <Skeleton className="h-24 w-full" />;
  if (overview.isError) {
    return (
      <div className="flex items-center gap-3 text-sm">
        Couldn&apos;t load practical training.
        <Button variant="outline" size="sm" onClick={() => overview.refetch()}>
          Retry
        </Button>
      </div>
    );
  }
  const cls = overview.data.classes.find((c) => c.applicationVehicleClassId === applicationVehicleClassId);
  return (
    <div className="grid gap-4">
      {intro}
      {cls ? (
        <ClassDetails access={access} cls={cls} />
      ) : (
        <p className="text-muted-foreground text-sm">No practical training for this class.</p>
      )}
    </div>
  );
};
