"use client";

import { useState } from "react";
import {
  ArrowRightLeftIcon,
  CarIcon,
  CheckIcon,
  ClipboardCheckIcon,
  Loader2Icon,
  MoreHorizontalIcon,
  SquareIcon,
  XCircleIcon,
  XIcon,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { FieldError, errorProps } from "@/components/common/field-error";
import {
  useCorrectDrivingTurn,
  useCorrectPracticalAttendance,
  useCorrectPracticalOutcome,
  useEndDrivingTurn,
  useRecordNoDriving,
  useRecordPracticalAttendance,
  useRecordPracticalOutcome,
  useStartDrivingTurn,
} from "@/hooks/practical-training/usePracticalMutations";
import { getApiErrorCode, getApiErrorMessage, isGloballyHandledError } from "@/lib/api/error-messages";
import { formatDateTime, toDateTimeLocal } from "@/lib/dates";
import {
  blockingConditions,
  conditionLabel,
  conditionsOf,
  formatDuration,
  onExistingLicence,
} from "@/lib/practical-training";
import { PRACTICAL_OUTCOME_LABELS } from "@/shared/constants/practical-training";
import type {
  DrivingReadiness,
  DrivingTurn,
  MarkedAttendance,
  PracticalOutcome,
  PracticalParticipant,
  PracticalSessionDetail,
} from "@/types/practical-training";
import { closeOnStale } from "./resource-dialogs";
import { ReadinessSummary } from "./roster";

export type DrivingAction =
  | { kind: "start-turn"; participant: PracticalParticipant }
  | { kind: "end-turn"; participant: PracticalParticipant }
  | { kind: "no-driving"; participant: PracticalParticipant }
  | { kind: "outcome"; participant: PracticalParticipant }
  | { kind: "absent"; participant: PracticalParticipant }
  | { kind: "correct-attendance"; participant: PracticalParticipant }
  | { kind: "correct-outcome"; participant: PracticalParticipant }
  | { kind: "correct-turn"; participant: PracticalParticipant; turn: DrivingTurn };

const OUTCOMES: PracticalOutcome[] = ["SUFFICIENT", "MORE_TRAINING_REQUIRED"];
const errorAlert = (message: string | null) =>
  message ? (
    <p role="alert" className="border-destructive/40 text-destructive rounded-md border p-3 text-sm">
      {message}
    </p>
  ) : null;

/** Buttons for one booked applicant; corrections and booking changes in a menu. */
export const ParticipantActions = ({
  session: s,
  participant: p,
  onAction,
  onMove,
  onCancel,
}: {
  session: PracticalSessionDetail;
  participant: PracticalParticipant;
  onAction: (action: DrivingAction) => void;
  /** Booking changes (office or the accepted instructor; booked, not marked). */
  onMove?: () => void;
  onCancel?: () => void;
}) => {
  const caps = s.capabilities;
  const record = useRecordPracticalAttendance(s.id);
  const running = s.status === "IN_PROGRESS";
  const live = p.attendanceStatus !== "CANCELLED";
  const finished = p.turns.filter((t) => t.endedAt);
  // One open turn per vehicle: only one person drives at a time.
  const vehicleBusy = s.counts.openTurns > 0 && !p.activeTurn;
  const canDrive = caps.canStartTurn && live && p.attendanceStatus !== "ABSENT" && !p.activeTurn;
  const canAssess = caps.canRecordOutcome && finished.length > 0 && !p.activeTurn && (p.feedbackDue || !p.outcome);
  type MenuItem = { label: string; action: DrivingAction } | null;
  const menu = ([
    caps.canCorrect && (p.attendanceStatus === "ATTENDED" || p.attendanceStatus === "ABSENT") && p.turns.length === 0
      ? { label: "Correct attendance", action: { kind: "correct-attendance", participant: p } as const }
      : null,
    caps.canCorrect && p.outcome
      ? { label: "Correct assessment", action: { kind: "correct-outcome", participant: p } as const }
      : null,
    ...(caps.canCorrect
      ? finished.map((t, i) => ({
          label: `Correct driving times (turn ${i + 1})`,
          action: { kind: "correct-turn", participant: p, turn: t } as const,
        }))
      : []),
    running && caps.canStartTurn && p.attendanceStatus === "ATTENDED" && p.turns.length === 0 && !p.noDrivingReason
      ? { label: "Didn't drive…", action: { kind: "no-driving", participant: p } as const }
      : null,
  ] as MenuItem[]).filter((x): x is NonNullable<MenuItem> => x !== null);
  const pendingBooking = p.attendanceStatus === "PENDING" && s.status === "SCHEDULED";

  const markPresent = () =>
    record.mutate(
      { participantIds: [p.id], status: "ATTENDED" },
      {
        onSuccess: () => toast.success(`${p.application.nameWithInitials}: present`),
        onError: (e) => {
          if (!isGloballyHandledError(e)) toast.error(getApiErrorMessage(e));
        },
      },
    );

  return (
    <>
      {caps.canRecordAttendance && p.attendanceStatus === "PENDING" && (
        <>
          <Button size="sm" variant="outline" onClick={markPresent} disabled={record.isPending}>
            {record.isPending ? <Loader2Icon className="animate-spin" /> : <CheckIcon />}
            Present
          </Button>
          <Button size="sm" variant="ghost" onClick={() => onAction({ kind: "absent", participant: p })}>
            <XIcon />
            Absent
          </Button>
        </>
      )}
      {p.activeTurn && caps.canStartTurn && (
        <Button size="sm" onClick={() => onAction({ kind: "end-turn", participant: p })}>
          <SquareIcon />
          Stop driving
        </Button>
      )}
      {canDrive && (
        <Button
          size="sm"
          variant={p.attendanceStatus === "ATTENDED" ? "default" : "outline"}
          onClick={() => onAction({ kind: "start-turn", participant: p })}
          disabled={vehicleBusy}
          title={vehicleBusy ? "Someone else is driving the vehicle" : undefined}
        >
          <CarIcon />
          {finished.length > 0 ? "Drive again" : "Start driving"}
        </Button>
      )}
      {canAssess && (
        <Button size="sm" variant="outline" onClick={() => onAction({ kind: "outcome", participant: p })}>
          <ClipboardCheckIcon />
          Assess
        </Button>
      )}
      {pendingBooking && onMove && (
        <Button size="sm" variant="ghost" onClick={onMove}>
          <ArrowRightLeftIcon />
          Move
        </Button>
      )}
      {pendingBooking && onCancel && (
        <Button
          size="sm"
          variant="ghost"
          className="text-destructive"
          onClick={onCancel}
          aria-label={`Cancel ${p.application.nameWithInitials}'s booking`}
        >
          <XCircleIcon />
          Cancel
        </Button>
      )}
      {menu.length > 0 && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="icon" variant="ghost" aria-label={`More for ${p.application.nameWithInitials}`}>
              <MoreHorizontalIcon />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {menu.map((m) => (
              <DropdownMenuItem key={m.label} onSelect={() => onAction(m.action)}>
                {m.label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </>
  );
};

// ── Dialog bodies ──────────────────────────────────────────────────────────

type BodyProps = { session: PracticalSessionDetail; onDone: () => void };

const StartTurnBody = ({
  session,
  participant: p,
  readiness,
  onDone,
}: BodyProps & { participant: PracticalParticipant; readiness: DrivingReadiness | null | undefined }) => {
  const start = useStartDrivingTurn(session.id);
  // Safe to retry: the same id for this dialog.
  const [requestId] = useState(() => crypto.randomUUID());
  const [askLicence, setAskLicence] = useState(() => Boolean(readiness && onExistingLicence(readiness.conditions)));
  const [licenceNote, setLicenceNote] = useState("");
  const [notes, setNotes] = useState("");
  const [blocked, setBlocked] = useState<string[] | null>(null);
  const [errors, setErrors] = useState<{ licence?: string }>({});
  const [alert, setAlert] = useState<string | null>(null);
  const preBlocking = readiness ? blockingConditions(readiness.conditions) : [];

  const submit = () => {
    if (askLicence && !licenceNote.trim()) {
      setErrors({ licence: "Say how you checked their licence" });
      return;
    }
    setErrors({});
    setAlert(null);
    start.mutate(
      {
        participantId: p.id,
        requestId,
        ...(p.attendanceStatus === "PENDING" ? { markAttended: true } : {}),
        ...(askLicence && licenceNote.trim() ? { existingLicenceNote: licenceNote.trim() } : {}),
        ...(notes.trim() ? { notes: notes.trim() } : {}),
      },
      {
        onSuccess: () => {
          toast.success(`${p.application.nameWithInitials} is driving`);
          onDone();
        },
        onError: (e) => {
          if (closeOnStale(e, onDone)) return;
          const code = getApiErrorCode(e);
          if (code === "EXISTING_LICENCE_CONFIRMATION_REQUIRED") {
            setAskLicence(true);
            setErrors({ licence: "Say how you checked their licence" });
            return;
          }
          if (code === "DRIVING_NOT_AUTHORIZED") {
            setBlocked(blockingConditions(conditionsOf((e as { details?: unknown }).details)));
            return;
          }
          setAlert(getApiErrorMessage(e));
        },
      },
    );
  };

  return (
    <div className="grid gap-4">
      {readiness ? (
        <ReadinessSummary readiness={readiness} />
      ) : (
        <p className="text-muted-foreground text-sm">Driving conditions are checked when you start.</p>
      )}
      {(blocked ?? (preBlocking.length > 0 ? preBlocking : null)) && (
        <div role="alert" className="rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-900 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-200">
          <p className="font-medium">They can&apos;t drive until these are resolved:</p>
          <ul className="mt-1 list-disc pl-5">
            {(blocked ?? preBlocking).map((c) => (
              <li key={c}>{conditionLabel(c)}</li>
            ))}
          </ul>
          <p className="mt-1 text-xs">Nobody can override this. The office resolves it on the application.</p>
        </div>
      )}
      {askLicence && (
        <div className="grid gap-2">
          <Label htmlFor="pst-licence">How did you check their existing licence?</Label>
          <Textarea
            id="pst-licence"
            rows={2}
            maxLength={500}
            placeholder="e.g. Saw their licence card, class B, valid to 2029"
            value={licenceNote}
            onChange={(e) => setLicenceNote(e.target.value)}
            disabled={start.isPending}
            {...errorProps("pst-licence-error", errors.licence)}
          />
          <FieldError id="pst-licence-error" message={errors.licence} />
        </div>
      )}
      <div className="grid gap-2">
        <Label htmlFor="pst-notes">Notes (optional)</Label>
        <Input
          id="pst-notes"
          maxLength={1000}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          disabled={start.isPending}
        />
      </div>
      {p.attendanceStatus === "PENDING" && (
        <p className="text-muted-foreground text-xs">They&apos;re also marked present.</p>
      )}
      {errorAlert(alert)}
      <DialogFooter>
        <Button variant="outline" onClick={onDone} disabled={start.isPending}>
          Cancel
        </Button>
        <Button onClick={submit} disabled={start.isPending || Boolean(blocked)}>
          {start.isPending ? <Loader2Icon className="animate-spin" /> : <CarIcon />}
          Start driving
        </Button>
      </DialogFooter>
    </div>
  );
};

const EndTurnBody = ({ session, participant: p, onDone }: BodyProps & { participant: PracticalParticipant }) => {
  const end = useEndDrivingTurn(session.id);
  const [notes, setNotes] = useState("");
  const [alert, setAlert] = useState<string | null>(null);
  const turnId = p.activeTurn?.id;

  const submit = () => {
    if (!turnId) return;
    end.mutate(
      { participantId: p.id, turnId, notes },
      {
        onSuccess: (detail) => {
          const turn = detail.participants.find((x) => x.id === p.id)?.turns.find((t) => t.id === turnId);
          toast.success(
            `${p.application.nameWithInitials} stopped driving${turn?.durationSeconds != null ? ` (${formatDuration(turn.durationSeconds)})` : ""}`,
          );
          onDone();
        },
        onError: (e) => {
          if (closeOnStale(e, onDone)) return;
          setAlert(getApiErrorMessage(e));
        },
      },
    );
  };

  return (
    <div className="grid gap-4">
      <div className="grid gap-2">
        <Label htmlFor="pet-notes">Notes (optional)</Label>
        <Textarea
          id="pet-notes"
          rows={2}
          maxLength={1000}
          placeholder="e.g. Practised hill starts"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          disabled={end.isPending}
        />
      </div>
      <p className="text-muted-foreground text-xs">The server records the exact end time.</p>
      {errorAlert(alert)}
      <DialogFooter>
        <Button variant="outline" onClick={onDone} disabled={end.isPending}>
          Keep driving
        </Button>
        <Button onClick={submit} disabled={end.isPending || !turnId}>
          {end.isPending ? <Loader2Icon className="animate-spin" /> : <SquareIcon />}
          Stop driving
        </Button>
      </DialogFooter>
    </div>
  );
};

/** A reason (required): no driving, absent, attendance correction. */
const ReasonBody = ({
  label,
  placeholder,
  confirm,
  pending,
  onSubmit,
  onDone,
  extra,
  error: serverError,
}: {
  label: string;
  placeholder: string;
  confirm: string;
  pending: boolean;
  onSubmit: (reason: string) => void;
  onDone: () => void;
  extra?: React.ReactNode;
  error: string | null;
}) => {
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string>();
  return (
    <div className="grid gap-4">
      {extra}
      <div className="grid gap-2">
        <Label htmlFor="pr-reason">{label}</Label>
        <Textarea
          id="pr-reason"
          rows={2}
          maxLength={500}
          placeholder={placeholder}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          disabled={pending}
          {...errorProps("pr-reason-error", error)}
        />
        <FieldError id="pr-reason-error" message={error} />
      </div>
      {errorAlert(serverError)}
      <DialogFooter>
        <Button variant="outline" onClick={onDone} disabled={pending}>
          Cancel
        </Button>
        <Button
          onClick={() => {
            if (!reason.trim()) setError("Give a reason");
            else {
              setError(undefined);
              onSubmit(reason.trim());
            }
          }}
          disabled={pending}
        >
          {pending && <Loader2Icon className="animate-spin" />}
          {confirm}
        </Button>
      </DialogFooter>
    </div>
  );
};

const NoDrivingBody = ({ session, participant: p, onDone }: BodyProps & { participant: PracticalParticipant }) => {
  const record = useRecordNoDriving(session.id);
  const [alert, setAlert] = useState<string | null>(null);
  return (
    <ReasonBody
      label="Why didn't they drive?"
      placeholder="e.g. Felt unwell"
      confirm="Save"
      pending={record.isPending}
      error={alert}
      onDone={onDone}
      onSubmit={(reason) =>
        record.mutate(
          { participantId: p.id, reason },
          {
            onSuccess: () => {
              toast.success("Saved");
              onDone();
            },
            onError: (e) => {
              if (!closeOnStale(e, onDone)) setAlert(getApiErrorMessage(e));
            },
          },
        )
      }
    />
  );
};

const AbsentBody = ({ session, participant: p, onDone }: BodyProps & { participant: PracticalParticipant }) => {
  const record = useRecordPracticalAttendance(session.id);
  const [notes, setNotes] = useState("");
  const [alert, setAlert] = useState<string | null>(null);
  const submit = () =>
    record.mutate(
      { participantIds: [p.id], status: "ABSENT", ...(notes.trim() ? { absenceNotes: notes.trim() } : {}) },
      {
        onSuccess: () => {
          toast.success(`${p.application.nameWithInitials}: absent`);
          onDone();
        },
        onError: (e) => {
          if (!closeOnStale(e, onDone)) setAlert(getApiErrorMessage(e));
        },
      },
    );
  return (
    <div className="grid gap-4">
      <div className="grid gap-2">
        <Label htmlFor="pab-notes">Notes (optional)</Label>
        <Input
          id="pab-notes"
          maxLength={500}
          placeholder="e.g. Called to say they're ill"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          disabled={record.isPending}
        />
      </div>
      {errorAlert(alert)}
      <DialogFooter>
        <Button variant="outline" onClick={onDone} disabled={record.isPending}>
          Cancel
        </Button>
        <Button onClick={submit} disabled={record.isPending}>
          {record.isPending && <Loader2Icon className="animate-spin" />}
          Mark absent
        </Button>
      </DialogFooter>
    </div>
  );
};

/** Assessment (record or correct): the only thing that completes a class. */
const OutcomeBody = ({
  session,
  participant: p,
  correcting,
  onDone,
}: BodyProps & { participant: PracticalParticipant; correcting: boolean }) => {
  const record = useRecordPracticalOutcome(session.id);
  const correct = useCorrectPracticalOutcome(session.id);
  const mutation = correcting ? correct : record;
  const [outcome, setOutcome] = useState<PracticalOutcome | "">(correcting && p.outcome ? p.outcome : "");
  const [feedback, setFeedback] = useState(correcting ? (p.feedback ?? "") : "");
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<{ outcome?: string; feedback?: string; reason?: string }>({});
  const [alert, setAlert] = useState<string | null>(null);

  const submit = () => {
    const next: typeof errors = {};
    if (!outcome) next.outcome = "Choose the assessment";
    if (!feedback.trim()) next.feedback = "Write feedback for the applicant's record";
    if (correcting && !reason.trim()) next.reason = "Say why it's being corrected";
    setErrors(next);
    if (Object.keys(next).length || !outcome) return;
    setAlert(null);
    const handlers = {
      onSuccess: () => {
        toast.success(correcting ? "Assessment corrected" : `${p.application.nameWithInitials}: ${PRACTICAL_OUTCOME_LABELS[outcome]}`);
        onDone();
      },
      onError: (e: unknown) => {
        if (!closeOnStale(e, onDone)) setAlert(getApiErrorMessage(e));
      },
    };
    if (correcting) correct.mutate({ participantId: p.id, outcome, feedback: feedback.trim(), reason: reason.trim() }, handlers);
    else record.mutate({ participantId: p.id, outcome, feedback: feedback.trim() }, handlers);
  };

  return (
    <div className="grid gap-4">
      <p className="text-muted-foreground text-sm">
        Drove {p.turns.filter((t) => t.endedAt).length} time(s), {formatDuration(p.drivingSeconds)} in all. Only
        &ldquo;Sufficient&rdquo; completes the class; it says nothing about the official test.
      </p>
      <fieldset className="grid gap-2">
        <legend className="mb-1 text-sm font-medium">Assessment</legend>
        <RadioGroup
          value={outcome}
          onValueChange={(v) => setOutcome(v as PracticalOutcome)}
          aria-describedby={errors.outcome ? "po-outcome-error" : undefined}
          disabled={mutation.isPending}
        >
          {OUTCOMES.map((o) => (
            <Label key={o} htmlFor={`po-${o}`} className="flex items-center gap-2 font-normal">
              <RadioGroupItem id={`po-${o}`} value={o} />
              {PRACTICAL_OUTCOME_LABELS[o]}
            </Label>
          ))}
        </RadioGroup>
        <FieldError id="po-outcome-error" message={errors.outcome} />
      </fieldset>
      <div className="grid gap-2">
        <Label htmlFor="po-feedback">Feedback</Label>
        <Textarea
          id="po-feedback"
          rows={3}
          maxLength={1000}
          placeholder="e.g. Good control; needs more practice reversing"
          value={feedback}
          onChange={(e) => setFeedback(e.target.value)}
          disabled={mutation.isPending}
          {...errorProps("po-feedback-error", errors.feedback)}
        />
        <FieldError id="po-feedback-error" message={errors.feedback} />
      </div>
      {correcting && (
        <div className="grid gap-2">
          <Label htmlFor="po-reason">Reason for the correction</Label>
          <Input
            id="po-reason"
            maxLength={500}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            disabled={mutation.isPending}
            {...errorProps("po-reason-error", errors.reason)}
          />
          <FieldError id="po-reason-error" message={errors.reason} />
        </div>
      )}
      {errorAlert(alert)}
      <DialogFooter>
        <Button variant="outline" onClick={onDone} disabled={mutation.isPending}>
          Cancel
        </Button>
        <Button onClick={submit} disabled={mutation.isPending}>
          {mutation.isPending && <Loader2Icon className="animate-spin" />}
          {correcting ? "Save correction" : "Save assessment"}
        </Button>
      </DialogFooter>
    </div>
  );
};

const CorrectAttendanceBody = ({
  session,
  participant: p,
  onDone,
}: BodyProps & { participant: PracticalParticipant }) => {
  const correct = useCorrectPracticalAttendance(session.id);
  const target: MarkedAttendance = p.attendanceStatus === "ATTENDED" ? "ABSENT" : "ATTENDED";
  const [alert, setAlert] = useState<string | null>(null);
  return (
    <ReasonBody
      label="Reason"
      placeholder="e.g. Marked absent by mistake"
      confirm={target === "ATTENDED" ? "Change to present" : "Change to absent"}
      pending={correct.isPending}
      error={alert}
      onDone={onDone}
      extra={
        <p className="text-sm">
          Currently {p.attendanceStatus === "ATTENDED" ? "present" : "absent"}. This changes it to{" "}
          <span className="font-medium">{target === "ATTENDED" ? "present" : "absent"}</span>.
        </p>
      }
      onSubmit={(reason) =>
        correct.mutate(
          { participantId: p.id, status: target, reason },
          {
            onSuccess: () => {
              toast.success("Attendance corrected");
              onDone();
            },
            onError: (e) => {
              if (!closeOnStale(e, onDone)) setAlert(getApiErrorMessage(e));
            },
          },
        )
      }
    />
  );
};

const CorrectTurnBody = ({
  session,
  participant: p,
  turn,
  onDone,
}: BodyProps & { participant: PracticalParticipant; turn: DrivingTurn }) => {
  const correct = useCorrectDrivingTurn(session.id);
  const [start, setStart] = useState(() => toDateTimeLocal(new Date(turn.startedAt)));
  const [end, setEnd] = useState(() => (turn.endedAt ? toDateTimeLocal(new Date(turn.endedAt)) : ""));
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<{ start?: string; end?: string; reason?: string }>({});
  const [alert, setAlert] = useState<string | null>(null);
  const valid = (v: string) => Boolean(v) && !Number.isNaN(new Date(v).getTime());

  const submit = () => {
    const next: typeof errors = {};
    if (!valid(start)) next.start = "Enter the start";
    if (!valid(end)) next.end = "Enter the end";
    if (valid(start) && valid(end) && new Date(end) <= new Date(start)) next.end = "The end must be after the start";
    if (!reason.trim()) next.reason = "Give a reason";
    setErrors(next);
    if (Object.keys(next).length) return;
    setAlert(null);
    correct.mutate(
      {
        participantId: p.id,
        turnId: turn.id,
        startedAt: new Date(start).toISOString(),
        endedAt: new Date(end).toISOString(),
        reason: reason.trim(),
      },
      {
        onSuccess: () => {
          toast.success("Driving times corrected");
          onDone();
        },
        onError: (e) => {
          if (closeOnStale(e, onDone)) return;
          const code = getApiErrorCode(e);
          if (code === "TURN_TIMES_INVALID" || code === "TURN_TIMES_OVERLAP") {
            setErrors({ end: getApiErrorMessage(e) ?? undefined });
          } else setAlert(getApiErrorMessage(e));
        },
      },
    );
  };

  return (
    <div className="grid gap-4">
      <p className="text-muted-foreground text-sm">
        Recorded: {formatDateTime(turn.startedAt)} – {turn.endedAt ? formatDateTime(turn.endedAt) : "…"}. The times
        must fall within the session&apos;s actual times
        {session.actualStartAt ? ` (from ${formatDateTime(session.actualStartAt)})` : ""}.
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        {(
          [
            ["start", "Started", start, setStart],
            ["end", "Ended", end, setEnd],
          ] as const
        ).map(([key, label, value, set]) => (
          <div key={key} className="grid gap-2">
            <Label htmlFor={`pct-${key}`}>{label}</Label>
            <Input
              id={`pct-${key}`}
              type="datetime-local"
              step={1}
              value={value}
              onChange={(e) => set(e.target.value)}
              disabled={correct.isPending}
              {...errorProps(`pct-${key}-error`, errors[key])}
            />
            <FieldError id={`pct-${key}-error`} message={errors[key]} />
          </div>
        ))}
      </div>
      <div className="grid gap-2">
        <Label htmlFor="pct-reason">Reason</Label>
        <Input
          id="pct-reason"
          maxLength={500}
          placeholder="e.g. Forgot to stop the timer"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          disabled={correct.isPending}
          {...errorProps("pct-reason-error", errors.reason)}
        />
        <FieldError id="pct-reason-error" message={errors.reason} />
      </div>
      {errorAlert(alert)}
      <DialogFooter>
        <Button variant="outline" onClick={onDone} disabled={correct.isPending}>
          Cancel
        </Button>
        <Button onClick={submit} disabled={correct.isPending}>
          {correct.isPending && <Loader2Icon className="animate-spin" />}
          Save correction
        </Button>
      </DialogFooter>
    </div>
  );
};

const TITLES: Record<DrivingAction["kind"], string> = {
  "start-turn": "Start driving",
  "end-turn": "Stop driving",
  "no-driving": "Didn't drive",
  outcome: "Assess",
  absent: "Mark absent",
  "correct-attendance": "Correct attendance",
  "correct-outcome": "Correct the assessment",
  "correct-turn": "Correct driving times",
};

/** The dialog for one roster action. */
export const DrivingActionDialog = ({
  session,
  action,
  readiness,
  onClose,
}: {
  session: PracticalSessionDetail;
  action: DrivingAction | null;
  readiness: Map<string, DrivingReadiness | null> | undefined;
  onClose: () => void;
}) => {
  const shown = action;
  const p = shown?.participant;
  return (
    <Dialog open={Boolean(action)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{shown ? TITLES[shown.kind] : ""}</DialogTitle>
          <DialogDescription>
            {p ? `${p.application.nameWithInitials} · ${p.application.applicationNumber}` : ""}
          </DialogDescription>
        </DialogHeader>
        {action && p && (
          <div key={`${action.kind}-${p.id}`}>
            {action.kind === "start-turn" && (
              <StartTurnBody session={session} participant={p} readiness={readiness?.get(p.id)} onDone={onClose} />
            )}
            {action.kind === "end-turn" && <EndTurnBody session={session} participant={p} onDone={onClose} />}
            {action.kind === "no-driving" && <NoDrivingBody session={session} participant={p} onDone={onClose} />}
            {action.kind === "absent" && <AbsentBody session={session} participant={p} onDone={onClose} />}
            {action.kind === "outcome" && (
              <OutcomeBody session={session} participant={p} correcting={false} onDone={onClose} />
            )}
            {action.kind === "correct-outcome" && (
              <OutcomeBody session={session} participant={p} correcting onDone={onClose} />
            )}
            {action.kind === "correct-attendance" && (
              <CorrectAttendanceBody session={session} participant={p} onDone={onClose} />
            )}
            {action.kind === "correct-turn" && (
              <CorrectTurnBody session={session} participant={p} turn={action.turn} onDone={onClose} />
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};
