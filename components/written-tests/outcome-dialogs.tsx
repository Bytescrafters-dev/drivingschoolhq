"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { Loader2Icon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { FieldError, errorProps } from "@/components/common/field-error";
import { FormErrorAlert } from "@/components/common/form-feedback";
import { useFinancialSummary } from "@/hooks/licence-applications/useLicenceApplications";
import {
  useAddReExaminationFee,
  useRecordWrittenTestAttendance,
  useRecordWrittenTestResult,
} from "@/hooks/written-tests/useWrittenTestMutations";
import { getApiErrorCode, getApiErrorMessage, isGloballyHandledError } from "@/lib/api/error-messages";
import { formatCalendarDate, todayInColombo } from "@/lib/dates";
import { amountIssue } from "@/lib/licence-applications";
import { formatLKR } from "@/lib/utils";
import { actualDateIssue, appointmentWhen, resultPayload, scoreIssues, type ResultForm } from "@/lib/written-tests";
import { THEORY_TRAINING } from "@/shared/constants/pageUrls";
import type { WrittenTestAttempt, WrittenTestCommandResult, WrittenTestResult } from "@/types/written-test";

/** The appointment changed underneath: say why and close. */
const CLOSING_CODES = new Set([
  "CONCURRENT_MODIFICATION",
  "INVALID_WRITTEN_TEST_TRANSITION",
  "WRITTEN_TEST_NOT_FOUND",
  "APPLICATION_NOT_OPEN",
]);
/** Errors that come from the fee / theory options (nothing was saved). */
const OPTION_CODES = new Set([
  "APPLICATION_PRICE_REVISION_CONFLICT",
  "APPLICATION_PACKAGE_PRICE_REQUIRED",
  "WRITTEN_TEST_FEE_ALREADY_RECORDED",
  "INVALID_FEE_AMOUNT",
  "TENANT_PERMISSION_DENIED",
  "THEORY_TRAINING_NOT_APPLICABLE",
  "APPLICATION_PRICE_REQUIRED",
]);

const DateField = ({
  id,
  label,
  value,
  onChange,
  error,
  disabled,
  hint,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  disabled: boolean;
  hint?: ReactNode;
}) => {
  const today = todayInColombo();
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <div className="flex flex-wrap gap-2">
        <Input
          id={id}
          type="date"
          max={today}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
          className="w-auto"
          {...errorProps(`${id}-error`, error)}
        />
        {/* Never filled in silently: the user confirms it. */}
        <Button type="button" variant="outline" size="sm" className="h-9" onClick={() => onChange(today)} disabled={disabled}>
          Today ({formatCalendarDate(today)})
        </Button>
      </div>
      {hint && <p className="text-muted-foreground text-xs">{hint}</p>}
      <FieldError id={`${id}-error`} message={error} />
    </div>
  );
};

/** "Current agreed price X; this adds Y." Totals come only from the backend. */
const FeePreview = ({ applicationId, amount }: { applicationId: string; amount: string }) => {
  const summary = useFinancialSummary(applicationId, true);
  if (summary.isPending) return <Skeleton className="h-5 w-64" />;
  if (summary.isError) {
    return <p className="text-destructive text-xs">Couldn&apos;t load the current price. The fee can still be checked when you save.</p>;
  }
  if (!summary.data.agreedPrice) {
    return <p className="text-xs text-amber-700 dark:text-amber-400">No price is agreed yet, so a fee can&apos;t be added.</p>;
  }
  return (
    <p className="text-muted-foreground text-xs">
      Current agreed price {formatLKR(summary.data.agreedPrice)}
      {amount.trim() && !amountIssue(amount, { allowZero: false }) ? `; this adds ${formatLKR(amount.trim())}` : ""}.
      Collect it with Payments.
    </p>
  );
};

type Kind = "result" | "attended" | "absent";

type Errors = Partial<Record<keyof ResultForm | "kind", string>>;

const emptyResult = (): ResultForm => ({
  result: "",
  actualExamDate: "",
  score: "",
  maximumScore: "",
  resultReference: "",
  notes: "",
  addFee: false,
  feeAmount: "",
  feeNotes: "",
  reopenTheory: false,
  reopenReason: "",
});

const theoryToast = (result: WrittenTestCommandResult) => {
  if (result.theoryTraining === "REOPENED") toast.success("Written test training reopened");
  else if (result.theoryTraining === "ALREADY_INCOMPLETE") {
    toast.info("Written test training is already incomplete: arrange classes in Written Test Training.");
  }
};

const OutcomeForm = ({
  applicationId,
  attempt,
  canAddFee,
  canReopenTheory,
  onDone,
}: {
  applicationId: string;
  attempt: WrittenTestAttempt;
  canAddFee: boolean;
  canReopenTheory: boolean;
  onDone: () => void;
}) => {
  const awaiting = attempt.status === "AWAITING_RESULT";
  const [kind, setKind] = useState<Kind | "">(awaiting ? "result" : "");
  const [form, setForm] = useState<ResultForm>(emptyResult);
  const [errors, setErrors] = useState<Errors>({});
  // The last submit included options and failed on them: offer to save without.
  const [optionsFailed, setOptionsFailed] = useState(false);
  const attendance = useRecordWrittenTestAttendance(applicationId);
  const record = useRecordWrittenTestResult(applicationId);
  const finance = useFinancialSummary(applicationId, canAddFee && form.result === "FAILED" && form.addFee);
  const pending = attendance.isPending || record.isPending;
  const today = todayInColombo();

  const set = <K extends keyof ResultForm>(key: K, value: ResultForm[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const closeOn = (e: unknown) => {
    const code = getApiErrorCode(e) ?? "";
    if (CLOSING_CODES.has(code)) {
      toast.error(getApiErrorMessage(e));
      onDone();
      return true;
    }
    return false;
  };

  const submitAttendance = () => {
    const next: Errors = {};
    if (kind === "attended") {
      const issue = actualDateIssue(form.actualExamDate, attempt.appointment.scheduledDate, today);
      if (issue) next.actualExamDate = issue;
    }
    setErrors(next);
    if (Object.keys(next).length) return;
    attendance.mutate(
      {
        attemptId: attempt.id,
        input:
          kind === "attended"
            ? { status: "ATTENDED", actualExamDate: form.actualExamDate }
            : { status: "ABSENT", ...(form.notes.trim() ? { notes: form.notes.trim() } : {}) },
      },
      {
        onSuccess: () => {
          toast.success(kind === "attended" ? "Attendance recorded: result awaited" : "Marked absent");
          onDone();
        },
        onError: (e) => {
          if (isGloballyHandledError(e)) return onDone();
          const code = getApiErrorCode(e);
          if (code === "EXAM_EVENT_IN_FUTURE" || code === "EXAM_DATE_BEFORE_APPOINTMENT" || code === "ACTUAL_EXAM_DATE_REQUIRED") {
            setErrors({ actualExamDate: getApiErrorMessage(e) ?? undefined });
            return;
          }
          closeOn(e);
        },
      },
    );
  };

  const submitResult = (withOptions: boolean) => {
    const next: Errors = {};
    if (!form.result) next.result = "Choose the result";
    if (!awaiting) {
      const issue = actualDateIssue(form.actualExamDate, attempt.appointment.scheduledDate, today);
      if (issue) next.actualExamDate = issue;
    }
    const scores = scoreIssues(form.score, form.maximumScore);
    if (scores.score) next.score = scores.score;
    if (scores.maximumScore) next.maximumScore = scores.maximumScore;
    const failed = form.result === "FAILED";
    const withFee = withOptions && failed && canAddFee && form.addFee;
    const withReopen = withOptions && failed && canReopenTheory && form.reopenTheory;
    if (withFee) {
      const issue = amountIssue(form.feeAmount, { allowZero: false });
      if (issue) next.feeAmount = issue;
      else if (!finance.data) next.feeAmount = "Wait for the current price to load";
      else if (!finance.data.agreedPrice) next.feeAmount = "No price is agreed yet";
    }
    if (withReopen && !form.reopenReason.trim()) next.reopenReason = "Give a reason";
    setErrors(next);
    if (Object.keys(next).length || !scores.values) return;

    const body = resultPayload(
      form,
      { needsDate: !awaiting, financialSequence: finance.data?.financialSequence ?? null, withFee, withReopen },
      scores.values,
    );
    record.mutate(
      { attemptId: attempt.id, ...body },
      {
        onSuccess: (result) => {
          toast.success(
            `Appointment ${attempt.appointmentNumber}: ${form.result === "PASSED" ? "passed" : "failed"}${body.reExaminationFee ? ` · fee ${formatLKR(body.reExaminationFee.amount)} added` : ""}`,
          );
          theoryToast(result);
          onDone();
        },
        onError: (e) => {
          const code = getApiErrorCode(e) ?? "";
          const hadOptions = Boolean(body.reExaminationFee || body.reopenTheoryTraining);
          if (hadOptions && OPTION_CODES.has(code)) {
            setOptionsFailed(true);
            if (code === "APPLICATION_PRICE_REVISION_CONFLICT") void finance.refetch();
            return;
          }
          if (isGloballyHandledError(e)) return onDone();
          if (code === "EXAM_EVENT_IN_FUTURE" || code === "EXAM_DATE_BEFORE_APPOINTMENT" || code === "ACTUAL_EXAM_DATE_REQUIRED") {
            setErrors({ actualExamDate: getApiErrorMessage(e) ?? undefined });
            return;
          }
          if (code === "WRITTEN_TEST_SCORE_INVALID") {
            setErrors({ score: getApiErrorMessage(e) ?? undefined });
            return;
          }
          closeOn(e);
        },
      },
    );
  };

  const mutationError = kind === "result" ? record.error : attendance.error;
  const fieldCode = ["EXAM_EVENT_IN_FUTURE", "EXAM_DATE_BEFORE_APPOINTMENT", "ACTUAL_EXAM_DATE_REQUIRED", "WRITTEN_TEST_SCORE_INVALID"];
  const alertError =
    mutationError && !fieldCode.includes(getApiErrorCode(mutationError) ?? "") && !isGloballyHandledError(mutationError)
      ? mutationError
      : null;

  return (
    <div className="grid gap-4">
      {!awaiting && (
        <div className="grid gap-2">
          <span className="text-sm font-medium" id="wt-kind-label">
            What happened?
          </span>
          <RadioGroup
            aria-labelledby="wt-kind-label"
            value={kind}
            onValueChange={(v) => {
              setKind(v as Kind);
              setOptionsFailed(false);
            }}
            disabled={pending}
            className="gap-2"
          >
            {(
              [
                ["result", "They sat the exam, and the result is known"],
                ["attended", "They sat the exam; the result isn't known yet"],
                ["absent", "They didn't attend"],
              ] as const
            ).map(([value, label]) => (
              <div key={value} className="flex items-center gap-2">
                <RadioGroupItem id={`wt-kind-${value}`} value={value} />
                <Label htmlFor={`wt-kind-${value}`} className="font-normal">
                  {label}
                </Label>
              </div>
            ))}
          </RadioGroup>
        </div>
      )}

      {kind === "attended" && (
        <DateField
          id="wt-actual"
          label="Date they sat the exam"
          value={form.actualExamDate}
          onChange={(v) => set("actualExamDate", v)}
          error={errors.actualExamDate}
          disabled={pending}
        />
      )}

      {kind === "absent" && (
        <div className="grid gap-2">
          <Label htmlFor="wt-absence">Note (optional)</Label>
          <Textarea
            id="wt-absence"
            rows={2}
            maxLength={500}
            placeholder="e.g. Sick on the day"
            value={form.notes}
            onChange={(e) => set("notes", e.target.value)}
            disabled={pending}
          />
          <p className="text-muted-foreground text-xs">An absence isn&apos;t a failure. Book another appointment afterwards.</p>
        </div>
      )}

      {kind === "result" && (
        <>
          <div className="grid gap-2">
            <span className="text-sm font-medium" id="wt-result-label">
              Result reported by the DMT
            </span>
            <RadioGroup
              aria-labelledby="wt-result-label"
              value={form.result}
              onValueChange={(v) => {
                set("result", v as WrittenTestResult);
                setOptionsFailed(false);
              }}
              disabled={pending}
              className="flex gap-4"
              aria-describedby={errors.result ? "wt-result-error" : undefined}
            >
              {(["PASSED", "FAILED"] as const).map((r) => (
                <div key={r} className="flex items-center gap-2">
                  <RadioGroupItem id={`wt-result-${r}`} value={r} />
                  <Label htmlFor={`wt-result-${r}`} className="font-normal">
                    {r === "PASSED" ? "Passed" : "Failed"}
                  </Label>
                </div>
              ))}
            </RadioGroup>
            <FieldError id="wt-result-error" message={errors.result} />
          </div>

          {awaiting ? (
            <p className="text-muted-foreground text-sm">
              Sat the exam {formatCalendarDate(attempt.actualExamDate)}.
            </p>
          ) : (
            <DateField
              id="wt-actual"
              label="Date they sat the exam"
              value={form.actualExamDate}
              onChange={(v) => set("actualExamDate", v)}
              error={errors.actualExamDate}
              disabled={pending}
            />
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label htmlFor="wt-score">Score (optional)</Label>
              <Input
                id="wt-score"
                inputMode="numeric"
                value={form.score}
                onChange={(e) => set("score", e.target.value)}
                disabled={pending}
                {...errorProps("wt-score-error", errors.score)}
              />
              <FieldError id="wt-score-error" message={errors.score} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="wt-max">Out of (optional)</Label>
              <Input
                id="wt-max"
                inputMode="numeric"
                value={form.maximumScore}
                onChange={(e) => set("maximumScore", e.target.value)}
                disabled={pending}
                {...errorProps("wt-max-error", errors.maximumScore)}
              />
              <FieldError id="wt-max-error" message={errors.maximumScore} />
            </div>
          </div>
          <p className="text-muted-foreground -mt-2 text-xs">The score is kept for reference; it never decides the result.</p>
          <div className="grid gap-2">
            <Label htmlFor="wt-ref">Result reference (optional)</Label>
            <Input
              id="wt-ref"
              maxLength={100}
              value={form.resultReference}
              onChange={(e) => set("resultReference", e.target.value)}
              disabled={pending}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="wt-result-notes">Notes (optional)</Label>
            <Textarea
              id="wt-result-notes"
              rows={2}
              maxLength={500}
              value={form.notes}
              onChange={(e) => set("notes", e.target.value)}
              disabled={pending}
            />
          </div>

          {form.result === "FAILED" && (canAddFee || canReopenTheory) && (
            <fieldset className="grid gap-3 rounded-md border p-3">
              <legend className="px-1 text-sm font-medium">After a failure (optional)</legend>
              {canAddFee && (
                <div className="grid gap-2">
                  <div className="flex items-center gap-2">
                    <Checkbox
                      id="wt-add-fee"
                      checked={form.addFee}
                      onCheckedChange={(v) => set("addFee", v === true)}
                      disabled={pending}
                    />
                    <Label htmlFor="wt-add-fee" className="font-normal">
                      Add an agreed re-examination fee
                    </Label>
                  </div>
                  {form.addFee && (
                    <div className="grid gap-2 pl-6">
                      <Label htmlFor="wt-fee">Extra amount (LKR)</Label>
                      <Input
                        id="wt-fee"
                        inputMode="decimal"
                        placeholder="e.g. 500"
                        value={form.feeAmount}
                        onChange={(e) => set("feeAmount", e.target.value)}
                        disabled={pending}
                        {...errorProps("wt-fee-error", errors.feeAmount)}
                      />
                      <FieldError id="wt-fee-error" message={errors.feeAmount} />
                      <FeePreview applicationId={applicationId} amount={form.feeAmount} />
                      <Input
                        aria-label="Fee notes (optional)"
                        placeholder="Fee notes (optional)"
                        maxLength={1000}
                        value={form.feeNotes}
                        onChange={(e) => set("feeNotes", e.target.value)}
                        disabled={pending}
                      />
                    </div>
                  )}
                </div>
              )}
              {canReopenTheory && (
                <div className="grid gap-2">
                  <div className="flex items-center gap-2">
                    <Checkbox
                      id="wt-reopen"
                      checked={form.reopenTheory}
                      onCheckedChange={(v) => set("reopenTheory", v === true)}
                      disabled={pending}
                    />
                    <Label htmlFor="wt-reopen" className="font-normal">
                      Reopen written test training
                    </Label>
                  </div>
                  {form.reopenTheory && (
                    <div className="grid gap-2 pl-6">
                      <Textarea
                        aria-label="Reason for reopening training"
                        rows={2}
                        maxLength={500}
                        placeholder="Reason, e.g. Needs a refresher before the next attempt"
                        value={form.reopenReason}
                        onChange={(e) => set("reopenReason", e.target.value)}
                        disabled={pending}
                        {...errorProps("wt-reopen-error", errors.reopenReason)}
                      />
                      <FieldError id="wt-reopen-error" message={errors.reopenReason} />
                      <p className="text-muted-foreground text-xs">
                        Only completed training is reopened; if it isn&apos;t complete, arrange classes in{" "}
                        <Link href={THEORY_TRAINING} className="underline underline-offset-4">
                          Written Test Training
                        </Link>
                        .
                      </p>
                    </div>
                  )}
                </div>
              )}
              <p className="text-muted-foreground text-xs">
                All or nothing: if an option can&apos;t be saved, the result isn&apos;t saved either.
              </p>
            </fieldset>
          )}
        </>
      )}

      {optionsFailed && record.error ? (
        <div role="alert" className="grid gap-2 rounded-md border border-destructive/40 p-3 text-sm">
          <p className="text-destructive">
            Nothing was saved. {getApiErrorMessage(record.error)}
          </p>
          <div>
            <Button size="sm" variant="outline" onClick={() => submitResult(false)} disabled={pending}>
              Save the result without the fee or training
            </Button>
          </div>
        </div>
      ) : (
        <FormErrorAlert error={alertError} />
      )}

      <DialogFooter>
        <Button variant="outline" onClick={onDone} disabled={pending}>
          Cancel
        </Button>
        <Button
          onClick={() => {
            if (!kind) {
              setErrors({ kind: "Choose what happened" });
              return;
            }
            setOptionsFailed(false);
            if (kind === "result") submitResult(true);
            else submitAttendance();
          }}
          disabled={pending}
        >
          {pending && <Loader2Icon className="animate-spin" />}
          Save
        </Button>
      </DialogFooter>
      {errors.kind && (
        <p role="alert" className="text-destructive text-right text-sm">
          {errors.kind}
        </p>
      )}
    </div>
  );
};

/** Attendance and the result of the open appointment. */
export const OutcomeDialog = ({
  applicationId,
  attempt,
  canAddFee,
  canReopenTheory,
  open,
  onOpenChange,
  loading,
  loadError,
  onRetry,
  applicant,
}: {
  applicationId: string;
  attempt: WrittenTestAttempt | null;
  canAddFee: boolean;
  canReopenTheory: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The appointment is still loading (from the list). */
  loading?: boolean;
  loadError?: boolean;
  onRetry?: () => void;
  /** e.g. "A. B. Perera (LA-000123)" when opened from a list. */
  applicant?: string;
}) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>
          {attempt ? `Record the outcome of appointment ${attempt.appointmentNumber}` : "Record the outcome"}
        </DialogTitle>
        <DialogDescription>
          {applicant && <span className="text-foreground mb-1 block font-medium">{applicant}</span>}
          {attempt
            ? `${appointmentWhen(attempt.appointment, formatCalendarDate)}${attempt.appointment.location ? ` · ${attempt.appointment.location}` : ""}. Record what the DMT reported; nothing is graded here.`
            : loadError
              ? "The appointment couldn't be loaded."
              : "Loading the appointment…"}
        </DialogDescription>
      </DialogHeader>
      {loadError && !attempt ? (
        <div className="flex items-center gap-3 rounded-md border border-dashed p-4 text-sm">
          Couldn&apos;t load the appointment.
          {onRetry && (
            <Button variant="outline" size="sm" onClick={onRetry}>
              Retry
            </Button>
          )}
        </div>
      ) : loading && !attempt ? (
        <div className="grid gap-2" aria-busy="true">
          <Skeleton className="h-24 w-full" />
          <span className="sr-only">Loading the appointment</span>
        </div>
      ) : (
        open &&
        attempt && (
          <OutcomeForm
            key={`${attempt.id}-${attempt.version}`}
            applicationId={applicationId}
            attempt={attempt}
            canAddFee={canAddFee}
            canReopenTheory={canReopenTheory}
            onDone={() => onOpenChange(false)}
          />
        )
      )}
    </DialogContent>
  </Dialog>
);

// ── Fee later ──────────────────────────────────────────────────────────────

const FeeForm = ({
  applicationId,
  attempt,
  onDone,
}: {
  applicationId: string;
  attempt: WrittenTestAttempt;
  onDone: () => void;
}) => {
  const fee = useAddReExaminationFee(applicationId);
  const finance = useFinancialSummary(applicationId, true);
  const [amount, setAmount] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string>();

  const submit = () => {
    const issue = amountIssue(amount, { allowZero: false });
    if (issue) return setError(issue);
    if (!finance.data) return setError("Wait for the current price to load");
    if (!finance.data.agreedPrice) return setError("No price is agreed yet");
    setError(undefined);
    fee.mutate(
      {
        attemptId: attempt.id,
        amount: amount.trim(),
        expectedFinancialSequence: finance.data.financialSequence,
        ...(notes.trim() ? { notes: notes.trim() } : {}),
      },
      {
        onSuccess: () => {
          toast.success(`Re-examination fee ${formatLKR(amount.trim())} added. Collect it with Payments.`);
          onDone();
        },
        onError: (e) => {
          const code = getApiErrorCode(e) ?? "";
          if (isGloballyHandledError(e)) return onDone();
          if (code === "APPLICATION_PRICE_REVISION_CONFLICT") void finance.refetch();
          if (code === "INVALID_FEE_AMOUNT") setError(getApiErrorMessage(e) ?? undefined);
          else if (CLOSING_CODES.has(code) || code === "WRITTEN_TEST_FEE_ALREADY_RECORDED" || code === "WRITTEN_TEST_NOT_FAILED") {
            toast.error(getApiErrorMessage(e));
            onDone();
          }
        },
      },
    );
  };

  return (
    <div className="grid gap-4">
      <div className="grid gap-2">
        <Label htmlFor="wt-fee-later">Extra amount (LKR)</Label>
        <Input
          id="wt-fee-later"
          inputMode="decimal"
          placeholder="e.g. 500"
          autoFocus
          value={amount}
          onChange={(e) => {
            setAmount(e.target.value);
            setError(undefined);
          }}
          disabled={fee.isPending}
          {...errorProps("wt-fee-later-error", error)}
        />
        <FieldError id="wt-fee-later-error" message={error} />
        <FeePreview applicationId={applicationId} amount={amount} />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="wt-fee-later-notes">Notes (optional)</Label>
        <Textarea
          id="wt-fee-later-notes"
          rows={2}
          maxLength={1000}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          disabled={fee.isPending}
        />
      </div>
      <FormErrorAlert
        error={fee.error && getApiErrorCode(fee.error) !== "INVALID_FEE_AMOUNT" && !isGloballyHandledError(fee.error) ? fee.error : null}
      />
      <DialogFooter>
        <Button variant="outline" onClick={onDone} disabled={fee.isPending}>
          Cancel
        </Button>
        <Button onClick={submit} disabled={fee.isPending}>
          {fee.isPending && <Loader2Icon className="animate-spin" />}
          Add fee
        </Button>
      </DialogFooter>
    </div>
  );
};

export const FeeDialog = ({
  applicationId,
  attempt,
  open,
  onOpenChange,
}: {
  applicationId: string;
  attempt: WrittenTestAttempt | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) => (
  <Dialog open={open && Boolean(attempt)} onOpenChange={onOpenChange}>
    <DialogContent className="sm:max-w-md">
      <DialogHeader>
        <DialogTitle>Add a re-examination fee</DialogTitle>
        <DialogDescription>
          {attempt ? `For failed appointment ${attempt.appointmentNumber}. ` : ""}
          It raises the agreed price; it isn&apos;t a payment. One fee per failed exam.
        </DialogDescription>
      </DialogHeader>
      {open && attempt && <FeeForm key={attempt.id} applicationId={applicationId} attempt={attempt} onDone={() => onOpenChange(false)} />}
    </DialogContent>
  </Dialog>
);
