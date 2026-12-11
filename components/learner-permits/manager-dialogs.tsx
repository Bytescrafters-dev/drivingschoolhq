"use client";

import { useState } from "react";
import { Loader2Icon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { FieldError, errorProps } from "@/components/common/field-error";
import { FormErrorAlert } from "@/components/common/form-feedback";
import {
  useCorrectLearnerPermit,
  useRecordPermitStatusChange,
  useVoidLearnerPermit,
} from "@/hooks/learner-permits/usePermitMutations";
import { isGloballyHandledError } from "@/lib/api/error-messages";
import { formatCalendarDate, isValidCalendarDate, todayInColombo } from "@/lib/dates";
import {
  correctionFormOf,
  correctionIssues,
  correctionPatch,
  type CorrectionForm,
  type EntitlementCorrectionRow,
  type EntitlementErrors,
} from "@/lib/learner-permits";
import { CONTINUITY_LABELS, ISSUANCE_TYPE_LABELS } from "@/shared/constants/learner-permits";
import type { LearnerPeriodContinuity, LearnerPermit, PermitCommandResult } from "@/types/learner-permit";
import { ReasonForm, SimpleDialog, closeOn } from "./entitlement-dialogs";

const permitLabel = (p: LearnerPermit) =>
  `${ISSUANCE_TYPE_LABELS[p.issuanceType]} issued ${formatCalendarDate(p.issuedDate)}${p.permitNumber ? ` (${p.permitNumber})` : ""}`;

const feeReview = (result: PermitCommandResult) => {
  if (result.financialReviewRequired) {
    toast.warning("This permit has a fee and nothing was reversed. Review the price in Payments (correction or refund).", {
      duration: 10000,
    });
  }
};

// ── Correct ────────────────────────────────────────────────────────────────

type PermitErrors = Partial<Record<"issuedDate" | "expiryDate" | "reason", string>>;

const EntitlementCorrectionFields = ({
  row,
  original,
  onChange,
  errors,
  disabled,
}: {
  row: EntitlementCorrectionRow;
  original: LearnerPeriodContinuity;
  onChange: (patch: Partial<EntitlementCorrectionRow>) => void;
  errors: EntitlementErrors;
  disabled: boolean;
}) => {
  const id = `lp-x-${row.entitlementId}`;
  // UNCONFIRMED is only offered back when it's what was recorded.
  const choices: LearnerPeriodContinuity[] =
    original === "UNCONFIRMED" ? ["NEW_PERIOD", "CONTINUED", "UNCONFIRMED"] : ["NEW_PERIOD", "CONTINUED"];
  return (
    <li className="grid gap-3 rounded-md border p-3">
      <span className="text-sm font-medium">Class {row.vehicleClassCode}</span>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor={`${id}-issued`} className="text-xs">
            Class issue date
          </Label>
          <Input
            id={`${id}-issued`}
            type="date"
            value={row.issuedDate}
            onChange={(e) => onChange({ issuedDate: e.target.value })}
            disabled={disabled}
            {...errorProps(`${id}-issued-error`, errors.issuedDate)}
          />
          <FieldError id={`${id}-issued-error`} message={errors.issuedDate} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor={`${id}-expiry`} className="text-xs">
            Class expiry (blank = the permit&apos;s)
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
        <div className="grid gap-1.5">
          <Label htmlFor={`${id}-cont`} className="text-xs">
            Learner period
          </Label>
          <Select value={row.continuity} onValueChange={(v) => onChange({ continuity: v as LearnerPeriodContinuity })} disabled={disabled}>
            <SelectTrigger id={`${id}-cont`} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {choices.map((c) => (
                <SelectItem key={c} value={c}>
                  {CONTINUITY_LABELS[c]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {row.continuity === "CONTINUED" && (
          <>
            <div className="grid gap-1.5">
              <Label htmlFor={`${id}-since`} className="text-xs">
                Learner since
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
            <div className="grid gap-1.5 sm:col-span-2">
              <Label htmlFor={`${id}-ref`} className="text-xs">
                How the DMT confirmed it
              </Label>
              <Input
                id={`${id}-ref`}
                maxLength={200}
                value={row.reference}
                onChange={(e) => onChange({ reference: e.target.value })}
                disabled={disabled}
                {...errorProps(`${id}-ref-error`, errors.reference)}
              />
              <FieldError id={`${id}-ref-error`} message={errors.reference} />
            </div>
          </>
        )}
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor={`${id}-restr`} className="text-xs">
          Restrictions
        </Label>
        <Input id={`${id}-restr`} maxLength={500} value={row.restrictions} onChange={(e) => onChange({ restrictions: e.target.value })} disabled={disabled} />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor={`${id}-notes`} className="text-xs">
          Notes
        </Label>
        <Input id={`${id}-notes`} maxLength={1000} value={row.notes} onChange={(e) => onChange({ notes: e.target.value })} disabled={disabled} />
      </div>
    </li>
  );
};

const CorrectForm = ({
  applicationId,
  permit,
  applicationClosed,
  onDone,
}: {
  applicationId: string;
  permit: LearnerPermit;
  applicationClosed: boolean;
  onDone: () => void;
}) => {
  const correct = useCorrectLearnerPermit(applicationId);
  const [form, setForm] = useState<CorrectionForm>(() => correctionFormOf(permit));
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<PermitErrors>({});
  const [rowErrors, setRowErrors] = useState<Record<string, EntitlementErrors>>({});
  const [unchanged, setUnchanged] = useState(false);
  const pending = correct.isPending;
  const originalOf = (id: string) => permit.entitlements.find((e) => e.id === id)?.continuity ?? "NEW_PERIOD";

  const set = (k: "permitNumber" | "issuedDate" | "expiryDate" | "issuingOffice" | "notes", v: string) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
    setUnchanged(false);
  };
  const setRow = (id: string, patch: Partial<EntitlementCorrectionRow>) => {
    setForm((f) => ({ ...f, entitlements: f.entitlements.map((r) => (r.entitlementId === id ? { ...r, ...patch } : r)) }));
    setRowErrors((e) => ({ ...e, [id]: {} }));
    setUnchanged(false);
  };

  const submit = () => {
    const issues = correctionIssues(form, todayInColombo());
    const next: PermitErrors = { ...issues.permit };
    if (!reason.trim()) next.reason = "Give a reason";
    setErrors(next);
    setRowErrors(issues.entitlements);
    if (Object.keys(next).length || Object.keys(issues.entitlements).length) return;
    const { patch, changed } = correctionPatch(permit, form);
    if (!changed) return setUnchanged(true);
    correct.mutate(
      { permitId: permit.id, input: { expectedVersion: permit.version, reason: reason.trim(), ...patch } },
      {
        onSuccess: (result) => {
          toast.success("Permit corrected. Check any training or tests planned around the old dates.");
          feeReview(result);
          onDone();
        },
        onError: (e) => closeOn(e, onDone),
      },
    );
  };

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
        <section className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label htmlFor="lp-x-issued">Issue date</Label>
              <Input id="lp-x-issued" type="date" max={todayInColombo()} value={form.issuedDate} onChange={(e) => set("issuedDate", e.target.value)} disabled={pending} {...errorProps("lp-x-issued-error", errors.issuedDate)} />
              <FieldError id="lp-x-issued-error" message={errors.issuedDate} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="lp-x-expiry">Expiry date</Label>
              <Input id="lp-x-expiry" type="date" value={form.expiryDate} onChange={(e) => set("expiryDate", e.target.value)} disabled={pending} {...errorProps("lp-x-expiry-error", errors.expiryDate)} />
              <FieldError id="lp-x-expiry-error" message={errors.expiryDate} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="lp-x-number">Permit number</Label>
              <Input id="lp-x-number" maxLength={50} value={form.permitNumber} onChange={(e) => set("permitNumber", e.target.value)} disabled={pending} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="lp-x-office">Issuing office</Label>
              <Input id="lp-x-office" maxLength={200} value={form.issuingOffice} onChange={(e) => set("issuingOffice", e.target.value)} disabled={pending} />
            </div>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="lp-x-notes">Notes</Label>
            <Textarea id="lp-x-notes" rows={2} maxLength={1000} value={form.notes} onChange={(e) => set("notes", e.target.value)} disabled={pending} />
          </div>
          <p className="text-muted-foreground text-xs">Clearing an optional field removes it.</p>
        </section>
        {form.entitlements.length > 0 && (
          <section className="grid gap-2" aria-label="Classes">
            <h3 className="text-sm font-semibold">Classes</h3>
            <ul className="grid gap-2">
              {form.entitlements.map((r) => (
                <EntitlementCorrectionFields
                  key={r.entitlementId}
                  row={r}
                  original={originalOf(r.entitlementId)}
                  onChange={(patch) => setRow(r.entitlementId, patch)}
                  errors={rowErrors[r.entitlementId] ?? {}}
                  disabled={pending}
                />
              ))}
            </ul>
          </section>
        )}
        <div className="grid gap-2">
          <Label htmlFor="lp-x-reason">Reason</Label>
          <Textarea
            id="lp-x-reason"
            rows={2}
            maxLength={500}
            placeholder="e.g. The expiry date was typed wrongly; checked against the permit"
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              setErrors((x) => ({ ...x, reason: undefined }));
            }}
            disabled={pending}
            {...errorProps("lp-x-reason-error", errors.reason)}
          />
          <FieldError id="lp-x-reason-error" message={errors.reason} />
        </div>
        {applicationClosed && (
          <p className="text-muted-foreground text-xs">The application is closed: the correction is recorded in the history.</p>
        )}
        {unchanged && (
          <p role="alert" className="text-sm text-amber-700 dark:text-amber-400">
            Nothing has changed.
          </p>
        )}
        <FormErrorAlert error={correct.error && !isGloballyHandledError(correct.error) ? correct.error : null} />
      </div>
      <SheetFooter className="border-t sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" onClick={onDone} disabled={pending}>
          Cancel
        </Button>
        <Button type="submit" disabled={pending}>
          {pending && <Loader2Icon className="animate-spin" />}
          Save correction
        </Button>
      </SheetFooter>
    </form>
  );
};

export const CorrectPermitSheet = ({
  applicationId,
  permit,
  applicationClosed,
  onOpenChange,
}: {
  applicationId: string;
  permit: LearnerPermit | null;
  applicationClosed: boolean;
  onOpenChange: (open: boolean) => void;
}) => (
  <Sheet open={Boolean(permit)} onOpenChange={onOpenChange}>
    <SheetContent className="flex w-full flex-col gap-0 sm:max-w-xl">
      <SheetHeader>
        <SheetTitle>Correct permit</SheetTitle>
        <SheetDescription>
          {permit ? `${permitLabel(permit)}. ` : ""}For details entered wrongly. The earlier values stay in the history.
        </SheetDescription>
      </SheetHeader>
      {permit && (
        <CorrectForm
          key={`${permit.id}-${permit.version}`}
          applicationId={applicationId}
          permit={permit}
          applicationClosed={applicationClosed}
          onDone={() => onOpenChange(false)}
        />
      )}
    </SheetContent>
  </Sheet>
);

// ── Official cancellation / revocation ─────────────────────────────────────

const StatusForm = ({ applicationId, permit, onDone }: { applicationId: string; permit: LearnerPermit; onDone: () => void }) => {
  const change = useRecordPermitStatusChange(applicationId);
  const current = permit.entitlements.filter((e) => e.isCurrent && e.status === "RECORDED");
  const [status, setStatus] = useState<"CANCELLED" | "REVOKED" | "">("");
  const [effectiveDate, setEffectiveDate] = useState("");
  const [reference, setReference] = useState("");
  const [reason, setReason] = useState("");
  const [whole, setWhole] = useState(true);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [errors, setErrors] = useState<Partial<Record<"status" | "effectiveDate" | "reason" | "classes", string>>>({});
  const pending = change.isPending;

  const submit = () => {
    const next: typeof errors = {};
    if (!status) next.status = "Choose what the DMT did";
    if (effectiveDate && !isValidCalendarDate(effectiveDate)) next.effectiveDate = "Enter a valid date";
    if (!reason.trim()) next.reason = "Give a reason";
    if (!whole && picked.size === 0) next.classes = "Choose at least one class";
    setErrors(next);
    if (Object.keys(next).length || !status) return;
    change.mutate(
      {
        permitId: permit.id,
        input: {
          status,
          reason: reason.trim(),
          ...(effectiveDate ? { effectiveDate } : {}),
          ...(reference.trim() ? { authorityReference: reference.trim() } : {}),
          ...(!whole ? { entitlementIds: [...picked] } : {}),
        },
      },
      {
        onSuccess: (result) => {
          toast.success(`${status === "CANCELLED" ? "Cancellation" : "Revocation"} recorded`);
          feeReview(result);
          onDone();
        },
        onError: (e) => closeOn(e, onDone),
      },
    );
  };

  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <div className="grid gap-2">
        <span className="text-sm font-medium" id="lp-s-q">
          What did the DMT do?
        </span>
        <RadioGroup
          aria-labelledby="lp-s-q"
          value={status}
          onValueChange={(v) => {
            setStatus(v as "CANCELLED" | "REVOKED");
            setErrors((x) => ({ ...x, status: undefined }));
          }}
          className="flex flex-wrap gap-4"
          disabled={pending}
          aria-describedby={errors.status ? "lp-s-q-error" : undefined}
        >
          <div className="flex items-center gap-2">
            <RadioGroupItem id="lp-s-cancelled" value="CANCELLED" />
            <Label htmlFor="lp-s-cancelled" className="font-normal">
              Cancelled it
            </Label>
          </div>
          <div className="flex items-center gap-2">
            <RadioGroupItem id="lp-s-revoked" value="REVOKED" />
            <Label htmlFor="lp-s-revoked" className="font-normal">
              Revoked it
            </Label>
          </div>
        </RadioGroup>
        <FieldError id="lp-s-q-error" message={errors.status} />
      </div>
      {current.length > 1 && (
        <div className="grid gap-2">
          <div className="flex items-center gap-2">
            <Checkbox id="lp-s-whole" checked={whole} onCheckedChange={(v) => setWhole(v === true)} disabled={pending} />
            <Label htmlFor="lp-s-whole" className="font-normal">
              The whole permit
            </Label>
          </div>
          {!whole && (
            <div className="flex flex-wrap gap-4 pl-6">
              {current.map((e) => (
                <div key={e.id} className="flex items-center gap-2">
                  <Checkbox
                    id={`lp-s-${e.id}`}
                    checked={picked.has(e.id)}
                    onCheckedChange={(v) => {
                      setPicked((s) => {
                        const n = new Set(s);
                        if (v === true) n.add(e.id);
                        else n.delete(e.id);
                        return n;
                      });
                      setErrors((x) => ({ ...x, classes: undefined }));
                    }}
                    disabled={pending}
                  />
                  <Label htmlFor={`lp-s-${e.id}`} className="font-normal">
                    Class {e.vehicleClassCode}
                  </Label>
                </div>
              ))}
            </div>
          )}
          {errors.classes && (
            <p role="alert" className="text-destructive text-sm">
              {errors.classes}
            </p>
          )}
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="lp-s-date">Effective date (if known)</Label>
          <Input
            id="lp-s-date"
            type="date"
            value={effectiveDate}
            onChange={(e) => {
              setEffectiveDate(e.target.value);
              setErrors((x) => ({ ...x, effectiveDate: undefined }));
            }}
            disabled={pending}
            {...errorProps("lp-s-date-error", errors.effectiveDate)}
          />
          <FieldError id="lp-s-date-error" message={errors.effectiveDate} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="lp-s-ref">DMT reference (optional)</Label>
          <Input id="lp-s-ref" maxLength={100} value={reference} onChange={(e) => setReference(e.target.value)} disabled={pending} />
        </div>
      </div>
      {!effectiveDate && (
        <p className="text-muted-foreground text-xs">Without an effective date, validity shows as unknown until it&apos;s corrected.</p>
      )}
      <div className="grid gap-2">
        <Label htmlFor="lp-s-reason">Reason</Label>
        <Textarea
          id="lp-s-reason"
          rows={2}
          maxLength={500}
          value={reason}
          onChange={(e) => {
            setReason(e.target.value);
            setErrors((x) => ({ ...x, reason: undefined }));
          }}
          disabled={pending}
          {...errorProps("lp-s-reason-error", errors.reason)}
        />
        <FieldError id="lp-s-reason-error" message={errors.reason} />
      </div>
      <FormErrorAlert error={change.error && !isGloballyHandledError(change.error) ? change.error : null} />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone} disabled={pending}>
          Cancel
        </Button>
        <Button type="submit" disabled={pending}>
          {pending && <Loader2Icon className="animate-spin" />}
          Record
        </Button>
      </DialogFooter>
    </form>
  );
};

export const StatusChangeDialog = ({
  applicationId,
  permit,
  onOpenChange,
}: {
  applicationId: string;
  permit: LearnerPermit | null;
  onOpenChange: (open: boolean) => void;
}) => (
  <SimpleDialog
    open={Boolean(permit)}
    onOpenChange={onOpenChange}
    title="Record an official cancellation or revocation"
    description={permit ? `${permitLabel(permit)}. Only what the DMT decided; it's final.` : ""}
  >
    {permit && <StatusForm applicationId={applicationId} permit={permit} onDone={() => onOpenChange(false)} />}
  </SimpleDialog>
);

// ── Void ───────────────────────────────────────────────────────────────────

export const VoidPermitDialog = ({
  applicationId,
  permit,
  onOpenChange,
}: {
  applicationId: string;
  permit: LearnerPermit | null;
  onOpenChange: (open: boolean) => void;
}) => {
  const voidPermit = useVoidLearnerPermit(applicationId);
  const done = () => onOpenChange(false);
  return (
    <SimpleDialog
      open={Boolean(permit)}
      onOpenChange={onOpenChange}
      title="Void permit"
      description={
        <>
          {permit ? `${permitLabel(permit)}. ` : ""}
          <span className="text-destructive font-medium">Only for a permit recorded in error.</span> It stays in the history
          but stops counting. A DMT cancellation is recorded with &ldquo;Record official cancellation&rdquo; instead.
        </>
      }
    >
      {permit && (
        <ReasonForm
          pending={voidPermit.isPending}
          error={voidPermit.error}
          label="Void permit"
          placeholder="e.g. Recorded on the wrong application"
          onCancel={done}
          onSubmit={(reason) =>
            voidPermit.mutate(
              { permitId: permit.id, reason },
              {
                onSuccess: (result) => {
                  toast.success("Permit voided");
                  feeReview(result);
                  done();
                },
                onError: (e) => closeOn(e, done),
              },
            )
          }
        />
      )}
    </SimpleDialog>
  );
};
