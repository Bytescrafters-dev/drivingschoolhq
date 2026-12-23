"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { CalendarPlusIcon, ChevronDownIcon, HistoryIcon, Loader2Icon, PlusIcon, RotateCcwIcon } from "lucide-react";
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
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { FieldError, errorProps } from "@/components/common/field-error";
import { FormErrorAlert } from "@/components/common/form-feedback";
import { TrainingWarningsDialog, useTrainingWarnings } from "@/components/common/training-warnings-dialog";
import {
  THEORY_HISTORY_PAGE_SIZE,
  useApplicationTheory,
  useAvailableSessions,
  useReopenTheory,
  useScheduleTheory,
} from "@/hooks/theory-training/useApplicationTheory";
import { getApiErrorCode, getApiErrorMessage, isGloballyHandledError } from "@/lib/api/error-messages";
import { formatDateTime } from "@/lib/dates";
import {
  bookableSessions,
  capacityWarning,
  formatSessionTime,
  sessionTitle,
  theoryNeedsAttention,
  theorySummaryText,
  theoryAckFields,
  type TheoryAck,
} from "@/lib/theory-training";
import { isAcknowledgementError } from "@/lib/training-warnings";
import { cn } from "@/lib/utils";
import { theorySessionDetail } from "@/shared/constants/pageUrls";
import {
  ATTENDANCE_LABELS,
  THEORY_EVENT_LABELS,
  THEORY_OUTCOME_LABELS,
} from "@/shared/constants/theory-training";
import type {
  ApplicationTheory,
  TheoryHistoryItem,
  TheoryHistorySession,
  TheoryOutcome,
  TheorySession,
  TheorySummary,
} from "@/types/theory-training";
import { AcknowledgeDialog } from "../../theory-training/components/confirm-dialog";
import { SessionDialog } from "../../theory-training/components/session-dialog";
import { SessionRadioList } from "../../theory-training/components/session-picker";

export type TheoryAccess = {
  applicationId: string;
  /** The application's branch: sessions are created there. */
  branch: { id: string; name: string };
  /** THEORY_TRAINING_VIEW: the expanded details. */
  canView: boolean;
  /** canWrite(THEORY_TRAINING_MANAGE) and the application is open. */
  canManage: boolean;
  /** canWrite(THEORY_TRAINING_CORRECT) and the application is open. */
  canCorrect: boolean;
  /** THEORY_TRAINING_VIEW or _TRAIN: open session pages. */
  canOpenSessions: boolean;
};

const OUTCOME_STYLES: Record<TheoryOutcome, string> = {
  SUFFICIENT: "border-transparent bg-emerald-100 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-200",
  MORE_TRAINING_REQUIRED: "border-transparent bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200",
};

const TheoryOutcomeBadge = ({ outcome }: { outcome: TheoryOutcome }) => (
  <Badge variant="outline" className={OUTCOME_STYLES[outcome]}>
    {THEORY_OUTCOME_LABELS[outcome] ?? outcome}
  </Badge>
);

/** The collapsed accordion line. */
export const TheoryHeaderLine = ({ theory }: { theory: TheorySummary }) => {
  const muted = theory.summaryCode === "NOT_REQUIRED";
  return (
    <span
      className={cn(
        "text-xs font-normal",
        muted
          ? "text-muted-foreground"
          : theoryNeedsAttention(theory.summaryCode)
            ? "text-amber-700 dark:text-amber-400"
            : "text-foreground",
      )}
    >
      {theorySummaryText(theory, formatDateTime)}
    </span>
  );
};

const CountsLine = ({ counts }: { counts: TheorySummary["counts"] }) => (
  <p className="text-muted-foreground text-sm">
    {[
      `${counts.enrolled} booked`,
      `${counts.attended} attended`,
      counts.absent > 0 && `${counts.absent} absent`,
      counts.cancelled > 0 && `${counts.cancelled} cancelled`,
      counts.pendingFeedback > 0 && `${counts.pendingFeedback} awaiting feedback`,
      counts.upcoming > 0 && `${counts.upcoming} upcoming`,
    ]
      .filter(Boolean)
      .join(" · ")}{" "}
    <span className="text-xs">(all cycles)</span>
  </p>
);

const SessionLink = ({ session, canOpen }: { session: TheoryHistorySession; canOpen: boolean }) => {
  const when = formatSessionTime(session.scheduledStartAt, session.scheduledEndAt);
  return canOpen ? (
    <Link href={theorySessionDetail(session.id)} className="font-medium underline-offset-4 hover:underline">
      {when}
    </Link>
  ) : (
    <span className="font-medium">{when}</span>
  );
};

// ── History ────────────────────────────────────────────────────────────────

const HistoryRow = ({ item, canOpenSessions }: { item: TheoryHistoryItem; canOpenSessions: boolean }) => {
  const s = item.session;
  const cancelled = item.attendanceStatus === "CANCELLED";
  return (
    <li className={cn("grid gap-1.5 py-3", cancelled && "text-muted-foreground")}>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <SessionLink session={s} canOpen={canOpenSessions} />
        <Badge variant="outline">{ATTENDANCE_LABELS[item.attendanceStatus] ?? item.attendanceStatus}</Badge>
        {item.outcome && <TheoryOutcomeBadge outcome={item.outcome} />}
        {item.walkIn && <Badge variant="secondary">Walk-in</Badge>}
        {item.rescheduledFromParticipantId && <Badge variant="secondary">Moved</Badge>}
        <span className="text-muted-foreground text-xs">Cycle {item.cycle}</span>
      </div>
      <p className="text-muted-foreground text-xs">
        {[
          sessionTitle(s),
          s.trainer ? s.trainer.fullName : "No trainer",
          s.location,
          s.actualStartAt &&
            `Ran ${formatDateTime(s.actualStartAt)}${s.actualEndAt ? ` – ${formatDateTime(s.actualEndAt)}` : ""}`,
          s.status === "CANCELLED" && "Session cancelled",
          item.attendedAt && `Present ${formatDateTime(item.attendedAt)}${item.attendanceSource === "QR" ? " (QR)" : ""}`,
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
      {item.feedback && <p className="text-sm whitespace-pre-line">{item.feedback}</p>}
      {item.absenceNotes && <p className="text-muted-foreground text-xs">Absence: {item.absenceNotes}</p>}
      {item.cancellation && (
        <p className="text-muted-foreground text-xs">
          Cancelled {formatDateTime(item.cancellation.at)} by {item.cancellation.by.fullName}:{" "}
          {item.cancellation.reason}
        </p>
      )}
      {item.events.length > 0 && (
        <Collapsible>
          <CollapsibleTrigger className="text-muted-foreground hover:text-foreground group flex items-center gap-1 text-xs">
            <HistoryIcon className="size-3" aria-hidden />
            What happened ({item.events.length})
            <ChevronDownIcon className="size-3 transition-transform group-data-[state=open]:rotate-180" aria-hidden />
          </CollapsibleTrigger>
          <CollapsibleContent>
            <ul className="mt-2 grid gap-1.5 border-l pl-3">
              {item.events.map((e) => (
                <li key={e.id} className="text-xs">
                  <span className="font-medium">{THEORY_EVENT_LABELS[e.kind] ?? e.kind}</span>
                  {e.outcome && ` → ${THEORY_OUTCOME_LABELS[e.outcome] ?? e.outcome}`}
                  {e.kind === "ATTENDANCE_CORRECTED" &&
                    e.fromAttendance &&
                    e.toAttendance &&
                    ` ${ATTENDANCE_LABELS[e.fromAttendance] ?? e.fromAttendance} → ${ATTENDANCE_LABELS[e.toAttendance] ?? e.toAttendance}`}
                  <span className="text-muted-foreground">
                    {" "}
                    · {formatDateTime(e.createdAt)}
                    {e.actor && ` · ${e.actor.fullName}`}
                  </span>
                  {e.feedback && <div className="whitespace-pre-line">{e.feedback}</div>}
                  {e.notes && <div className="text-muted-foreground whitespace-pre-line">{e.notes}</div>}
                </li>
              ))}
            </ul>
          </CollapsibleContent>
        </Collapsible>
      )}
    </li>
  );
};

const History = ({
  history,
  page,
  onPage,
  fetching,
  canOpenSessions,
}: {
  history: ApplicationTheory["history"];
  page: number;
  onPage: (page: number) => void;
  fetching: boolean;
  canOpenSessions: boolean;
}) => {
  if (history.total === 0) {
    return <p className="text-muted-foreground text-sm">No bookings yet.</p>;
  }
  const pages = Math.max(1, Math.ceil(history.total / THEORY_HISTORY_PAGE_SIZE));
  return (
    <div className="grid gap-2">
      <h4 className="text-sm font-medium">Bookings ({history.total})</h4>
      <ul className="divide-y" aria-busy={fetching}>
        {history.items.map((item) => (
          <HistoryRow key={item.id} item={item} canOpenSessions={canOpenSessions} />
        ))}
      </ul>
      {pages > 1 && (
        <div className="flex items-center justify-end gap-2 text-sm">
          <span className="text-muted-foreground">
            Page {page} of {pages}
          </span>
          <Button size="sm" variant="outline" onClick={() => onPage(page - 1)} disabled={fetching || page <= 1}>
            Newer
          </Button>
          <Button size="sm" variant="outline" onClick={() => onPage(page + 1)} disabled={fetching || page >= pages}>
            Older
          </Button>
        </div>
      )}
    </div>
  );
};

// ── Schedule ───────────────────────────────────────────────────────────────

const ScheduleForm = ({ access, onDone }: { access: TheoryAccess; onDone: () => void }) => {
  const sessions = useAvailableSessions(access.applicationId, true);
  const schedule = useScheduleTheory(access.applicationId);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [error, setError] = useState<string>();
  const [ack, setAck] = useState<string | null>(null);
  // Agreed so far (capacity, training warnings): a resend keeps both.
  const sent = useRef<TheoryAck>({});
  const warnings = useTrainingWarnings();
  const [creating, setCreating] = useState(false);

  const send = (opts: TheoryAck) => {
    sent.current = opts;
    if (!selectedId) return;
    schedule.mutate(
      {
        // A fresh id per attempt (the acknowledged resend is a new action).
        requestId: crypto.randomUUID(),
        sessionId: selectedId,
        ...theoryAckFields(opts),
      },
      {
        onSuccess: () => {
          setAck(null);
          warnings.clear();
          toast.success("Booked into the session");
          onDone();
        },
        onError: (e) => {
          if (warnings.capture(e)) {
            setAck(null);
            return;
          }
          if (getApiErrorCode(e) === "SESSION_CAPACITY_EXCEEDED" && !opts.capacity) {
            setAck(capacityWarning((e as { details?: unknown }).details));
            return;
          }
          setAck(null);
          if (isGloballyHandledError(e)) onDone();
        },
      },
    );
  };

  const list: TheorySession[] = sessions.data ? bookableSessions(sessions.data) : [];
  const alertError =
    schedule.error &&
    getApiErrorCode(schedule.error) !== "SESSION_CAPACITY_EXCEEDED" &&
    !isAcknowledgementError(schedule.error) &&
    !isGloballyHandledError(schedule.error)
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
          <Button variant="outline" size="sm" onClick={() => sessions.refetch()} disabled={sessions.isFetching}>
            Retry
          </Button>
        </div>
      ) : list.length === 0 ? (
        <p className="text-muted-foreground rounded-md border border-dashed p-4 text-center text-sm">
          No upcoming sessions in {access.branch.name}.
        </p>
      ) : (
        <SessionRadioList
          sessions={list}
          value={selectedId}
          onChange={(s) => {
            setSelectedId(s.id);
            setError(undefined);
          }}
          disabled={schedule.isPending}
          describedBy={error ? "schedule-theory-error" : undefined}
        />
      )}
      <FieldError id="schedule-theory-error" message={error} />
      <div>
        <Button size="sm" variant="outline" onClick={() => setCreating(true)} disabled={schedule.isPending}>
          <PlusIcon />
          Create session
        </Button>
      </div>
      <FormErrorAlert error={alertError} />
      <DialogFooter>
        <Button variant="outline" onClick={onDone} disabled={schedule.isPending}>
          Cancel
        </Button>
        <Button
          onClick={() => (selectedId ? send({}) : setError("Choose a session"))}
          disabled={schedule.isPending}
        >
          {schedule.isPending && <Loader2Icon className="animate-spin" />}
          Book
        </Button>
      </DialogFooter>

      <AcknowledgeDialog
        open={Boolean(ack)}
        title="This session is full"
        description={ack ?? ""}
        confirmLabel="Book anyway"
        pending={schedule.isPending}
        onConfirm={() => send({ ...sent.current, capacity: true })}
        onCancel={() => setAck(null)}
      />
      <TrainingWarningsDialog
        state={warnings}
        pending={schedule.isPending}
        confirmLabel="Book anyway"
        onConfirm={(answer) => send({ ...sent.current, answer })}
      />
      <SessionDialog
        open={creating}
        session={null}
        branch={access.branch}
        onOpenChange={setCreating}
        onCreated={(created) => {
          // The create mutation invalidates applications.all (this list); preselect the new one.
          setSelectedId(created.id);
          setError(undefined);
        }}
      />
    </div>
  );
};

const ScheduleDialog = ({
  access,
  open,
  onOpenChange,
}: {
  access: TheoryAccess;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>Book a written test training class</DialogTitle>
        <DialogDescription>
          Upcoming sessions in {access.branch.name}. Full sessions can still be chosen; you&apos;ll be asked to
          confirm. Booking doesn&apos;t complete the stage.
        </DialogDescription>
      </DialogHeader>
      {open && <ScheduleForm access={access} onDone={() => onOpenChange(false)} />}
    </DialogContent>
  </Dialog>
);

// ── Reopen ─────────────────────────────────────────────────────────────────

const ReopenForm = ({ applicationId, onDone }: { applicationId: string; onDone: () => void }) => {
  const reopen = useReopenTheory(applicationId);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string>();
  const isField = (e: unknown) => ["REASON_REQUIRED", "VALIDATION_FAILED"].includes(getApiErrorCode(e) ?? "");

  const submit = () => {
    const value = reason.trim();
    if (!value) {
      setError("Give a reason");
      return;
    }
    setError(undefined);
    reopen.mutate(value, {
      onSuccess: () => {
        toast.success("Written test training reopened");
        onDone();
      },
      onError: (e) => {
        if (isField(e)) setError(getApiErrorMessage(e) ?? undefined);
        else if (isGloballyHandledError(e)) onDone();
        else if (
          ["THEORY_TRAINING_NOT_COMPLETED", "THEORY_TRAINING_NOT_APPLICABLE", "APPLICATION_NOT_OPEN"].includes(
            getApiErrorCode(e) ?? "",
          )
        ) {
          toast.error(getApiErrorMessage(e));
          onDone();
        }
      },
    });
  };

  return (
    <div className="grid gap-4">
      <div className="grid gap-2">
        <Label htmlFor="reopen-theory-reason">Reason</Label>
        <Textarea
          id="reopen-theory-reason"
          rows={2}
          maxLength={1000}
          autoFocus
          placeholder="e.g. Failed the written test; needs a refresher"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          disabled={reopen.isPending}
          {...errorProps("reopen-theory-reason-error", error)}
        />
        <FieldError id="reopen-theory-reason-error" message={error} />
      </div>
      <FormErrorAlert error={reopen.error && !isField(reopen.error) && !isGloballyHandledError(reopen.error) ? reopen.error : null} />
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

const ReopenDialog = ({
  applicationId,
  open,
  onOpenChange,
}: {
  applicationId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="sm:max-w-md">
      <DialogHeader>
        <DialogTitle>Reopen written test training?</DialogTitle>
        <DialogDescription>
          This starts a new cycle: earlier outcomes stop counting and the stage completes again only on a new
          &ldquo;Sufficient&rdquo; outcome. Bookings not yet attended carry over. History is kept.
        </DialogDescription>
      </DialogHeader>
      {open && <ReopenForm applicationId={applicationId} onDone={() => onOpenChange(false)} />}
    </DialogContent>
  </Dialog>
);

// ── Expanded stage ─────────────────────────────────────────────────────────

const TheoryDetails = ({ access }: { access: TheoryAccess }) => {
  const [page, setPage] = useState(1);
  const query = useApplicationTheory(access.applicationId, page, true);
  const [dialog, setDialog] = useState<"schedule" | "reopen" | null>(null);

  if (query.isPending) {
    return (
      <div className="grid gap-2" aria-busy="true">
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-24 w-full" />
        <span className="sr-only">Loading written test training</span>
      </div>
    );
  }
  if (query.isError) {
    return (
      <div className="flex items-center gap-3 rounded-md border border-dashed p-4 text-sm">
        Couldn&apos;t load written test training.
        <Button variant="outline" size="sm" onClick={() => query.refetch()} disabled={query.isFetching}>
          Retry
        </Button>
      </div>
    );
  }

  const { summary, capabilities, history } = query.data;
  const canSchedule = capabilities.canSchedule && access.canManage;
  const canReopen = capabilities.canReopen && access.canCorrect;
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1 text-sm">
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-medium">Cycle {summary.currentCycle}</span>
            {summary.currentCycleOutcome ? (
              <TheoryOutcomeBadge outcome={summary.currentCycleOutcome} />
            ) : (
              <span className="text-muted-foreground">No outcome yet</span>
            )}
          </span>
          {summary.nextSession && (
            <span>
              Next class: <SessionLink session={summary.nextSession} canOpen={access.canOpenSessions} />
              <span className="text-muted-foreground">
                {[summary.nextSession.trainer?.fullName ?? "No trainer yet", summary.nextSession.location]
                  .filter(Boolean)
                  .map((x) => ` · ${x}`)
                  .join("")}
              </span>
            </span>
          )}
          {summary.completedAt && (
            <span className="text-muted-foreground">Completed {formatDateTime(summary.completedAt)}</span>
          )}
          <CountsLine counts={summary.counts} />
        </div>
        {(canSchedule || canReopen) && (
          <div className="flex flex-wrap gap-2">
            {canSchedule && (
              <Button size="sm" onClick={() => setDialog("schedule")}>
                <CalendarPlusIcon />
                Schedule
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
      </div>
      <History
        history={history}
        page={page}
        onPage={setPage}
        fetching={query.isFetching}
        canOpenSessions={access.canOpenSessions}
      />
      <ScheduleDialog
        access={access}
        open={canSchedule && dialog === "schedule"}
        onOpenChange={(o) => !o && setDialog(null)}
      />
      <ReopenDialog
        applicationId={access.applicationId}
        open={canReopen && dialog === "reopen"}
        onOpenChange={(o) => !o && setDialog(null)}
      />
    </div>
  );
};

/** The THEORY_TRAINING stage body. */
export const TheoryStage = ({ theory, access }: { theory: TheorySummary | null | undefined; access: TheoryAccess }) => {
  if (!theory) {
    return (
      <p className="text-muted-foreground text-sm">
        Written test training tracking isn&apos;t available for this application.
      </p>
    );
  }
  const inactive = theory.summaryCode === "NOT_REQUIRED" || theory.summaryCode === "PENDING_CONFIRMATION";
  const note = inactive && (
    <p className="text-muted-foreground text-sm">
      {theory.summaryCode === "NOT_REQUIRED"
        ? "Not needed for this application. Any outstanding bookings were cancelled."
        : "Confirm the written test with the DMT first; bookings open once it's required."}
    </p>
  );
  // Inactive with no bookings: nothing more to show.
  if (inactive && theory.counts.enrolled === 0) return note;
  if (!access.canView) {
    return (
      <div className="grid gap-2">
        {note}
        <CountsLine counts={theory.counts} />
      </div>
    );
  }
  return (
    <div className="grid gap-3">
      {note}
      <TheoryDetails access={access} />
    </div>
  );
};
