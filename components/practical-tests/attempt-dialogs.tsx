"use client";

import { useState, type ReactNode } from "react";
import { AlertTriangleIcon, Loader2Icon } from "lucide-react";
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { FieldError, errorProps } from "@/components/common/field-error";
import { FormErrorAlert } from "@/components/common/form-feedback";
import { FeePreview } from "@/components/licence-applications/fee-preview";
import { usePermissions } from "@/hooks/auth/usePermissions";
import { useFinancialSummary } from "@/hooks/licence-applications/useLicenceApplications";
import {
  PRACTICAL_TEST_STALE_CODES,
  useAddPracticalTestFee,
  useCancelPracticalTest,
  useCorrectPracticalTest,
  useMarkPracticalTestAbsent,
  useMarkPracticalTestConducted,
  useMarkPracticalTestNotConducted,
  useRaisePracticalTestReview,
  useRecordPracticalTestResult,
  useResolvePracticalTestReview,
  useSelectPracticalTestVehicle,
  useUpdatePracticalTestDetails,
} from "@/hooks/practical-tests/usePracticalTestMutations";
import { usePracticalTestAttempt } from "@/hooks/practical-tests/usePracticalTests";
import { getApiErrorCode, getApiErrorMessage, isGloballyHandledError } from "@/lib/api/error-messages";
import { formatCalendarDate, todayInColombo } from "@/lib/dates";
import { amountIssue } from "@/lib/licence-applications";
import {
  LIMITS,
  correctionFormOf,
  correctionInput,
  correctionIssues,
  correctionMakesPass,
  detailsIssues,
  detailsOf,
  detailsPatch,
  passWillNeedReview,
  resultFormOf,
  resultInput,
  resultIssues,
  testDateIssue,
  vehicleFormOf,
  vehicleInput,
  vehicleIssue,
  vehicleLabel,
  type CorrectionForm,
  type DetailsForm,
  type ResultForm,
  type VehicleForm,
} from "@/lib/practical-tests";
import { TenantPermission } from "@/shared/constants/permissions";
import {
  PRACTICAL_TEST_RESULT_LABELS,
  REVIEW_REASONS,
  REVIEW_REASON_LABELS,
  VEHICLE_RESTRICTION_LABELS,
  VEHICLE_SOURCE_LABELS,
} from "@/shared/constants/practical-tests";
import type {
  PracticalTestAttempt,
  PracticalTestCommandResult,
  PracticalTestResult,
  ReviewReason,
  VehicleRestriction,
} from "@/types/practical-test";
import { DetailsFields, VehicleFields } from "./practical-test-fields";

export type AttemptActionKind =
  | "cancel"
  | "details"
  | "vehicle"
  | "absent"
  | "conducted"
  | "not-conducted"
  | "result"
  | "fee"
  | "correct"
  | "raise-review"
  | "resolve-review";

export type AttemptAction = { kind: AttemptActionKind; attempt: PracticalTestAttempt };

type BodyProps = {
  applicationId: string;
  attempt: PracticalTestAttempt;
  onDone: () => void;
};

/** Notices from every command's flags. */
export const announce = (result: PracticalTestCommandResult, success: string) => {
  if (result.reviewRequired) {
    toast.warning(`${success}. The pass is under review and doesn't count until a manager resolves it.`);
  } else {
    toast.success(success);
  }
  if (result.financialReviewRequired) {
    toast.info("A re-examination fee exists on this attempt: check the agreed price in Payments. Nothing was reversed.");
  }
};

/** Stale or global errors close the dialog (the data was reloaded); others stay in the form. */
const handled = (e: unknown, onDone: () => void) => {
  if (isGloballyHandledError(e)) {
    onDone();
    return true;
  }
  if (PRACTICAL_TEST_STALE_CODES.has(getApiErrorCode(e) ?? "")) {
    toast.error(getApiErrorMessage(e));
    onDone();
    return true;
  }
  return false;
};

const Footer = ({
  pending,
  onCancel,
  onSubmit,
  label,
  variant,
}: {
  pending: boolean;
  onCancel: () => void;
  onSubmit: () => void;
  label: string;
  variant?: "destructive";
}) => (
  <DialogFooter>
    <Button variant="outline" onClick={onCancel} disabled={pending}>
      Cancel
    </Button>
    <Button onClick={onSubmit} disabled={pending} variant={variant}>
      {pending && <Loader2Icon className="animate-spin" />}
      {label}
    </Button>
  </DialogFooter>
);

/** A required reason (cancel, not examined, resolve review). */
const ReasonBody = ({
  label,
  placeholder,
  confirm,
  pending,
  error,
  onSubmit,
  onDone,
  intro,
  variant,
}: {
  label: string;
  placeholder: string;
  confirm: string;
  pending: boolean;
  error: unknown;
  onSubmit: (reason: string) => void;
  onDone: () => void;
  intro?: ReactNode;
  variant?: "destructive";
}) => {
  const [reason, setReason] = useState("");
  const [issue, setIssue] = useState<string>();
  return (
    <div className="grid gap-4">
      {intro}
      <div className="grid gap-1.5">
        <Label htmlFor="pta-reason">{label}</Label>
        <Textarea
          id="pta-reason"
          rows={2}
          maxLength={LIMITS.reason}
          placeholder={placeholder}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          disabled={pending}
          {...errorProps("pta-reason-error", issue)}
        />
        <FieldError id="pta-reason-error" message={issue} />
      </div>
      <FormErrorAlert error={error} />
      <Footer
        pending={pending}
        onCancel={onDone}
        label={confirm}
        variant={variant}
        onSubmit={() => {
          if (!reason.trim()) return setIssue("Give a reason");
          setIssue(undefined);
          onSubmit(reason.trim());
        }}
      />
    </div>
  );
};

// ── Appointment ────────────────────────────────────────────────────────────

const CancelBody = ({ applicationId, attempt, onDone }: BodyProps) => {
  const cancel = useCancelPracticalTest(applicationId);
  return (
    <ReasonBody
      label="Reason"
      placeholder="e.g. The applicant asked to postpone"
      confirm="Cancel appointment"
      variant="destructive"
      pending={cancel.isPending}
      error={cancel.error}
      onDone={onDone}
      onSubmit={(reason) =>
        cancel.mutate(
          { attemptId: attempt.id, reason },
          {
            onSuccess: (r) => {
              announce(r, `Class ${attempt.vehicleClassCode} appointment cancelled`);
              onDone();
            },
            onError: (e) => void handled(e, onDone),
          },
        )
      }
    />
  );
};

const DetailsBody = ({ applicationId, attempt, onDone }: BodyProps) => {
  const update = useUpdatePracticalTestDetails(applicationId);
  const before = detailsOf(attempt);
  const [form, setForm] = useState<DetailsForm>(before);
  const [errors, setErrors] = useState<Partial<Record<keyof DetailsForm, string>>>({});
  const submit = () => {
    const issues = detailsIssues(form);
    setErrors(issues);
    if (Object.keys(issues).length) return;
    const patch = detailsPatch(before, form);
    if (!patch) return onDone();
    update.mutate(
      { attemptId: attempt.id, ...patch, expectedVersion: attempt.version },
      {
        onSuccess: (r) => {
          announce(r, "Details saved");
          onDone();
        },
        onError: (e) => void handled(e, onDone),
      },
    );
  };
  return (
    <div className="grid gap-4">
      <DetailsFields idPrefix="ptd" value={form} onChange={setForm} errors={errors} disabled={update.isPending} />
      <p className="text-muted-foreground text-xs">Clear a field to remove it.</p>
      <FormErrorAlert error={update.error} />
      <Footer pending={update.isPending} onCancel={onDone} onSubmit={submit} label="Save" />
    </div>
  );
};

const VehicleBody = ({ applicationId, attempt, onDone }: BodyProps) => {
  const select = useSelectPracticalTestVehicle(applicationId);
  const [form, setForm] = useState<VehicleForm>(() => vehicleFormOf(attempt.vehicle));
  const [error, setError] = useState<string | null>(null);
  const submit = () => {
    const issue = vehicleIssue(form, true);
    setError(issue);
    const vehicle = vehicleInput(form);
    if (issue || !vehicle) return;
    select.mutate(
      { attemptId: attempt.id, vehicle, expectedVersion: attempt.version },
      {
        onSuccess: (r) => {
          announce(r, "Vehicle saved");
          onDone();
        },
        onError: (e) => {
          if (handled(e, onDone)) return;
          if ((getApiErrorCode(e) ?? "").startsWith("VEHICLE_")) setError(getApiErrorMessage(e));
        },
      },
    );
  };
  const vehicleError = select.error && (getApiErrorCode(select.error) ?? "").startsWith("VEHICLE_");
  return (
    <div className="grid gap-4">
      <VehicleFields
        idPrefix="ptv"
        value={form}
        onChange={setForm}
        error={error}
        disabled={select.isPending}
        vehicleClassCode={attempt.vehicleClassCode}
      />
      <p className="text-muted-foreground text-xs">A preselection only: nothing is reserved. Confirm it with the result.</p>
      <FormErrorAlert error={vehicleError ? null : select.error} />
      <Footer pending={select.isPending} onCancel={onDone} onSubmit={submit} label="Save vehicle" />
    </div>
  );
};

// ── Trial day ──────────────────────────────────────────────────────────────

const AbsentBody = ({ applicationId, attempt, onDone }: BodyProps) => {
  const absent = useMarkPracticalTestAbsent(applicationId);
  const [notes, setNotes] = useState("");
  const submit = () =>
    absent.mutate(
      { attemptId: attempt.id, notes },
      {
        onSuccess: (r) => {
          announce(r, `Class ${attempt.vehicleClassCode}: absent`);
          onDone();
        },
        onError: (e) => void handled(e, onDone),
      },
    );
  return (
    <div className="grid gap-4">
      <p className="text-sm">An absence isn&apos;t a failure. Schedule a reattempt afterwards.</p>
      <div className="grid gap-1.5">
        <Label htmlFor="ptab-notes">Notes (optional)</Label>
        <Input id="ptab-notes" maxLength={LIMITS.notes} value={notes} onChange={(e) => setNotes(e.target.value)} disabled={absent.isPending} />
      </div>
      <FormErrorAlert error={absent.error} />
      <Footer pending={absent.isPending} onCancel={onDone} onSubmit={submit} label="Mark absent" />
    </div>
  );
};

const ConductedBody = ({ applicationId, attempt, onDone }: BodyProps) => {
  const today = todayInColombo();
  const conducted = useMarkPracticalTestConducted(applicationId);
  const [date, setDate] = useState(attempt.scheduledDate <= today ? attempt.scheduledDate : today);
  const [issue, setIssue] = useState<string | null>(null);
  const submit = () => {
    const d = testDateIssue(date, attempt.scheduledDate, today);
    setIssue(d);
    if (d) return;
    conducted.mutate(
      { attemptId: attempt.id, actualTestDate: date },
      {
        onSuccess: (r) => {
          announce(r, `Class ${attempt.vehicleClassCode}: examined, result to follow`);
          onDone();
        },
        onError: (e) => {
          if (handled(e, onDone)) return;
          if ((getApiErrorCode(e) ?? "").startsWith("PRACTICAL_TEST_DATE")) setIssue(getApiErrorMessage(e));
        },
      },
    );
  };
  return (
    <div className="grid gap-4">
      <div className="grid gap-1.5">
        <Label htmlFor="ptc-date">Test date</Label>
        <Input
          id="ptc-date"
          type="date"
          className="w-44"
          min={attempt.scheduledDate}
          max={today}
          value={date}
          onChange={(e) => setDate(e.target.value)}
          disabled={conducted.isPending}
          {...errorProps("ptc-date-error", issue ?? undefined)}
        />
        <FieldError id="ptc-date-error" message={issue ?? undefined} />
      </div>
      <p className="text-muted-foreground text-xs">The applicant is checked in. Record the DMT result when it&apos;s known.</p>
      <FormErrorAlert error={conducted.error && !issue ? conducted.error : null} />
      <Footer pending={conducted.isPending} onCancel={onDone} onSubmit={submit} label="Save" />
    </div>
  );
};

const NotConductedBody = ({ applicationId, attempt, onDone }: BodyProps) => {
  const mark = useMarkPracticalTestNotConducted(applicationId);
  return (
    <ReasonBody
      label="Why didn't the DMT examine this class?"
      placeholder="e.g. The examiner didn't reach this class"
      confirm="Save"
      pending={mark.isPending}
      error={mark.error}
      onDone={onDone}
      intro={<p className="text-sm">The applicant attended. This isn&apos;t a failure.</p>}
      onSubmit={(reason) =>
        mark.mutate(
          { attemptId: attempt.id, reason },
          {
            onSuccess: (r) => {
              announce(r, `Class ${attempt.vehicleClassCode}: not examined`);
              onDone();
            },
            onError: (e) => void handled(e, onDone),
          },
        )
      }
    />
  );
};

const RESULTS: PracticalTestResult[] = ["PASSED", "FAILED"];

const ResultBody = ({
  applicationId,
  attempt,
  restrictions,
  canAddFee,
  onDone,
}: BodyProps & { restrictions?: VehicleRestriction[]; canAddFee: boolean }) => {
  const today = todayInColombo();
  const record = useRecordPracticalTestResult(applicationId);
  const [form, setForm] = useState<ResultForm>(() => resultFormOf(attempt, today));
  const [errors, setErrors] = useState<ReturnType<typeof resultIssues>>({});
  const withFee = canAddFee && form.result === "FAILED" && form.addFee;
  const finance = useFinancialSummary(applicationId, withFee);
  const set = (patch: Partial<ResultForm>) => setForm((f) => ({ ...f, ...patch }));
  const fromScheduled = attempt.status === "SCHEDULED";
  const source = form.keepVehicle && attempt.vehicle ? attempt.vehicle.source : form.vehicle.source || null;
  const reviewAhead = passWillNeedReview(form.result, source, restrictions);

  const submit = () => {
    const issues = resultIssues(form, attempt, today, (a) => amountIssue(a, { allowZero: false }));
    if (withFee && !finance.data) issues.feeAmount = "Wait for the current price to load";
    setErrors(issues);
    if (Object.keys(issues).length) return;
    record.mutate(
      { attemptId: attempt.id, ...resultInput(form, attempt, finance.data?.financialSequence ?? null) },
      {
        onSuccess: (r) => {
          announce(r, `Class ${attempt.vehicleClassCode}: ${PRACTICAL_TEST_RESULT_LABELS[form.result as PracticalTestResult]}`);
          onDone();
        },
        onError: (e) => {
          if (handled(e, onDone)) return;
          const code = getApiErrorCode(e) ?? "";
          if (code.startsWith("PRACTICAL_TEST_DATE") || code === "ACTUAL_TEST_DATE_REQUIRED") {
            setErrors({ actualTestDate: getApiErrorMessage(e) ?? undefined });
          } else if (code.startsWith("VEHICLE_") || code === "PRACTICAL_TEST_VEHICLE_CONFIRMATION_REQUIRED") {
            setErrors({ vehicle: getApiErrorMessage(e) ?? undefined });
          } else if (code === "PRACTICAL_TEST_ATTEMPT_NOT_CONDUCTED") {
            setErrors({ conducted: getApiErrorMessage(e) ?? undefined });
          }
        },
      },
    );
  };

  const fieldCode = getApiErrorCode(record.error) ?? "";
  const shownInField =
    fieldCode.startsWith("PRACTICAL_TEST_DATE") ||
    fieldCode.startsWith("VEHICLE_") ||
    ["ACTUAL_TEST_DATE_REQUIRED", "PRACTICAL_TEST_VEHICLE_CONFIRMATION_REQUIRED", "PRACTICAL_TEST_ATTEMPT_NOT_CONDUCTED"].includes(fieldCode);

  return (
    <div className="grid gap-4">
      <fieldset className="grid gap-2" aria-describedby={errors.result ? "ptres-result-error" : undefined}>
        <legend className="mb-1 text-sm font-medium">Result given by the DMT</legend>
        <RadioGroup value={form.result} onValueChange={(v) => set({ result: v as PracticalTestResult })} className="flex gap-6" disabled={record.isPending}>
          {RESULTS.map((r) => (
            <Label key={r} htmlFor={`ptres-${r}`} className="flex items-center gap-2 font-normal">
              <RadioGroupItem id={`ptres-${r}`} value={r} />
              {PRACTICAL_TEST_RESULT_LABELS[r]}
            </Label>
          ))}
        </RadioGroup>
        <FieldError id="ptres-result-error" message={errors.result} />
      </fieldset>

      {fromScheduled ? (
        <div className="grid gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="ptres-date">Test date</Label>
            <Input
              id="ptres-date"
              type="date"
              className="w-44"
              min={attempt.scheduledDate}
              max={today}
              value={form.actualTestDate}
              onChange={(e) => set({ actualTestDate: e.target.value })}
              disabled={record.isPending}
              {...errorProps("ptres-date-error", errors.actualTestDate)}
            />
            <FieldError id="ptres-date-error" message={errors.actualTestDate} />
          </div>
          <div className="grid gap-1">
            <Label htmlFor="ptres-conducted" className="flex items-center gap-2 font-normal">
              <Checkbox
                id="ptres-conducted"
                checked={form.conducted}
                onCheckedChange={(v) => set({ conducted: v === true })}
                disabled={record.isPending}
                aria-describedby={errors.conducted ? "ptres-conducted-error" : undefined}
              />
              The DMT examined class {attempt.vehicleClassCode}
            </Label>
            <FieldError id="ptres-conducted-error" message={errors.conducted} />
          </div>
        </div>
      ) : (
        <p className="text-muted-foreground text-sm">Examined on {formatCalendarDate(attempt.actualTestDate)}.</p>
      )}

      <div className="grid gap-3">
        {attempt.vehicle && (
          <Label htmlFor="ptres-keep" className="flex items-center gap-2 font-normal">
            <Checkbox id="ptres-keep" checked={form.keepVehicle} onCheckedChange={(v) => set({ keepVehicle: v === true })} disabled={record.isPending} />
            Used the chosen vehicle: {vehicleLabel(attempt.vehicle, VEHICLE_SOURCE_LABELS)}
          </Label>
        )}
        {!(form.keepVehicle && attempt.vehicle) && (
          <VehicleFields
            idPrefix="ptres"
            value={form.vehicle}
            onChange={(vehicle) => set({ vehicle })}
            error={errors.vehicle}
            disabled={record.isPending}
            vehicleClassCode={attempt.vehicleClassCode}
          />
        )}
        {(form.keepVehicle && attempt.vehicle ? errors.vehicle : null) && (
          <FieldError id="ptres-keep-error" message={errors.vehicle} />
        )}
        {reviewAhead && (
          <p role="status" className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
            <AlertTriangleIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
            {VEHICLE_RESTRICTION_LABELS.APPLICANT_OWNED_VEHICLE_REQUIRED}. A pass in another vehicle is saved under review and
            doesn&apos;t count until a manager resolves it.
          </p>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="ptres-examiner">DMT examiner (optional)</Label>
          <Input id="ptres-examiner" maxLength={LIMITS.examinerName} value={form.examinerName} onChange={(e) => set({ examinerName: e.target.value })} disabled={record.isPending} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="ptres-ref">Result reference (optional)</Label>
          <Input id="ptres-ref" maxLength={LIMITS.resultReference} value={form.resultReference} onChange={(e) => set({ resultReference: e.target.value })} disabled={record.isPending} />
        </div>
        <div className="grid gap-1.5 sm:col-span-2">
          <Label htmlFor="ptres-notes">Notes (optional)</Label>
          <Textarea id="ptres-notes" rows={2} maxLength={LIMITS.resultNotes} value={form.resultNotes} onChange={(e) => set({ resultNotes: e.target.value })} disabled={record.isPending} />
        </div>
      </div>

      {canAddFee && form.result === "FAILED" && (
        <div className="grid gap-2 rounded-md border p-3">
          <Label htmlFor="ptres-fee" className="flex items-center gap-2 font-normal">
            <Checkbox id="ptres-fee" checked={form.addFee} onCheckedChange={(v) => set({ addFee: v === true })} disabled={record.isPending} />
            Add a re-examination fee
          </Label>
          {form.addFee && (
            <>
              <div className="grid gap-1.5">
                <Label htmlFor="ptres-amount">Amount (LKR)</Label>
                <Input
                  id="ptres-amount"
                  inputMode="decimal"
                  className="w-40"
                  value={form.feeAmount}
                  onChange={(e) => set({ feeAmount: e.target.value })}
                  disabled={record.isPending}
                  {...errorProps("ptres-amount-error", errors.feeAmount)}
                />
                <FieldError id="ptres-amount-error" message={errors.feeAmount} />
              </div>
              <FeePreview applicationId={applicationId} amount={form.feeAmount} />
              <p className="text-muted-foreground text-xs">If the fee can&apos;t be saved, the result isn&apos;t saved either.</p>
            </>
          )}
        </div>
      )}

      <FormErrorAlert error={shownInField ? null : record.error} />
      <Footer pending={record.isPending} onCancel={onDone} onSubmit={submit} label="Save result" />
    </div>
  );
};

// ── Manager tools ──────────────────────────────────────────────────────────

const FeeBody = ({ applicationId, attempt, onDone }: BodyProps) => {
  const add = useAddPracticalTestFee(applicationId);
  const finance = useFinancialSummary(applicationId, true);
  const [amount, setAmount] = useState("");
  const [notes, setNotes] = useState("");
  const [issue, setIssue] = useState<string | null>(null);
  const submit = () => {
    const m = amountIssue(amount, { allowZero: false }) ?? (finance.data ? null : "Wait for the current price to load");
    setIssue(m);
    if (m || !finance.data) return;
    add.mutate(
      {
        attemptId: attempt.id,
        amount: amount.trim(),
        expectedFinancialSequence: finance.data.financialSequence,
        ...(notes.trim() ? { notes: notes.trim() } : {}),
      },
      {
        onSuccess: (r) => {
          announce(r, "Re-examination fee added");
          onDone();
        },
        onError: (e) => void handled(e, onDone),
      },
    );
  };
  return (
    <div className="grid gap-4">
      <div className="grid gap-1.5">
        <Label htmlFor="ptf-amount">Amount (LKR)</Label>
        <Input
          id="ptf-amount"
          inputMode="decimal"
          className="w-40"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          disabled={add.isPending}
          {...errorProps("ptf-amount-error", issue ?? undefined)}
        />
        <FieldError id="ptf-amount-error" message={issue ?? undefined} />
      </div>
      <FeePreview applicationId={applicationId} amount={amount} />
      <div className="grid gap-1.5">
        <Label htmlFor="ptf-notes">Notes (optional)</Label>
        <Input id="ptf-notes" maxLength={LIMITS.feeNotes} value={notes} onChange={(e) => setNotes(e.target.value)} disabled={add.isPending} />
      </div>
      <FormErrorAlert error={add.error} />
      <Footer pending={add.isPending} onCancel={onDone} onSubmit={submit} label="Add fee" />
    </div>
  );
};

const CorrectForm = ({
  applicationId,
  attempt,
  onDone,
}: BodyProps & { attempt: PracticalTestAttempt & { resultReference?: string | null; resultNotes?: string | null } }) => {
  const today = todayInColombo();
  const correct = useCorrectPracticalTest(applicationId);
  const [form, setForm] = useState<CorrectionForm>(() => correctionFormOf(attempt, today));
  const [errors, setErrors] = useState<ReturnType<typeof correctionIssues>>({});
  const set = (patch: Partial<CorrectionForm>) => setForm((f) => ({ ...f, ...patch }));
  const submit = () => {
    const issues = correctionIssues(form, attempt, today);
    setErrors(issues);
    if (Object.keys(issues).length) return;
    correct.mutate(
      { attemptId: attempt.id, ...correctionInput(form, attempt) },
      {
        onSuccess: (r) => {
          announce(r, "Correction saved");
          onDone();
        },
        onError: (e) => {
          if (handled(e, onDone)) return;
          const code = getApiErrorCode(e) ?? "";
          if (code.startsWith("PRACTICAL_TEST_DATE")) setErrors({ actualTestDate: getApiErrorMessage(e) ?? undefined });
          else if (code.startsWith("VEHICLE_")) setErrors({ vehicle: getApiErrorMessage(e) ?? undefined });
        },
      },
    );
  };
  const code = getApiErrorCode(correct.error) ?? "";
  return (
    <div className="grid gap-4">
      <div className="grid gap-1.5">
        <Label htmlFor="ptx-status">What actually happened</Label>
        <Select value={form.status} onValueChange={(v) => set({ status: v as CorrectionForm["status"] })} disabled={correct.isPending}>
          <SelectTrigger id="ptx-status" className="w-full sm:w-72">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="COMPLETED">Examined, with a result</SelectItem>
            <SelectItem value="ABSENT">Absent</SelectItem>
            <SelectItem value="NOT_CONDUCTED">Attended, not examined</SelectItem>
          </SelectContent>
        </Select>
      </div>
      {form.status === "COMPLETED" && (
        <>
          <fieldset className="grid gap-2" aria-describedby={errors.result ? "ptx-result-error" : undefined}>
            <legend className="mb-1 text-sm font-medium">Result</legend>
            <RadioGroup value={form.result} onValueChange={(v) => set({ result: v as PracticalTestResult })} className="flex gap-6" disabled={correct.isPending}>
              {RESULTS.map((r) => (
                <Label key={r} htmlFor={`ptx-${r}`} className="flex items-center gap-2 font-normal">
                  <RadioGroupItem id={`ptx-${r}`} value={r} />
                  {PRACTICAL_TEST_RESULT_LABELS[r]}
                </Label>
              ))}
            </RadioGroup>
            <FieldError id="ptx-result-error" message={errors.result} />
          </fieldset>
          <div className="grid gap-1.5">
            <Label htmlFor="ptx-date">Test date</Label>
            <Input
              id="ptx-date"
              type="date"
              className="w-44"
              min={attempt.scheduledDate}
              max={today}
              value={form.actualTestDate}
              onChange={(e) => set({ actualTestDate: e.target.value })}
              disabled={correct.isPending}
              {...errorProps("ptx-date-error", errors.actualTestDate)}
            />
            <FieldError id="ptx-date-error" message={errors.actualTestDate} />
          </div>
          <Label htmlFor="ptx-change-vehicle" className="flex items-center gap-2 font-normal">
            <Checkbox id="ptx-change-vehicle" checked={form.changeVehicle} onCheckedChange={(v) => set({ changeVehicle: v === true })} />
            Change the vehicle{attempt.vehicle ? ` (now ${vehicleLabel(attempt.vehicle, VEHICLE_SOURCE_LABELS)})` : ""}
          </Label>
          {form.changeVehicle && (
            <VehicleFields
              idPrefix="ptx"
              value={form.vehicle}
              onChange={(vehicle) => set({ vehicle })}
              error={errors.vehicle}
              disabled={correct.isPending}
              vehicleClassCode={attempt.vehicleClassCode}
            />
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="ptx-examiner">DMT examiner</Label>
              <Input id="ptx-examiner" maxLength={LIMITS.examinerName} value={form.examinerName} onChange={(e) => set({ examinerName: e.target.value })} disabled={correct.isPending} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="ptx-ref">Result reference</Label>
              <Input id="ptx-ref" maxLength={LIMITS.resultReference} value={form.resultReference} onChange={(e) => set({ resultReference: e.target.value })} disabled={correct.isPending} />
            </div>
          </div>
          {correctionMakesPass(form, attempt) && (
            <p className="text-muted-foreground text-xs">A pass is reviewed exactly like a recorded one and may come back under review.</p>
          )}
        </>
      )}
      {form.status === "NOT_CONDUCTED" && (
        <div className="grid gap-1.5">
          <Label htmlFor="ptx-nc">Why the DMT didn&apos;t examine</Label>
          <Input
            id="ptx-nc"
            maxLength={LIMITS.reason}
            value={form.notConductedReason}
            onChange={(e) => set({ notConductedReason: e.target.value })}
            disabled={correct.isPending}
            {...errorProps("ptx-nc-error", errors.notConductedReason)}
          />
          <FieldError id="ptx-nc-error" message={errors.notConductedReason} />
        </div>
      )}
      {form.status === "ABSENT" && (
        <div className="grid gap-1.5">
          <Label htmlFor="ptx-absent">Absence notes (optional)</Label>
          <Input id="ptx-absent" maxLength={LIMITS.notes} value={form.absenceNotes} onChange={(e) => set({ absenceNotes: e.target.value })} disabled={correct.isPending} />
        </div>
      )}
      <div className="grid gap-1.5">
        <Label htmlFor="ptx-reason">Reason for the correction</Label>
        <Textarea
          id="ptx-reason"
          rows={2}
          maxLength={LIMITS.reason}
          value={form.reason}
          onChange={(e) => set({ reason: e.target.value })}
          disabled={correct.isPending}
          {...errorProps("ptx-reason-error", errors.reason)}
        />
        <FieldError id="ptx-reason-error" message={errors.reason} />
      </div>
      <p className="text-muted-foreground text-xs">
        The original recorder is kept. Correcting a pass away returns the class to active; training bookings cancelled by
        the pass aren&apos;t restored.
      </p>
      <FormErrorAlert error={code.startsWith("PRACTICAL_TEST_DATE") || code.startsWith("VEHICLE_") ? null : correct.error} />
      <Footer pending={correct.isPending} onCancel={onDone} onSubmit={submit} label="Save correction" />
    </div>
  );
};

/** Loads the attempt fresh (version, reference and notes) before correcting. */
const CorrectBody = ({ applicationId, attempt, onDone }: BodyProps) => {
  const detail = usePracticalTestAttempt(attempt.id);
  if (detail.isPending) return <Skeleton className="h-48 w-full" />;
  if (detail.isError) {
    return (
      <div className="flex items-center gap-3 text-sm">
        Couldn&apos;t load the test.
        <Button size="sm" variant="outline" onClick={() => detail.refetch()}>
          Retry
        </Button>
      </div>
    );
  }
  return <CorrectForm applicationId={applicationId} attempt={detail.data} onDone={onDone} />;
};

const RaiseReviewBody = ({ applicationId, attempt, onDone }: BodyProps) => {
  const raise = useRaisePracticalTestReview(applicationId);
  const [reason, setReason] = useState<ReviewReason>("OTHER");
  const [notes, setNotes] = useState("");
  const [issue, setIssue] = useState<string>();
  const submit = () => {
    if (!notes.trim()) return setIssue("Explain what needs reviewing");
    setIssue(undefined);
    raise.mutate(
      { attemptId: attempt.id, reason, notes: notes.trim() },
      {
        onSuccess: (r) => {
          announce(r, "Review raised: the pass no longer counts");
          onDone();
        },
        onError: (e) => void handled(e, onDone),
      },
    );
  };
  return (
    <div className="grid gap-4">
      <p className="text-sm">The pass stops counting and the class returns to active until the review is resolved.</p>
      <div className="grid gap-1.5">
        <Label htmlFor="ptrv-reason">Reason</Label>
        <Select value={reason} onValueChange={(v) => setReason(v as ReviewReason)} disabled={raise.isPending}>
          <SelectTrigger id="ptrv-reason" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {REVIEW_REASONS.map((r) => (
              <SelectItem key={r} value={r}>
                {REVIEW_REASON_LABELS[r]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="ptrv-notes">Notes</Label>
        <Textarea
          id="ptrv-notes"
          rows={2}
          maxLength={LIMITS.reason}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          disabled={raise.isPending}
          {...errorProps("ptrv-notes-error", issue)}
        />
        <FieldError id="ptrv-notes-error" message={issue} />
      </div>
      <FormErrorAlert error={raise.error} />
      <Footer pending={raise.isPending} onCancel={onDone} onSubmit={submit} label="Raise review" variant="destructive" />
    </div>
  );
};

const ResolveReviewBody = ({ applicationId, attempt, onDone }: BodyProps) => {
  const resolve = useResolvePracticalTestReview(applicationId);
  return (
    <ReasonBody
      label="How was it resolved?"
      placeholder="e.g. Confirmed with the DMT that the applicant's own vehicle was used"
      confirm="Resolve review"
      pending={resolve.isPending}
      error={resolve.error}
      onDone={onDone}
      intro={
        attempt.review && (
          <p className="text-sm">
            {REVIEW_REASON_LABELS[attempt.review.reason]}
            {attempt.review.notes ? `: ${attempt.review.notes}` : ""}. Once resolved, a pass counts and completes the class.
          </p>
        )
      }
      onSubmit={(notes) =>
        resolve.mutate(
          { attemptId: attempt.id, notes },
          {
            onSuccess: (r) => {
              announce(r, "Review resolved");
              onDone();
            },
            onError: (e) => void handled(e, onDone),
          },
        )
      }
    />
  );
};

const TITLES: Record<AttemptActionKind, string> = {
  cancel: "Cancel appointment",
  details: "Edit details",
  vehicle: "Trial vehicle",
  absent: "Mark absent",
  conducted: "Examined, result later",
  "not-conducted": "Not examined",
  result: "Record result",
  fee: "Add re-examination fee",
  correct: "Correct",
  "raise-review": "Raise a review",
  "resolve-review": "Resolve review",
};

/** The dialog for one attempt action. */
export const AttemptActionDialog = ({
  applicationId,
  action,
  restrictions,
  onClose,
}: {
  applicationId: string;
  action: AttemptAction | null;
  /** The class's medical vehicle restrictions, when known (candidate card). */
  restrictions?: VehicleRestriction[];
  onClose: () => void;
}) => {
  const a = action?.attempt;
  const { hasPermission, canWrite } = usePermissions();
  // A fee with a failed result: finance roles only (the backend re-checks).
  const canAddFee =
    canWrite(TenantPermission.APPLICATION_PRICE_REVISE) && hasPermission(TenantPermission.APPLICATION_FINANCE_VIEW);
  return (
    <Dialog open={Boolean(action)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{action ? TITLES[action.kind] : ""}</DialogTitle>
          <DialogDescription>
            {a ? `Class ${a.vehicleClassCode} · appointment ${a.appointmentNumber} · ${formatCalendarDate(a.scheduledDate)}` : ""}
          </DialogDescription>
        </DialogHeader>
        {action && a && (
          <div key={`${action.kind}-${a.id}`}>
            {action.kind === "cancel" && <CancelBody applicationId={applicationId} attempt={a} onDone={onClose} />}
            {action.kind === "details" && <DetailsBody applicationId={applicationId} attempt={a} onDone={onClose} />}
            {action.kind === "vehicle" && <VehicleBody applicationId={applicationId} attempt={a} onDone={onClose} />}
            {action.kind === "absent" && <AbsentBody applicationId={applicationId} attempt={a} onDone={onClose} />}
            {action.kind === "conducted" && <ConductedBody applicationId={applicationId} attempt={a} onDone={onClose} />}
            {action.kind === "not-conducted" && <NotConductedBody applicationId={applicationId} attempt={a} onDone={onClose} />}
            {action.kind === "result" && (
              <ResultBody
                applicationId={applicationId}
                attempt={a}
                restrictions={restrictions}
                canAddFee={canAddFee}
                onDone={onClose}
              />
            )}
            {action.kind === "fee" && <FeeBody applicationId={applicationId} attempt={a} onDone={onClose} />}
            {action.kind === "correct" && <CorrectBody applicationId={applicationId} attempt={a} onDone={onClose} />}
            {action.kind === "raise-review" && <RaiseReviewBody applicationId={applicationId} attempt={a} onDone={onClose} />}
            {action.kind === "resolve-review" && <ResolveReviewBody applicationId={applicationId} attempt={a} onDone={onClose} />}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};
