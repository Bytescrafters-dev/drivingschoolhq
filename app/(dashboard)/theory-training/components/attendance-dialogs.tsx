"use client";

import { useState, type ReactNode } from "react";
import { Loader2Icon } from "lucide-react";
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
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { FieldError, errorProps } from "@/components/common/field-error";
import { FormErrorAlert } from "@/components/common/form-feedback";
import {
  useCorrectAttendance,
  useCorrectOutcome,
  useRecordAttendance,
  useRecordOutcome,
} from "@/hooks/theory-training/useTheoryMutations";
import { getApiErrorCode, getApiErrorMessage, isGloballyHandledError } from "@/lib/api/error-messages";
import { ATTENDANCE_LABELS, THEORY_OUTCOME_LABELS } from "@/shared/constants/theory-training";
import type { MarkedAttendance, Participant, TheoryOutcome } from "@/types/theory-training";

const FIELD_CODES = new Set(["REASON_REQUIRED", "FEEDBACK_REQUIRED", "VALIDATION_FAILED"]);
/** The roster changed underneath: say why and close. */
const CLOSING_CODES = new Set([
  "THEORY_PARTICIPANT_NOT_FOUND",
  "SESSION_NOT_IN_PROGRESS",
  "PARTICIPANT_NOT_PENDING",
  "PARTICIPANT_NOT_ATTENDED",
  "OUTCOME_ALREADY_RECORDED",
  "APPLICATION_NOT_OPEN",
  "ATTENDANCE_UNCHANGED",
]);

export type AttendanceAction =
  | { kind: "absent"; participant: Participant }
  | { kind: "outcome"; participant: Participant }
  | { kind: "correct-attendance"; participant: Participant }
  | { kind: "correct-outcome"; participant: Participant };

type Errors = { outcome?: string; text?: string; reason?: string };

/** Shared submit plumbing: field errors stay in the form; stale ones close it. */
const handleError = (
  e: unknown,
  setErrors: (errors: Errors) => void,
  onDone: () => void,
  field: keyof Errors,
) => {
  const code = getApiErrorCode(e) ?? "";
  if (FIELD_CODES.has(code)) setErrors({ [field]: getApiErrorMessage(e) ?? undefined });
  else if (isGloballyHandledError(e)) onDone();
  else if (CLOSING_CODES.has(code)) {
    toast.error(getApiErrorMessage(e));
    onDone();
  }
};

const alertable = (error: unknown) => {
  if (!error) return null;
  const code = getApiErrorCode(error) ?? "";
  return FIELD_CODES.has(code) || CLOSING_CODES.has(code) || isGloballyHandledError(error) ? null : error;
};

const TextField = ({
  id,
  label,
  value,
  onChange,
  error,
  disabled,
  placeholder,
  rows = 3,
  hint,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  disabled: boolean;
  placeholder?: string;
  rows?: number;
  hint?: ReactNode;
}) => (
  <div className="grid gap-2">
    <Label htmlFor={id}>{label}</Label>
    <Textarea
      id={id}
      rows={rows}
      maxLength={2000}
      placeholder={placeholder}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      disabled={disabled}
      {...errorProps(`${id}-error`, error)}
    />
    {hint && <p className="text-muted-foreground text-xs">{hint}</p>}
    <FieldError id={`${id}-error`} message={error} />
  </div>
);

const OutcomeChoice = ({
  value,
  onChange,
  error,
  disabled,
}: {
  value: TheoryOutcome | "";
  onChange: (value: TheoryOutcome) => void;
  error?: string;
  disabled: boolean;
}) => (
  <div className="grid gap-2">
    <span className="text-sm font-medium" id="outcome-label">
      Outcome
    </span>
    <RadioGroup
      aria-labelledby="outcome-label"
      value={value}
      onValueChange={(v) => onChange(v as TheoryOutcome)}
      disabled={disabled}
      aria-describedby={error ? "outcome-error" : undefined}
      className="gap-2"
    >
      <div className="flex items-start gap-2">
        <RadioGroupItem id="outcome-sufficient" value="SUFFICIENT" className="mt-0.5" />
        <Label htmlFor="outcome-sufficient" className="grid gap-0.5 font-normal">
          {THEORY_OUTCOME_LABELS.SUFFICIENT}
          <span className="text-muted-foreground text-xs">Completes written test training for this cycle.</span>
        </Label>
      </div>
      <div className="flex items-start gap-2">
        <RadioGroupItem id="outcome-more" value="MORE_TRAINING_REQUIRED" className="mt-0.5" />
        <Label htmlFor="outcome-more" className="grid gap-0.5 font-normal">
          {THEORY_OUTCOME_LABELS.MORE_TRAINING_REQUIRED}
          <span className="text-muted-foreground text-xs">They&apos;ll show under follow-ups to book again.</span>
        </Label>
      </div>
    </RadioGroup>
    <FieldError id="outcome-error" message={error} />
  </div>
);

const Footer = ({
  pending,
  onCancel,
  onSubmit,
  label,
  destructive,
}: {
  pending: boolean;
  onCancel: () => void;
  onSubmit: () => void;
  label: string;
  destructive?: boolean;
}) => (
  <DialogFooter>
    <Button variant="outline" onClick={onCancel} disabled={pending}>
      Cancel
    </Button>
    <Button variant={destructive ? "destructive" : "default"} onClick={onSubmit} disabled={pending}>
      {pending && <Loader2Icon className="animate-spin" />}
      {label}
    </Button>
  </DialogFooter>
);

// ── Mark absent (with an optional note) ────────────────────────────────────

const AbsentForm = ({ sessionId, participant, onDone }: FormProps) => {
  const record = useRecordAttendance(sessionId);
  const [notes, setNotes] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const submit = () =>
    record.mutate(
      { participantId: participant.id, status: "ABSENT", ...(notes.trim() ? { absenceNotes: notes.trim() } : {}) },
      {
        onSuccess: () => {
          toast.success(`${participant.application.nameWithInitials}: absent`);
          onDone();
        },
        onError: (e) => handleError(e, setErrors, onDone, "text"),
      },
    );
  return (
    <div className="grid gap-4">
      <TextField
        id="absence-notes"
        label="Note (optional)"
        rows={2}
        placeholder="e.g. Called in sick"
        value={notes}
        onChange={setNotes}
        error={errors.text}
        disabled={record.isPending}
      />
      <FormErrorAlert error={alertable(record.error)} />
      <Footer pending={record.isPending} onCancel={onDone} onSubmit={submit} label="Mark absent" destructive />
    </div>
  );
};

// ── Record an outcome ──────────────────────────────────────────────────────

const OutcomeForm = ({ sessionId, participant, onDone }: FormProps) => {
  const record = useRecordOutcome(sessionId);
  const [outcome, setOutcome] = useState<TheoryOutcome | "">("");
  const [feedback, setFeedback] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const submit = () => {
    const next: Errors = {
      outcome: outcome ? undefined : "Choose an outcome",
      text: feedback.trim() ? undefined : "Feedback is required",
    };
    setErrors(next);
    if (!outcome || !feedback.trim()) return;
    record.mutate(
      { participantId: participant.id, outcome, feedback: feedback.trim() },
      {
        onSuccess: () => {
          toast.success(`${participant.application.nameWithInitials}: ${THEORY_OUTCOME_LABELS[outcome]}`);
          onDone();
        },
        onError: (e) => handleError(e, setErrors, onDone, "text"),
      },
    );
  };
  return (
    <div className="grid gap-4">
      <OutcomeChoice value={outcome} onChange={setOutcome} error={errors.outcome} disabled={record.isPending} />
      <TextField
        id="outcome-feedback"
        label="Feedback"
        placeholder="What went well, and what to work on"
        value={feedback}
        onChange={setFeedback}
        error={errors.text}
        disabled={record.isPending}
        hint="Required for both outcomes. Once saved, changing it needs a correction."
      />
      <FormErrorAlert error={alertable(record.error)} />
      <Footer pending={record.isPending} onCancel={onDone} onSubmit={submit} label="Save outcome" />
    </div>
  );
};

// ── Corrections ────────────────────────────────────────────────────────────

const CorrectAttendanceForm = ({ sessionId, participant, onDone }: FormProps) => {
  const correct = useCorrectAttendance(sessionId);
  // Only the opposite of the current mark makes sense.
  const target: MarkedAttendance = participant.attendanceStatus === "ATTENDED" ? "ABSENT" : "ATTENDED";
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const submit = () => {
    if (!reason.trim()) {
      setErrors({ reason: "Give a reason" });
      return;
    }
    setErrors({});
    correct.mutate(
      { participantId: participant.id, status: target, reason: reason.trim() },
      {
        onSuccess: () => {
          toast.success(`${participant.application.nameWithInitials}: ${ATTENDANCE_LABELS[target].toLowerCase()}`);
          onDone();
        },
        onError: (e) => handleError(e, setErrors, onDone, "reason"),
      },
    );
  };
  return (
    <div className="grid gap-4">
      <p className="text-sm">
        Change <span className="font-medium">{ATTENDANCE_LABELS[participant.attendanceStatus]}</span> to{" "}
        <span className="font-medium">{ATTENDANCE_LABELS[target]}</span>.
      </p>
      {target === "ABSENT" && participant.outcome && (
        <p className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
          Their recorded outcome ({THEORY_OUTCOME_LABELS[participant.outcome]}) will be cleared. It stays in the
          history.
        </p>
      )}
      <TextField
        id="correct-attendance-reason"
        label="Reason"
        rows={2}
        placeholder="e.g. Scanned the wrong card"
        value={reason}
        onChange={setReason}
        error={errors.reason}
        disabled={correct.isPending}
      />
      <FormErrorAlert error={alertable(correct.error)} />
      <Footer pending={correct.isPending} onCancel={onDone} onSubmit={submit} label="Correct attendance" />
    </div>
  );
};

const CorrectOutcomeForm = ({ sessionId, participant, onDone }: FormProps) => {
  const correct = useCorrectOutcome(sessionId);
  const [outcome, setOutcome] = useState<TheoryOutcome | "">(participant.outcome ?? "");
  const [feedback, setFeedback] = useState("");
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const submit = () => {
    const next: Errors = {
      outcome: outcome ? undefined : "Choose an outcome",
      text: feedback.trim() ? undefined : "Feedback is required",
      reason: reason.trim() ? undefined : "Give a reason",
    };
    setErrors(next);
    if (!outcome || !feedback.trim() || !reason.trim()) return;
    correct.mutate(
      { participantId: participant.id, outcome, feedback: feedback.trim(), reason: reason.trim() },
      {
        onSuccess: () => {
          toast.success(`Outcome corrected: ${THEORY_OUTCOME_LABELS[outcome]}`);
          onDone();
        },
        onError: (e) => handleError(e, setErrors, onDone, "reason"),
      },
    );
  };
  return (
    <div className="grid gap-4">
      {participant.feedback && (
        <div className="bg-muted/50 rounded-md p-3 text-sm">
          <span className="text-muted-foreground block text-xs">Current feedback (kept in the history)</span>
          <span className="whitespace-pre-line">{participant.feedback}</span>
        </div>
      )}
      <OutcomeChoice value={outcome} onChange={setOutcome} error={errors.outcome} disabled={correct.isPending} />
      <TextField
        id="correct-outcome-feedback"
        label="New feedback"
        value={feedback}
        onChange={setFeedback}
        error={errors.text}
        disabled={correct.isPending}
      />
      <TextField
        id="correct-outcome-reason"
        label="Reason for the correction"
        rows={2}
        value={reason}
        onChange={setReason}
        error={errors.reason}
        disabled={correct.isPending}
      />
      <FormErrorAlert error={alertable(correct.error)} />
      <Footer pending={correct.isPending} onCancel={onDone} onSubmit={submit} label="Correct outcome" />
    </div>
  );
};

type FormProps = { sessionId: string; participant: Participant; onDone: () => void };

const TITLES: Record<AttendanceAction["kind"], (name: string) => string> = {
  absent: (n) => `Mark ${n} absent`,
  outcome: (n) => `Outcome for ${n}`,
  "correct-attendance": (n) => `Correct ${n}'s attendance`,
  "correct-outcome": (n) => `Correct ${n}'s outcome`,
};

const DESCRIPTIONS: Record<AttendanceAction["kind"], string> = {
  absent: "They'll show under follow-ups to book again.",
  outcome: "Attendance alone never completes the stage; only a Sufficient outcome does.",
  "correct-attendance": "Corrections are recorded with your reason.",
  "correct-outcome": "The earlier outcome and feedback stay in the history.",
};

/** One dialog for the per-applicant actions. */
export const AttendanceActionDialog = ({
  sessionId,
  action,
  onOpenChange,
}: {
  sessionId: string;
  action: AttendanceAction | null;
  onOpenChange: (open: boolean) => void;
}) => {
  const name = action?.participant.application.nameWithInitials ?? "";
  const done = () => onOpenChange(false);
  const props = action && { sessionId, participant: action.participant, onDone: done };
  const key = action?.participant.id;
  return (
    <Dialog open={Boolean(action)} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{action ? TITLES[action.kind](name) : ""}</DialogTitle>
          <DialogDescription>{action ? DESCRIPTIONS[action.kind] : ""}</DialogDescription>
        </DialogHeader>
        {action && props && action.kind === "absent" && <AbsentForm key={key} {...props} />}
        {action && props && action.kind === "outcome" && <OutcomeForm key={key} {...props} />}
        {action && props && action.kind === "correct-attendance" && <CorrectAttendanceForm key={key} {...props} />}
        {action && props && action.kind === "correct-outcome" && <CorrectOutcomeForm key={key} {...props} />}
      </DialogContent>
    </Dialog>
  );
};
