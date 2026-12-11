"use client";

import { useEffect, useState } from "react";
import { Loader2Icon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { FieldError, errorProps } from "@/components/common/field-error";
import { FormErrorAlert } from "@/components/common/form-feedback";
import { FeePreview } from "@/components/licence-applications/fee-preview";
import { useFinancialSummary } from "@/hooks/licence-applications/useLicenceApplications";
import {
  PERMIT_STALE_CODES,
  useAddPermitEntitlements,
  useRecordLearnerPermit,
  useRecordSubsequentPermit,
  type PickedCopy,
} from "@/hooks/learner-permits/usePermitMutations";
import { ApiError } from "@/lib/api/client";
import { getApiErrorCode, getApiErrorMessage, isGloballyHandledError } from "@/lib/api/error-messages";
import { formatCalendarDate, todayInColombo } from "@/lib/dates";
import { amountIssue } from "@/lib/licence-applications";
import {
  emptyPermitFields,
  entitlementIssues,
  entitlementPayload,
  entitlementRowOf,
  issuanceTypeFor,
  permitDateIssues,
  permitFieldsPayload,
  reconciliationText,
  recordableClasses,
  subsequentClasses,
  type EntitlementErrors,
  type EntitlementRow,
  type PermitFields,
} from "@/lib/learner-permits";
import { formatLKR } from "@/lib/utils";
import { ISSUANCE_TYPE_LABELS, SUBSEQUENT_TYPES } from "@/shared/constants/learner-permits";
import type {
  LearnerPeriodContinuity,
  LearnerPermit,
  PermitCommandResult,
  PermitOverview,
  SubsequentIssuanceType,
} from "@/types/learner-permit";
import { CopyPicker } from "./copy-picker";

export type RecordTarget =
  | { mode: "record" }
  | { mode: "addClass"; permit: LearnerPermit }
  | { mode: "subsequent"; permit: LearnerPermit };

/** Fee failures with a price change: nothing was saved (all or nothing). */
const FEE_CODES = new Set([
  "APPLICATION_PRICE_REVISION_CONFLICT",
  "APPLICATION_PACKAGE_PRICE_REQUIRED",
  "APPLICATION_PRICE_REQUIRED",
  "INVALID_FEE_AMOUNT",
  "TENANT_PERMISSION_DENIED",
]);
const CLOSING_CODES = new Set(
  [...PERMIT_STALE_CODES, "LEARNER_PERMIT_ALREADY_RECORDED"].filter((c) => c !== "APPLICATION_PRICE_REVISION_CONFLICT"),
);

type FieldErrors = Partial<Record<keyof PermitFields | "issuanceType" | "classes" | "reconcile" | "fee", string>>;

// ── Permit fields ──────────────────────────────────────────────────────────

const PermitFieldInputs = ({
  f,
  set,
  errors,
  disabled,
  today,
}: {
  f: PermitFields;
  set: (k: keyof PermitFields, v: string) => void;
  errors: FieldErrors;
  disabled: boolean;
  today: string;
}) => (
  <section className="grid gap-4" aria-labelledby="lp-permit">
    <h3 id="lp-permit" className="text-sm font-semibold">
      Permit
    </h3>
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="grid gap-2">
        <Label htmlFor="lp-issued">Issue date</Label>
        <Input
          id="lp-issued"
          type="date"
          max={today}
          value={f.issuedDate}
          onChange={(e) => set("issuedDate", e.target.value)}
          disabled={disabled}
          {...errorProps("lp-issued-error", errors.issuedDate)}
        />
        <FieldError id="lp-issued-error" message={errors.issuedDate} />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="lp-expiry">Expiry date (valid through this day)</Label>
        <Input
          id="lp-expiry"
          type="date"
          value={f.expiryDate}
          onChange={(e) => set("expiryDate", e.target.value)}
          disabled={disabled}
          {...errorProps("lp-expiry-error", errors.expiryDate)}
        />
        <FieldError id="lp-expiry-error" message={errors.expiryDate} />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="lp-number">Permit number (optional)</Label>
        <Input id="lp-number" maxLength={50} value={f.permitNumber} onChange={(e) => set("permitNumber", e.target.value)} disabled={disabled} />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="lp-office">Issuing office (optional)</Label>
        <Input id="lp-office" maxLength={200} value={f.issuingOffice} onChange={(e) => set("issuingOffice", e.target.value)} disabled={disabled} />
      </div>
    </div>
    <div className="grid gap-2">
      <Label htmlFor="lp-notes">Notes (optional)</Label>
      <Textarea id="lp-notes" rows={2} maxLength={1000} value={f.notes} onChange={(e) => set("notes", e.target.value)} disabled={disabled} />
    </div>
  </section>
);

// ── One class ──────────────────────────────────────────────────────────────

const CONTINUITY_CHOICES: Record<"record" | "subsequent", [LearnerPeriodContinuity, string][]> = {
  record: [
    ["NEW_PERIOD", "New learner period (from the class issue date)"],
    ["CONTINUED", "The DMT recognises an earlier start"],
  ],
  subsequent: [
    ["CONTINUED", "Yes, it continues"],
    ["NEW_PERIOD", "No, a new period starts"],
    ["UNCONFIRMED", "Not sure yet"],
  ],
};

const ClassRow = ({
  row,
  onChange,
  errors,
  permitIssuedDate,
  question,
  disabled,
}: {
  row: EntitlementRow;
  onChange: (patch: Partial<EntitlementRow>) => void;
  errors: EntitlementErrors;
  permitIssuedDate: string;
  question: "record" | "subsequent";
  disabled: boolean;
}) => {
  const id = `lp-c-${row.applicationVehicleClassId}`;
  return (
    <li className="grid gap-3 rounded-md border p-3">
      <div className="flex items-center gap-2">
        <Checkbox
          id={id}
          checked={row.selected}
          onCheckedChange={(v) => onChange({ selected: v === true })}
          disabled={disabled}
        />
        <Label htmlFor={id} className="font-medium">
          Class {row.vehicleClassCode}
        </Label>
      </div>
      {row.selected && (
        <div className="grid gap-3 pl-6">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor={`${id}-issued`} className="text-xs">
                Class issue date
              </Label>
              <Input
                id={`${id}-issued`}
                type="date"
                value={row.issuedDate || permitIssuedDate}
                onChange={(e) => onChange({ issuedDate: e.target.value })}
                disabled={disabled}
                {...errorProps(`${id}-issued-error`, errors.issuedDate)}
              />
              <FieldError id={`${id}-issued-error`} message={errors.issuedDate} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor={`${id}-expiry`} className="text-xs">
                Class expiry (only if different)
              </Label>
              <Input
                id={`${id}-expiry`}
                type="date"
                value={row.expiryDate}
                onChange={(e) => onChange({ expiryDate: e.target.value })}
                disabled={disabled}
                {...errorProps(`${id}-expiry-error`, errors.expiryDate)}
              />
              <FieldError id={`${id}-expiry-error`} message={errors.expiryDate} />
            </div>
          </div>
          <div className="grid gap-1.5">
            <span className="text-xs font-medium" id={`${id}-q`}>
              {question === "subsequent" ? "Does the DMT recognise the earlier learner period?" : "Learner period"}
            </span>
            <RadioGroup
              aria-labelledby={`${id}-q`}
              value={row.continuity}
              onValueChange={(v) => onChange({ continuity: v as LearnerPeriodContinuity })}
              disabled={disabled}
              className="grid gap-1.5"
              aria-describedby={errors.continuity ? `${id}-q-error` : undefined}
            >
              {CONTINUITY_CHOICES[question].map(([value, label]) => (
                <div key={value} className="flex items-center gap-2">
                  <RadioGroupItem id={`${id}-${value}`} value={value} />
                  <Label htmlFor={`${id}-${value}`} className="text-sm font-normal">
                    {label}
                  </Label>
                </div>
              ))}
            </RadioGroup>
            <FieldError id={`${id}-q-error`} message={errors.continuity} />
          </div>
          {row.continuity === "CONTINUED" && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor={`${id}-since`} className="text-xs">
                  Learner since (as the DMT recognises)
                </Label>
                <Input
                  id={`${id}-since`}
                  type="date"
                  value={row.since}
                  onChange={(e) => onChange({ since: e.target.value })}
                  disabled={disabled}
                  {...errorProps(`${id}-since-error`, errors.since)}
                />
                <FieldError id={`${id}-since-error`} message={errors.since} />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor={`${id}-ref`} className="text-xs">
                  How the DMT confirmed it
                </Label>
                <Input
                  id={`${id}-ref`}
                  maxLength={200}
                  placeholder="e.g. Letter ref, officer name"
                  value={row.reference}
                  onChange={(e) => onChange({ reference: e.target.value })}
                  disabled={disabled}
                  {...errorProps(`${id}-ref-error`, errors.reference)}
                />
                <FieldError id={`${id}-ref-error`} message={errors.reference} />
              </div>
            </div>
          )}
          <div className="grid gap-1.5">
            <Label htmlFor={`${id}-restr`} className="text-xs">
              Restrictions printed on the permit (optional)
            </Label>
            <Input
              id={`${id}-restr`}
              maxLength={500}
              value={row.restrictions}
              onChange={(e) => onChange({ restrictions: e.target.value })}
              disabled={disabled}
            />
          </div>
        </div>
      )}
    </li>
  );
};

// ── The form ───────────────────────────────────────────────────────────────

const PermitForm = ({
  applicationId,
  overview,
  target,
  canAddFee,
  onDone,
  onBusyChange,
}: {
  applicationId: string;
  overview: PermitOverview;
  target: RecordTarget;
  canAddFee: boolean;
  onDone: () => void;
  onBusyChange: (busy: boolean) => void;
}) => {
  const { mode } = target;
  const permit = mode === "record" ? null : target.permit;
  const record = useRecordLearnerPermit(applicationId);
  const subsequent = useRecordSubsequentPermit(applicationId, permit?.id ?? "");
  const addClass = useAddPermitEntitlements(applicationId);
  const active = mode === "record" ? record : mode === "subsequent" ? subsequent : addClass;
  const step = mode === "record" ? record.step : mode === "subsequent" ? subsequent.step : null;
  const pending = active.isPending;
  const today = todayInColombo();

  // One per form open: a retry (e.g. with a reconciliation reason) is the same request.
  const [requestId] = useState(() => crypto.randomUUID());
  const [fields, setFields] = useState<PermitFields>(emptyPermitFields);
  const [issuanceType, setIssuanceType] = useState<SubsequentIssuanceType | "">("");
  const [scope, setScope] = useState<"WHOLE_PERMIT" | "SELECTED_CLASSES">("WHOLE_PERMIT");
  const [rows, setRows] = useState<EntitlementRow[]>(() =>
    mode === "subsequent" && permit
      ? subsequentClasses(overview.classes, permit.id).map((c) => entitlementRowOf(c, c.permitId === permit.id, ""))
      : recordableClasses(overview.classes).map((c) => entitlementRowOf(c, true)),
  );
  const [copy, setCopy] = useState<PickedCopy | null>(null);
  const [copyError, setCopyError] = useState<string | null>(null);
  const [uploadedFileId, setUploadedFileId] = useState<string | null>(null);
  const [reconcile, setReconcile] = useState<{ details: unknown } | null>(null);
  const [reconcileReason, setReconcileReason] = useState("");
  const [addFee, setAddFee] = useState(false);
  const [feeAmount, setFeeAmount] = useState("");
  const [feeNotes, setFeeNotes] = useState("");
  const [feeFailed, setFeeFailed] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [rowErrors, setRowErrors] = useState<Record<string, EntitlementErrors>>({});
  const finance = useFinancialSummary(applicationId, mode === "subsequent" && canAddFee && addFee);
  useEffect(() => onBusyChange(pending), [pending, onBusyChange]);

  const setField = (k: keyof PermitFields, v: string) => {
    setFields((f) => ({ ...f, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  };
  const setRow = (classId: string, patch: Partial<EntitlementRow>) => {
    setRows((rs) => rs.map((r) => (r.applicationVehicleClassId === classId ? { ...r, ...patch } : r)));
    setRowErrors((e) => ({ ...e, [classId]: {} }));
    setErrors((e) => ({ ...e, classes: undefined }));
  };

  const dates = mode === "addClass" && permit ? { issuedDate: permit.issuedDate, expiryDate: permit.expiryDate } : fields;
  const selected = rows.filter((r) => r.selected);
  const losing =
    mode === "subsequent" && scope === "WHOLE_PERMIT" && permit
      ? rows.filter((r) => !r.selected && overview.classes.some((c) => c.applicationVehicleClassId === r.applicationVehicleClassId && c.permitId === permit.id))
      : [];

  const succeeded = (result: PermitCommandResult, withFee: boolean) => {
    const codes = selected.map((r) => r.vehicleClassCode).join(", ");
    if (mode === "record") toast.success(`Learner permit recorded (${codes})`);
    else if (mode === "addClass") toast.success(`Added to the permit: ${codes}`);
    else toast.success(`${ISSUANCE_TYPE_LABELS[issuanceType as SubsequentIssuanceType]} recorded (${codes})`);
    if (withFee) toast.info(`Permit fee ${formatLKR(feeAmount.trim())} added. Collect it with Payments.`);
    if (result.uncoveredClassCodes.length > 0) {
      toast.warning(`No permit now covers ${result.uncoveredClassCodes.join(", ")}. Record or replace a permit for them.`, {
        duration: 10000,
      });
    }
    onDone();
  };

  const failed = (e: unknown, withFee: boolean) => {
    const code = getApiErrorCode(e) ?? "";
    if (withFee && FEE_CODES.has(code)) {
      setFeeFailed(true);
      if (code === "APPLICATION_PRICE_REVISION_CONFLICT") void finance.refetch();
      return;
    }
    if (isGloballyHandledError(e)) return onDone();
    if (code === "LEARNER_PERMIT_RECONCILIATION_REQUIRED") {
      setReconcile({ details: e instanceof ApiError ? e.details : null });
      return;
    }
    if (code === "LEARNER_PERMIT_ISSUE_DATE_IN_FUTURE") {
      setErrors({ issuedDate: getApiErrorMessage(e) ?? undefined });
      return;
    }
    if (CLOSING_CODES.has(code)) {
      toast.error(getApiErrorMessage(e));
      onDone();
    }
  };

  const submit = (withoutFee = false) => {
    const next: FieldErrors = mode === "addClass" ? {} : permitDateIssues(fields, today, mode === "subsequent" ? permit?.issuedDate : null);
    if (mode === "subsequent" && !issuanceType) next.issuanceType = "Choose what the DMT issued";
    if (selected.length === 0) next.classes = "Choose at least one class";
    const nextRows: Record<string, EntitlementErrors> = {};
    for (const r of selected) {
      const issues = entitlementIssues(r, dates);
      if (Object.keys(issues).length) nextRows[r.applicationVehicleClassId] = issues;
    }
    if (reconcile && !reconcileReason.trim()) next.reconcile = "Give a reason";
    const withFee = mode === "subsequent" && canAddFee && addFee && !withoutFee;
    if (withFee) {
      const issue = amountIssue(feeAmount, { allowZero: false });
      if (issue) next.fee = issue;
      else if (!finance.data) next.fee = "Wait for the current price to load";
      else if (!finance.data.agreedPrice) next.fee = "No price is agreed yet";
    }
    setErrors(next);
    setRowErrors(nextRows);
    if (Object.keys(next).length || Object.keys(nextRows).length) return;
    setFeeFailed(false);

    const entitlements = selected.map((r) =>
      entitlementPayload(r, dates.issuedDate, { sendContinuity: mode === "subsequent" }),
    );
    const onUploaded = (fileId: string) => setUploadedFileId(fileId);
    const fileId = uploadedFileId ? { fileId: uploadedFileId } : {};
    const options = { onSuccess: (r: PermitCommandResult) => succeeded(r, withFee), onError: (e: unknown) => failed(e, withFee) };

    if (mode === "addClass" && permit) {
      addClass.mutate({ permitId: permit.id, entitlements }, options);
    } else if (mode === "record") {
      record.mutate(
        {
          input: {
            requestId,
            issuanceType: issuanceTypeFor(overview.permits),
            ...permitFieldsPayload(fields),
            entitlements,
            ...fileId,
            ...(reconcile ? { prerequisiteReconciliation: { reason: reconcileReason.trim() } } : {}),
          },
          copy: copy ?? undefined,
          onUploaded,
        },
        options,
      );
    } else {
      subsequent.mutate(
        {
          input: {
            requestId,
            issuanceType: issuanceType as SubsequentIssuanceType,
            scope,
            ...permitFieldsPayload(fields),
            entitlements,
            ...fileId,
            ...(withFee && finance.data
              ? {
                  priceChange: {
                    amount: feeAmount.trim(),
                    expectedFinancialSequence: finance.data.financialSequence,
                    ...(feeNotes.trim() ? { notes: feeNotes.trim() } : {}),
                  },
                }
              : {}),
          },
          copy: copy ?? undefined,
          onUploaded,
        },
        options,
      );
    }
  };

  const errorCode = getApiErrorCode(active.error) ?? "";
  const showAlert =
    active.error &&
    !feeFailed &&
    !isGloballyHandledError(active.error) &&
    !["LEARNER_PERMIT_RECONCILIATION_REQUIRED", "LEARNER_PERMIT_ISSUE_DATE_IN_FUTURE"].includes(errorCode);

  return (
    <form
      noValidate
      className="flex min-h-0 flex-1 flex-col"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <div className="grid gap-6 overflow-y-auto px-4 pb-4">
        {mode === "subsequent" && permit && (
          <section className="grid gap-3">
            <p className="text-muted-foreground text-sm">
              Follows the {ISSUANCE_TYPE_LABELS[permit.issuanceType].toLowerCase()} issued{" "}
              {formatCalendarDate(permit.issuedDate)}. Its history is kept.
            </p>
            <div className="grid gap-1.5">
              <span className="text-sm font-medium" id="lp-type">
                What did the DMT issue?
              </span>
              <RadioGroup
                aria-labelledby="lp-type"
                value={issuanceType}
                onValueChange={(v) => {
                  setIssuanceType(v as SubsequentIssuanceType);
                  setErrors((e) => ({ ...e, issuanceType: undefined }));
                }}
                className="flex flex-wrap gap-4"
                disabled={pending}
                aria-describedby={errors.issuanceType ? "lp-type-error" : undefined}
              >
                {SUBSEQUENT_TYPES.map((t) => (
                  <div key={t} className="flex items-center gap-2">
                    <RadioGroupItem id={`lp-type-${t}`} value={t} />
                    <Label htmlFor={`lp-type-${t}`} className="font-normal">
                      {ISSUANCE_TYPE_LABELS[t]}
                    </Label>
                  </div>
                ))}
              </RadioGroup>
              <FieldError id="lp-type-error" message={errors.issuanceType} />
            </div>
            <div className="grid gap-1.5">
              <span className="text-sm font-medium" id="lp-scope">
                Which classes move to the new permit?
              </span>
              <RadioGroup
                aria-labelledby="lp-scope"
                value={scope}
                onValueChange={(v) => setScope(v as typeof scope)}
                className="grid gap-1.5"
                disabled={pending}
              >
                <div className="flex items-center gap-2">
                  <RadioGroupItem id="lp-scope-whole" value="WHOLE_PERMIT" />
                  <Label htmlFor="lp-scope-whole" className="font-normal">
                    The whole permit (the earlier one is replaced)
                  </Label>
                </div>
                <div className="flex items-center gap-2">
                  <RadioGroupItem id="lp-scope-some" value="SELECTED_CLASSES" />
                  <Label htmlFor="lp-scope-some" className="font-normal">
                    Only the ticked classes (the earlier one stays in force for the others)
                  </Label>
                </div>
              </RadioGroup>
            </div>
          </section>
        )}

        {mode === "addClass" && permit ? (
          <p className="text-muted-foreground text-sm">
            For classes the DMT endorsed on this document (issued {formatCalendarDate(permit.issuedDate)}, valid through{" "}
            {formatCalendarDate(permit.expiryDate)}). A separate document is recorded with &ldquo;Record another permit
            document&rdquo;.
          </p>
        ) : (
          <PermitFieldInputs f={fields} set={setField} errors={errors} disabled={pending} today={today} />
        )}

        <section className="grid gap-3" aria-labelledby="lp-classes">
          <h3 id="lp-classes" className="text-sm font-semibold">
            Classes
          </h3>
          {rows.length === 0 ? (
            <p className="text-muted-foreground text-sm">No class can be added: every active class is already covered.</p>
          ) : (
            <ul className="grid gap-2">
              {rows.map((r) => (
                <ClassRow
                  key={r.applicationVehicleClassId}
                  row={r}
                  onChange={(patch) => setRow(r.applicationVehicleClassId, patch)}
                  errors={rowErrors[r.applicationVehicleClassId] ?? {}}
                  permitIssuedDate={dates.issuedDate}
                  question={mode === "subsequent" ? "subsequent" : "record"}
                  disabled={pending}
                />
              ))}
            </ul>
          )}
          {errors.classes && (
            <p role="alert" className="text-destructive text-sm">
              {errors.classes}
            </p>
          )}
          {losing.length > 0 && (
            <p className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
              Not carried over: {losing.map((r) => r.vehicleClassCode).join(", ")}. They lose their permit coverage when the
              earlier permit is replaced.
            </p>
          )}
        </section>

        {mode !== "addClass" && (
          <section className="grid gap-2" aria-label="Permit copy">
            <CopyPicker
              copy={copy}
              error={copyError}
              disabled={pending}
              onChange={(c) => {
                setCopy(c);
                setUploadedFileId(null);
              }}
              onError={setCopyError}
            />
          </section>
        )}

        {mode === "subsequent" && canAddFee && (
          <section className="grid gap-2">
            <div className="flex items-center gap-2">
              <Checkbox id="lp-fee" checked={addFee} onCheckedChange={(v) => setAddFee(v === true)} disabled={pending} />
              <Label htmlFor="lp-fee" className="font-normal">
                Add a permit fee to the agreed price
              </Label>
            </div>
            {addFee && (
              <div className="grid gap-2 pl-6">
                <Input
                  aria-label="Fee amount (LKR)"
                  inputMode="decimal"
                  placeholder="Extra amount (LKR), e.g. 1500"
                  value={feeAmount}
                  onChange={(e) => {
                    setFeeAmount(e.target.value);
                    setErrors((x) => ({ ...x, fee: undefined }));
                  }}
                  disabled={pending}
                  {...errorProps("lp-fee-error", errors.fee)}
                />
                <FieldError id="lp-fee-error" message={errors.fee} />
                <FeePreview applicationId={applicationId} amount={feeAmount} />
                <Input
                  aria-label="Fee notes (optional)"
                  placeholder="Fee notes (optional)"
                  maxLength={1000}
                  value={feeNotes}
                  onChange={(e) => setFeeNotes(e.target.value)}
                  disabled={pending}
                />
              </div>
            )}
          </section>
        )}

        {reconcile && (
          <section className="grid gap-2 rounded-md border border-amber-300 bg-amber-50 p-3 dark:border-amber-500/40 dark:bg-amber-500/10">
            <p className="text-sm font-medium text-amber-900 dark:text-amber-200">
              {reconciliationText(reconcile.details, formatCalendarDate)}
            </p>
            <Label htmlFor="lp-reconcile" className="text-sm">
              Why is it being recorded anyway?
            </Label>
            <Textarea
              id="lp-reconcile"
              rows={2}
              maxLength={500}
              placeholder="e.g. The pass was recorded at another school; DMT letter seen"
              value={reconcileReason}
              onChange={(e) => {
                setReconcileReason(e.target.value);
                setErrors((x) => ({ ...x, reconcile: undefined }));
              }}
              disabled={pending}
              {...errorProps("lp-reconcile-error", errors.reconcile)}
            />
            <FieldError id="lp-reconcile-error" message={errors.reconcile} />
            <p className="text-muted-foreground text-xs">The reason is kept with the permit and audited.</p>
          </section>
        )}

        {feeFailed && (
          <div role="alert" className="border-destructive/40 grid gap-2 rounded-md border p-3 text-sm">
            <p className="text-destructive">
              Nothing was saved: the fee couldn&apos;t be added ({getApiErrorMessage(active.error)}).
            </p>
            <div>
              <Button type="button" size="sm" variant="outline" onClick={() => submit(true)} disabled={pending}>
                Save the permit without the fee
              </Button>
            </div>
          </div>
        )}
        <FormErrorAlert error={showAlert ? active.error : null} />
      </div>

      <SheetFooter className="border-t sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" onClick={onDone} disabled={pending}>
          Cancel
        </Button>
        <Button type="submit" disabled={pending || rows.length === 0}>
          {pending && <Loader2Icon className="animate-spin" />}
          {step === "uploading" ? "Uploading copy…" : reconcile ? "Record with reason" : mode === "addClass" ? "Add classes" : "Record permit"}
        </Button>
      </SheetFooter>
    </form>
  );
};

const TITLES = {
  record: { INITIAL: "Record learner permit", ADDITIONAL_CLASS: "Record another permit document" },
  addClass: "Add classes to this permit",
  subsequent: "Replace, extend or reissue",
} as const;

export const RecordPermitSheet = ({
  applicationId,
  overview,
  target,
  canAddFee,
  onOpenChange,
}: {
  applicationId: string;
  overview: PermitOverview;
  target: RecordTarget | null;
  /** APPLICATION_PRICE_REVISE + finance view, and the overview allows it. */
  canAddFee: boolean;
  onOpenChange: (open: boolean) => void;
}) => {
  // Don't close mid-save (an upload would still finish unseen).
  const [busy, setBusy] = useState(false);
  const title = !target
    ? ""
    : target.mode === "record"
      ? TITLES.record[issuanceTypeFor(overview.permits)]
      : TITLES[target.mode];
  return (
    <Sheet open={Boolean(target)} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <SheetContent className="flex w-full flex-col gap-0 sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>{title}</SheetTitle>
          <SheetDescription>
            Record what the DMT issued. The software works out validity and timing; it never decides eligibility.
          </SheetDescription>
        </SheetHeader>
        {target && (
          <PermitForm
            key={target.mode === "record" ? "record" : `${target.mode}-${target.permit.id}`}
            applicationId={applicationId}
            overview={overview}
            target={target}
            canAddFee={canAddFee}
            onDone={() => {
              setBusy(false);
              onOpenChange(false);
            }}
            // Stable (a state setter): safe in the form's effect.
            onBusyChange={setBusy}
          />
        )}
      </SheetContent>
    </Sheet>
  );
};
