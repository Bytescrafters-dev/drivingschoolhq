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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { FieldError, errorProps } from "@/components/common/field-error";
import { FormErrorAlert } from "@/components/common/form-feedback";
import {
  useCancelWrittenTest,
  useCorrectWrittenTestAppointment,
  useRescheduleWrittenTest,
  useScheduleWrittenTest,
} from "@/hooks/written-tests/useWrittenTestMutations";
import { getApiErrorCode, getApiErrorMessage, isGloballyHandledError } from "@/lib/api/error-messages";
import { formatCalendarDate, timeNowInColombo, todayInColombo } from "@/lib/dates";
import {
  appointmentChanges,
  appointmentFields,
  appointmentFormOf,
  appointmentWhen,
  emptyAppointmentForm,
  examDateIssues,
  readinessFromError,
  unclearableBlanks,
  type AppointmentForm,
} from "@/lib/written-tests";
import {
  EXAM_LANGUAGES,
  EXAM_LANGUAGE_LABELS,
  EXAM_METHODS,
  EXAM_METHOD_LABELS,
} from "@/shared/constants/written-tests";
import type { WrittenTestAttempt, WrittenTestCommandResult } from "@/types/written-test";
import { ReadinessPanel, useReadinessReview } from "./readiness-review";

/** Blocker codes come back with the readiness: show it again. */
const READINESS_CODES = new Set([
  "EXAM_READINESS_ACKNOWLEDGEMENT_REQUIRED",
  "EXAM_READINESS_CHANGED",
  "APPLICATION_NOT_ACTIVE_FOR_EXAM",
  "WRITTEN_TEST_NOT_APPLICABLE",
  "WRITTEN_TEST_REQUIREMENT_UNRESOLVED",
  "UNRESOLVED_WRITTEN_TEST_EXISTS",
  "WRITTEN_TEST_ALREADY_PASSED",
]);
/** The appointment changed underneath: say why and close. */
const CLOSING_CODES = new Set([
  "CONCURRENT_MODIFICATION",
  "INVALID_WRITTEN_TEST_TRANSITION",
  "WRITTEN_TEST_NOT_FOUND",
  "APPLICATION_NOT_OPEN",
]);
const FIELD_CODES = new Set(["REASON_REQUIRED", "VALIDATION_FAILED", "EXAM_APPOINTMENT_IN_PAST", "INVALID_DATE"]);

export type AppointmentMode = "schedule" | "reschedule" | "fix";

type Errors = Partial<Record<keyof AppointmentForm | "reason" | "review", string>>;

const NONE = "__none__";

const AppointmentFormBody = ({
  mode,
  applicationId,
  attempt,
  onDone,
}: {
  mode: AppointmentMode;
  applicationId: string;
  attempt: WrittenTestAttempt | null;
  onDone: () => void;
}) => {
  const [original] = useState<AppointmentForm>(() =>
    attempt && mode === "fix" ? appointmentFormOf(attempt.appointment) : emptyAppointmentForm(),
  );
  const [form, setForm] = useState<AppointmentForm>(original);
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  // Kept for retries of the same action.
  const [requestId] = useState(() => crypto.randomUUID());
  const schedule = useScheduleWrittenTest(applicationId);
  const reschedule = useRescheduleWrittenTest(applicationId);
  const fix = useCorrectWrittenTestAppointment(applicationId);
  const mutation = mode === "schedule" ? schedule : mode === "reschedule" ? reschedule : fix;
  const pending = mutation.isPending;

  const { changes, timingChanged } = appointmentChanges(original, form);
  // A typo fix only needs a review when the date or time moves.
  const needsReview = mode !== "fix" || timingChanged;
  const review = useReadinessReview(applicationId, form.scheduledDate, {
    enabled: needsReview,
    replacingAppointment: mode !== "schedule",
  });

  const set = <K extends keyof AppointmentForm>(key: K, value: AppointmentForm[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined, review: undefined }));
  };

  const onSuccess = (result: WrittenTestCommandResult) => {
    const current = result.writtenTests.summary.currentAppointment;
    toast.success(
      mode === "fix"
        ? "Appointment corrected"
        : current
          ? `Appointment ${current.appointmentNumber}: ${appointmentWhen(current, formatCalendarDate)}`
          : "Appointment recorded",
    );
    onDone();
  };

  const onError = (e: unknown) => {
    const code = getApiErrorCode(e) ?? "";
    if (isGloballyHandledError(e)) {
      onDone();
      return;
    }
    if (READINESS_CODES.has(code)) {
      const fresh = readinessFromError((e as { details?: unknown }).details);
      if (fresh) review.replace(fresh);
      else void review.query.refetch();
      setErrors({ review: getApiErrorMessage(e) ?? undefined });
      return;
    }
    if (code === "EXAM_APPOINTMENT_IN_PAST") {
      setErrors({ [form.scheduledTime ? "scheduledTime" : "scheduledDate"]: getApiErrorMessage(e) ?? undefined });
      return;
    }
    if (code === "REASON_REQUIRED") {
      setErrors({ reason: getApiErrorMessage(e) ?? undefined });
      return;
    }
    if (CLOSING_CODES.has(code)) {
      toast.error(getApiErrorMessage(e));
      onDone();
    }
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const next: Errors = {};
    if (needsReview) Object.assign(next, examDateIssues(form.scheduledDate, form.scheduledTime, todayInColombo(), timeNowInColombo()));
    if (mode !== "schedule" && !reason.trim()) next.reason = "Give a reason";
    if (mode === "fix") {
      for (const key of unclearableBlanks(original, form)) next[key] = "Can't be cleared, only changed";
      if (Object.keys(changes).length === 0 && Object.keys(next).length === 0) {
        onDone();
        return;
      }
    }
    if (needsReview && !next.scheduledDate && !next.scheduledTime) {
      if (!review.view) next.review = "Wait for the readiness check to finish";
      else if (!review.view.clear) next.review = "This can't be scheduled while something blocks it";
      else if (!review.ready) next.review = "Tick each warning to confirm you reviewed it";
    }
    setErrors(next);
    if (Object.values(next).some(Boolean)) return;

    if (mode === "schedule") {
      schedule.mutate({ requestId, ...appointmentFields(form), ...review.reviewFields() }, { onSuccess, onError });
    } else if (mode === "reschedule" && attempt) {
      reschedule.mutate(
        { attemptId: attempt.id, requestId, reason: reason.trim(), ...appointmentFields(form), ...review.reviewFields() },
        { onSuccess, onError },
      );
    } else if (mode === "fix" && attempt) {
      fix.mutate(
        {
          attemptId: attempt.id,
          expectedVersion: attempt.version,
          reason: reason.trim(),
          ...changes,
          ...(timingChanged ? review.reviewFields() : {}),
        },
        { onSuccess, onError },
      );
    }
  };

  const text = (key: "location" | "examReference", label: string, placeholder: string, max: number) => (
    <div className="grid gap-2">
      <Label htmlFor={`wt-${key}`}>{label}</Label>
      <Input
        id={`wt-${key}`}
        value={form[key]}
        maxLength={max}
        placeholder={placeholder}
        onChange={(e) => set(key, e.target.value)}
        disabled={pending}
        {...errorProps(`wt-${key}-error`, errors[key])}
      />
      <FieldError id={`wt-${key}-error`} message={errors[key]} />
    </div>
  );

  const alertError =
    mutation.error && !FIELD_CODES.has(getApiErrorCode(mutation.error) ?? "") &&
    !READINESS_CODES.has(getApiErrorCode(mutation.error) ?? "") && !isGloballyHandledError(mutation.error)
      ? mutation.error
      : null;

  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="wt-date">Exam date</Label>
          <Input
            id="wt-date"
            type="date"
            min={todayInColombo()}
            value={form.scheduledDate}
            onChange={(e) => set("scheduledDate", e.target.value)}
            disabled={pending}
            {...errorProps("wt-date-error", errors.scheduledDate)}
          />
          <FieldError id="wt-date-error" message={errors.scheduledDate} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="wt-time">Time (optional)</Label>
          <Input
            id="wt-time"
            type="time"
            value={form.scheduledTime}
            onChange={(e) => set("scheduledTime", e.target.value)}
            disabled={pending}
            {...errorProps("wt-time-error", errors.scheduledTime)}
          />
          <FieldError id="wt-time-error" message={errors.scheduledTime} />
        </div>
      </div>

      {needsReview ? (
        <ReadinessPanel review={review} disabled={pending} error={errors.review} />
      ) : (
        <p className="text-muted-foreground text-xs">
          Changing the date or time checks readiness again (active applications only).
        </p>
      )}

      {text("location", "Location (optional)", "e.g. DMT Werahera", 200)}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="wt-language">Language (optional)</Label>
          <Select
            value={form.language || NONE}
            onValueChange={(v) => set("language", v === NONE ? "" : (v as AppointmentForm["language"]))}
            disabled={pending}
          >
            <SelectTrigger id="wt-language" className="w-full" aria-invalid={errors.language ? true : undefined}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE}>Not set</SelectItem>
              {EXAM_LANGUAGES.map((l) => (
                <SelectItem key={l} value={l}>
                  {EXAM_LANGUAGE_LABELS[l]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FieldError id="wt-language-error" message={errors.language} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="wt-method">Method (optional)</Label>
          <Select
            value={form.method || NONE}
            onValueChange={(v) => set("method", v === NONE ? "" : (v as AppointmentForm["method"]))}
            disabled={pending}
          >
            <SelectTrigger id="wt-method" className="w-full" aria-invalid={errors.method ? true : undefined}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE}>Not set</SelectItem>
              {EXAM_METHODS.map((m) => (
                <SelectItem key={m} value={m}>
                  {EXAM_METHOD_LABELS[m]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FieldError id="wt-method-error" message={errors.method} />
        </div>
      </div>
      {text("examReference", "DMT reference (optional)", "Reference the DMT gave, if any", 100)}
      <div className="grid gap-2">
        <Label htmlFor="wt-notes">Notes (optional)</Label>
        <Textarea
          id="wt-notes"
          rows={2}
          maxLength={500}
          value={form.notes}
          onChange={(e) => set("notes", e.target.value)}
          disabled={pending}
        />
      </div>
      {mode !== "schedule" && (
        <div className="grid gap-2">
          <Label htmlFor="wt-reason">Reason</Label>
          <Textarea
            id="wt-reason"
            rows={2}
            maxLength={500}
            placeholder={mode === "reschedule" ? "e.g. The DMT moved the exam" : "e.g. Typed the wrong date"}
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              setErrors((x) => ({ ...x, reason: undefined }));
            }}
            disabled={pending}
            {...errorProps("wt-reason-error", errors.reason)}
          />
          <FieldError id="wt-reason-error" message={errors.reason} />
        </div>
      )}
      <FormErrorAlert error={alertError} />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone} disabled={pending}>
          Cancel
        </Button>
        <Button type="submit" disabled={pending}>
          {pending && <Loader2Icon className="animate-spin" />}
          {mode === "schedule" ? "Record appointment" : mode === "reschedule" ? "Reschedule" : "Save correction"}
        </Button>
      </DialogFooter>
    </form>
  );
};

const TITLES: Record<AppointmentMode, string> = {
  schedule: "Record a written test appointment",
  reschedule: "Reschedule the written test",
  fix: "Fix the appointment details",
};

const DESCRIPTIONS: Record<AppointmentMode, string> = {
  schedule: "Enter the appointment the DMT gave. The system doesn't book with the DMT.",
  reschedule: "The current appointment is cancelled and linked to the new one. Its history is kept.",
  fix: "For data-entry mistakes only: nothing is cancelled. If the DMT moved the exam, reschedule instead.",
};

export const AppointmentDialog = ({
  mode,
  applicationId,
  attempt,
  open,
  onOpenChange,
  applicant,
}: {
  mode: AppointmentMode;
  applicationId: string;
  /** The open appointment (reschedule / fix). */
  attempt: WrittenTestAttempt | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** e.g. "A. B. Perera (LA-000123)" when opened from a list. */
  applicant?: string;
}) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>{TITLES[mode]}</DialogTitle>
        <DialogDescription>
          {applicant && <span className="text-foreground mb-1 block font-medium">{applicant}</span>}
          {DESCRIPTIONS[mode]}
          {attempt && mode !== "schedule" && (
            <span className="mt-1 block">
              Appointment {attempt.appointmentNumber}: {appointmentWhen(attempt.appointment, formatCalendarDate)}
            </span>
          )}
        </DialogDescription>
      </DialogHeader>
      {open && (
        <AppointmentFormBody
          key={`${mode}-${attempt?.id ?? "new"}`}
          mode={mode}
          applicationId={applicationId}
          attempt={attempt}
          onDone={() => onOpenChange(false)}
        />
      )}
    </DialogContent>
  </Dialog>
);

// ── Cancel ─────────────────────────────────────────────────────────────────

const CancelForm = ({
  applicationId,
  attempt,
  onDone,
}: {
  applicationId: string;
  attempt: WrittenTestAttempt;
  onDone: () => void;
}) => {
  const cancel = useCancelWrittenTest(applicationId);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string>();
  const submit = () => {
    if (!reason.trim()) {
      setError("Give a reason");
      return;
    }
    setError(undefined);
    cancel.mutate(
      { attemptId: attempt.id, reason: reason.trim() },
      {
        onSuccess: () => {
          toast.success(`Appointment ${attempt.appointmentNumber} cancelled`);
          onDone();
        },
        onError: (e) => {
          const code = getApiErrorCode(e) ?? "";
          if (code === "REASON_REQUIRED") setError(getApiErrorMessage(e) ?? undefined);
          else if (isGloballyHandledError(e)) onDone();
          else if (CLOSING_CODES.has(code)) {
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
        <Label htmlFor="wt-cancel-reason">Reason</Label>
        <Textarea
          id="wt-cancel-reason"
          rows={2}
          maxLength={500}
          autoFocus
          placeholder="e.g. The DMT cancelled the exam day"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          disabled={cancel.isPending}
          {...errorProps("wt-cancel-reason-error", error)}
        />
        <FieldError id="wt-cancel-reason-error" message={error} />
      </div>
      <FormErrorAlert
        error={cancel.error && getApiErrorCode(cancel.error) !== "REASON_REQUIRED" && !isGloballyHandledError(cancel.error) ? cancel.error : null}
      />
      <DialogFooter>
        <Button variant="outline" onClick={onDone} disabled={cancel.isPending}>
          Keep it
        </Button>
        <Button variant="destructive" onClick={submit} disabled={cancel.isPending}>
          {cancel.isPending && <Loader2Icon className="animate-spin" />}
          Cancel appointment
        </Button>
      </DialogFooter>
    </div>
  );
};

export const CancelAppointmentDialog = ({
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
        <DialogTitle>Cancel appointment {attempt?.appointmentNumber}?</DialogTitle>
        <DialogDescription>
          It stays in the history as cancelled. Record a new appointment when the DMT gives one.
        </DialogDescription>
      </DialogHeader>
      {open && attempt && <CancelForm key={attempt.id} applicationId={applicationId} attempt={attempt} onDone={() => onOpenChange(false)} />}
    </DialogContent>
  </Dialog>
);
