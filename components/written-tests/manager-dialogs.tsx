"use client";

import { useState } from "react";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { FieldError, errorProps } from "@/components/common/field-error";
import { FormErrorAlert } from "@/components/common/form-feedback";
import {
  useCorrectWrittenTestResult,
  useRecordHistoricalWrittenTest,
} from "@/hooks/written-tests/useWrittenTestMutations";
import { getApiErrorCode, getApiErrorMessage, isGloballyHandledError } from "@/lib/api/error-messages";
import { formatCalendarDate, isValidCalendarDate, todayInColombo } from "@/lib/dates";
import { actualDateIssue, scoreIssues } from "@/lib/written-tests";
import type { WrittenTestAttempt, WrittenTestCommandResult, WrittenTestResult } from "@/types/written-test";

type Outcome = "PASSED" | "FAILED" | "ABSENT";

const CLOSING_CODES = new Set([
  "CONCURRENT_MODIFICATION",
  "INVALID_WRITTEN_TEST_TRANSITION",
  "WRITTEN_TEST_NOT_FOUND",
  "APPLICATION_NOT_OPEN",
  "UNRESOLVED_WRITTEN_TEST_EXISTS",
  "WRITTEN_TEST_NOT_APPLICABLE",
]);
const DATE_CODES = new Set(["EXAM_EVENT_IN_FUTURE", "EXAM_DATE_BEFORE_APPOINTMENT", "ACTUAL_EXAM_DATE_REQUIRED"]);

type Fields = {
  outcome: Outcome | "";
  actualExamDate: string;
  score: string;
  maximumScore: string;
  resultReference: string;
  notes: string;
  reason: string;
};
type Errors = Partial<Record<keyof Fields, string>>;

const statusOf = (o: Outcome): { status: "COMPLETED" | "ABSENT"; result?: WrittenTestResult } =>
  o === "ABSENT" ? { status: "ABSENT" } : { status: "COMPLETED", result: o };

const OutcomeChoice = ({
  value,
  onChange,
  disabled,
  error,
}: {
  value: Outcome | "";
  onChange: (o: Outcome) => void;
  disabled: boolean;
  error?: string;
}) => (
  <div className="grid gap-2">
    <span className="text-sm font-medium" id="wt-m-outcome">
      Outcome
    </span>
    <RadioGroup
      aria-labelledby="wt-m-outcome"
      value={value}
      onValueChange={(v) => onChange(v as Outcome)}
      disabled={disabled}
      className="flex flex-wrap gap-4"
      aria-describedby={error ? "wt-m-outcome-error" : undefined}
    >
      {(
        [
          ["PASSED", "Passed"],
          ["FAILED", "Failed"],
          ["ABSENT", "Absent"],
        ] as const
      ).map(([v, label]) => (
        <div key={v} className="flex items-center gap-2">
          <RadioGroupItem id={`wt-m-${v}`} value={v} />
          <Label htmlFor={`wt-m-${v}`} className="font-normal">
            {label}
          </Label>
        </div>
      ))}
    </RadioGroup>
    <FieldError id="wt-m-outcome-error" message={error} />
  </div>
);

const ScoreFields = ({
  f,
  set,
  errors,
  disabled,
}: {
  f: Fields;
  set: <K extends keyof Fields>(k: K, v: Fields[K]) => void;
  errors: Errors;
  disabled: boolean;
}) => (
  <>
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="grid gap-2">
        <Label htmlFor="wt-m-score">Score (optional)</Label>
        <Input id="wt-m-score" inputMode="numeric" value={f.score} onChange={(e) => set("score", e.target.value)} disabled={disabled} {...errorProps("wt-m-score-error", errors.score)} />
        <FieldError id="wt-m-score-error" message={errors.score} />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="wt-m-max">Out of (optional)</Label>
        <Input id="wt-m-max" inputMode="numeric" value={f.maximumScore} onChange={(e) => set("maximumScore", e.target.value)} disabled={disabled} {...errorProps("wt-m-max-error", errors.maximumScore)} />
        <FieldError id="wt-m-max-error" message={errors.maximumScore} />
      </div>
    </div>
    <div className="grid gap-2">
      <Label htmlFor="wt-m-ref">Result reference (optional)</Label>
      <Input id="wt-m-ref" maxLength={100} value={f.resultReference} onChange={(e) => set("resultReference", e.target.value)} disabled={disabled} />
    </div>
  </>
);

const ReasonField = ({ f, set, errors, disabled, placeholder }: { f: Fields; set: <K extends keyof Fields>(k: K, v: Fields[K]) => void; errors: Errors; disabled: boolean; placeholder: string }) => (
  <div className="grid gap-2">
    <Label htmlFor="wt-m-reason">Reason</Label>
    <Textarea
      id="wt-m-reason"
      rows={2}
      maxLength={500}
      placeholder={placeholder}
      value={f.reason}
      onChange={(e) => set("reason", e.target.value)}
      disabled={disabled}
      {...errorProps("wt-m-reason-error", errors.reason)}
    />
    <FieldError id="wt-m-reason-error" message={errors.reason} />
  </div>
);

const useFields = (initial: Fields) => {
  const [f, setF] = useState<Fields>(initial);
  const [errors, setErrors] = useState<Errors>({});
  const set = <K extends keyof Fields>(k: K, v: Fields[K]) => {
    setF((x) => ({ ...x, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  };
  return { f, set, errors, setErrors };
};

const handleError = (
  e: unknown,
  setErrors: (e: Errors) => void,
  onDone: () => void,
) => {
  const code = getApiErrorCode(e) ?? "";
  if (isGloballyHandledError(e)) return onDone();
  if (DATE_CODES.has(code)) return setErrors({ actualExamDate: getApiErrorMessage(e) ?? undefined });
  if (code === "WRITTEN_TEST_SCORE_INVALID") return setErrors({ score: getApiErrorMessage(e) ?? undefined });
  if (code === "REASON_REQUIRED") return setErrors({ reason: getApiErrorMessage(e) ?? undefined });
  if (CLOSING_CODES.has(code)) {
    toast.error(getApiErrorMessage(e));
    onDone();
  }
};

const inlineCodes = new Set([...DATE_CODES, "WRITTEN_TEST_SCORE_INVALID", "REASON_REQUIRED"]);
const alertable = (error: unknown) =>
  error && !inlineCodes.has(getApiErrorCode(error) ?? "") && !isGloballyHandledError(error) ? error : null;

const afterCommand = (result: WrittenTestCommandResult, closed: boolean) => {
  if (result.financialReviewRequired) {
    toast.warning("A re-examination fee was charged for this exam and wasn't reversed. Review it in Payments (price correction or refund).", {
      duration: 10000,
    });
  }
  if (closed) toast.info("The application is closed: the correction is recorded, but its stage stays as it was.");
};

// ── Correct a result ───────────────────────────────────────────────────────

const CorrectForm = ({
  applicationId,
  attempt,
  applicationClosed,
  onDone,
}: {
  applicationId: string;
  attempt: WrittenTestAttempt;
  applicationClosed: boolean;
  onDone: () => void;
}) => {
  const correct = useCorrectWrittenTestResult(applicationId);
  const { f, set, errors, setErrors } = useFields({
    outcome: attempt.status === "ABSENT" ? "ABSENT" : (attempt.result ?? ""),
    actualExamDate: attempt.actualExamDate ?? "",
    score: attempt.score?.toString() ?? "",
    maximumScore: attempt.maximumScore?.toString() ?? "",
    resultReference: attempt.resultReference ?? "",
    notes: "",
    reason: "",
  });

  const submit = () => {
    const next: Errors = {};
    if (!f.outcome) next.outcome = "Choose the outcome";
    if (f.outcome && f.outcome !== "ABSENT") {
      const issue = actualDateIssue(f.actualExamDate, attempt.appointment.scheduledDate, todayInColombo());
      if (issue) next.actualExamDate = issue;
    }
    const scores = scoreIssues(f.score, f.maximumScore);
    if (scores.score) next.score = scores.score;
    if (scores.maximumScore) next.maximumScore = scores.maximumScore;
    if (!f.reason.trim()) next.reason = "Give a reason";
    setErrors(next);
    if (Object.keys(next).length || !f.outcome || !scores.values) return;
    const absent = f.outcome === "ABSENT";
    correct.mutate(
      {
        attemptId: attempt.id,
        expectedVersion: attempt.version,
        reason: f.reason.trim(),
        ...statusOf(f.outcome),
        ...(!absent && f.actualExamDate ? { actualExamDate: f.actualExamDate } : {}),
        ...(!absent ? { score: scores.values.score, maximumScore: scores.values.maximumScore } : {}),
        ...(!absent && f.resultReference.trim() ? { resultReference: f.resultReference.trim() } : {}),
        ...(f.notes.trim() ? { notes: f.notes.trim() } : {}),
      },
      {
        onSuccess: (result) => {
          toast.success(`Appointment ${attempt.appointmentNumber} corrected`);
          afterCommand(result, applicationClosed);
          onDone();
        },
        onError: (e) => handleError(e, setErrors, onDone),
      },
    );
  };

  const absent = f.outcome === "ABSENT";
  return (
    <div className="grid gap-4">
      <OutcomeChoice value={f.outcome} onChange={(o) => set("outcome", o)} disabled={correct.isPending} error={errors.outcome} />
      {f.outcome === "PASSED" && attempt.result === "FAILED" && attempt.reExaminationFee && (
        <p className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
          A re-examination fee was charged after this exam. It won&apos;t be reversed: review it in Payments afterwards.
        </p>
      )}
      {f.outcome === "FAILED" && attempt.result === "PASSED" && (
        <p className="text-muted-foreground text-sm">The stage stops being complete unless another pass exists.</p>
      )}
      {!absent && (
        <>
          <div className="grid gap-2">
            <Label htmlFor="wt-m-date">Date they sat the exam</Label>
            <Input
              id="wt-m-date"
              type="date"
              max={todayInColombo()}
              value={f.actualExamDate}
              onChange={(e) => set("actualExamDate", e.target.value)}
              disabled={correct.isPending}
              className="w-auto"
              {...errorProps("wt-m-date-error", errors.actualExamDate)}
            />
            <FieldError id="wt-m-date-error" message={errors.actualExamDate} />
          </div>
          <ScoreFields f={f} set={set} errors={errors} disabled={correct.isPending} />
        </>
      )}
      <div className="grid gap-2">
        <Label htmlFor="wt-m-notes">Notes (optional)</Label>
        <Textarea id="wt-m-notes" rows={2} maxLength={500} value={f.notes} onChange={(e) => set("notes", e.target.value)} disabled={correct.isPending} />
      </div>
      <ReasonField f={f} set={set} errors={errors} disabled={correct.isPending} placeholder="e.g. The DMT result sheet said passed" />
      {applicationClosed && (
        <p className="text-muted-foreground text-xs">
          The application is closed: the correction is recorded and flagged for review, but its stage stays as it was.
        </p>
      )}
      <FormErrorAlert error={alertable(correct.error)} />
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

export const CorrectResultDialog = ({
  applicationId,
  attempt,
  applicationClosed,
  open,
  onOpenChange,
}: {
  applicationId: string;
  attempt: WrittenTestAttempt | null;
  applicationClosed: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) => (
  <Dialog open={open && Boolean(attempt)} onOpenChange={onOpenChange}>
    <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>Correct appointment {attempt?.appointmentNumber}</DialogTitle>
        <DialogDescription>
          For a wrongly recorded result or attendance. The earlier values stay in the history.
        </DialogDescription>
      </DialogHeader>
      {open && attempt && (
        <CorrectForm
          key={`${attempt.id}-${attempt.version}`}
          applicationId={applicationId}
          attempt={attempt}
          applicationClosed={applicationClosed}
          onDone={() => onOpenChange(false)}
        />
      )}
    </DialogContent>
  </Dialog>
);

// ── Record a past exam ─────────────────────────────────────────────────────

const HistoricalForm = ({ applicationId, onDone }: { applicationId: string; onDone: () => void }) => {
  const record = useRecordHistoricalWrittenTest(applicationId);
  const [requestId] = useState(() => crypto.randomUUID());
  const { f, set, errors, setErrors } = useFields({
    outcome: "",
    actualExamDate: "",
    score: "",
    maximumScore: "",
    resultReference: "",
    notes: "",
    reason: "",
  });
  const [scheduledDate, setScheduledDate] = useState("");
  const [location, setLocation] = useState("");
  const [examReference, setExamReference] = useState("");
  const [scheduledError, setScheduledError] = useState<string>();

  const submit = () => {
    const today = todayInColombo();
    const next: Errors = {};
    if (!f.outcome) next.outcome = "Choose the outcome";
    const dateIssue = actualDateIssue(f.actualExamDate, scheduledDate && isValidCalendarDate(scheduledDate) ? scheduledDate : null, today);
    if (dateIssue) next.actualExamDate = dateIssue;
    let schedIssue: string | undefined;
    if (scheduledDate && !isValidCalendarDate(scheduledDate)) schedIssue = "Enter a valid date";
    else if (scheduledDate && scheduledDate > today) schedIssue = "Can't be in the future";
    setScheduledError(schedIssue);
    const scores = scoreIssues(f.score, f.maximumScore);
    if (scores.score) next.score = scores.score;
    if (scores.maximumScore) next.maximumScore = scores.maximumScore;
    if (!f.reason.trim()) next.reason = "Give a reason";
    setErrors(next);
    if (Object.keys(next).length || schedIssue || !f.outcome || !scores.values) return;
    const absent = f.outcome === "ABSENT";
    record.mutate(
      {
        requestId,
        reason: f.reason.trim(),
        ...statusOf(f.outcome),
        actualExamDate: f.actualExamDate,
        ...(scheduledDate ? { scheduledDate } : {}),
        ...(!absent ? { score: scores.values.score, maximumScore: scores.values.maximumScore } : {}),
        ...(!absent && f.resultReference.trim() ? { resultReference: f.resultReference.trim() } : {}),
        ...(f.notes.trim() ? { notes: f.notes.trim() } : {}),
        ...(location.trim() ? { location: location.trim() } : {}),
        ...(examReference.trim() ? { examReference: examReference.trim() } : {}),
      },
      {
        onSuccess: (result) => {
          toast.success(`Past exam recorded (${f.outcome === "ABSENT" ? "absent" : f.outcome === "PASSED" ? "passed" : "failed"})`);
          afterCommand(result, false);
          onDone();
        },
        onError: (e) => handleError(e, setErrors, onDone),
      },
    );
  };

  const absent = f.outcome === "ABSENT";
  return (
    <div className="grid gap-4">
      <OutcomeChoice value={f.outcome} onChange={(o) => set("outcome", o)} disabled={record.isPending} error={errors.outcome} />
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="wt-h-date">{absent ? "Appointment date" : "Date they sat the exam"}</Label>
          <Input id="wt-h-date" type="date" max={todayInColombo()} value={f.actualExamDate} onChange={(e) => set("actualExamDate", e.target.value)} disabled={record.isPending} {...errorProps("wt-h-date-error", errors.actualExamDate)} />
          <FieldError id="wt-h-date-error" message={errors.actualExamDate} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="wt-h-sched">Appointment date, if different (optional)</Label>
          <Input
            id="wt-h-sched"
            type="date"
            max={todayInColombo()}
            value={scheduledDate}
            onChange={(e) => {
              setScheduledDate(e.target.value);
              setScheduledError(undefined);
            }}
            disabled={record.isPending}
            {...errorProps("wt-h-sched-error", scheduledError)}
          />
          <FieldError id="wt-h-sched-error" message={scheduledError} />
        </div>
      </div>
      {!absent && <ScoreFields f={f} set={set} errors={errors} disabled={record.isPending} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="wt-h-location">Location (optional)</Label>
          <Input id="wt-h-location" maxLength={200} value={location} onChange={(e) => setLocation(e.target.value)} disabled={record.isPending} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="wt-h-ref">DMT reference (optional)</Label>
          <Input id="wt-h-ref" maxLength={100} value={examReference} onChange={(e) => setExamReference(e.target.value)} disabled={record.isPending} />
        </div>
      </div>
      <div className="grid gap-2">
        <Label htmlFor="wt-m-notes">Notes (optional)</Label>
        <Textarea id="wt-m-notes" rows={2} maxLength={500} value={f.notes} onChange={(e) => set("notes", e.target.value)} disabled={record.isPending} />
      </div>
      <ReasonField f={f} set={set} errors={errors} disabled={record.isPending} placeholder="e.g. Sat the exam before joining this school" />
      <FormErrorAlert error={alertable(record.error)} />
      <DialogFooter>
        <Button variant="outline" onClick={onDone} disabled={record.isPending}>
          Cancel
        </Button>
        <Button onClick={submit} disabled={record.isPending}>
          {record.isPending && <Loader2Icon className="animate-spin" />}
          Record past exam
        </Button>
      </DialogFooter>
    </div>
  );
};

export const HistoricalDialog = ({
  applicationId,
  open,
  onOpenChange,
}: {
  applicationId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>Record a past exam</DialogTitle>
        <DialogDescription>
          For an exam that already happened but was never recorded here (never a future date). It&apos;s marked
          &ldquo;Recorded later&rdquo;. Today is {formatCalendarDate(todayInColombo())}.
        </DialogDescription>
      </DialogHeader>
      {open && <HistoricalForm applicationId={applicationId} onDone={() => onOpenChange(false)} />}
    </DialogContent>
  </Dialog>
);
