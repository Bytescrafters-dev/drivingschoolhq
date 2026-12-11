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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { FieldError, errorProps } from "@/components/common/field-error";
import { FormErrorAlert } from "@/components/common/form-feedback";
import { FeePreview } from "@/components/licence-applications/fee-preview";
import { useFinancialSummary } from "@/hooks/licence-applications/useLicenceApplications";
import {
  PERMIT_STALE_CODES,
  useAddPermitFee,
  useAttachPermitCopy,
  useConfirmPermitContinuity,
  useReconfirmEntitlement,
  type PickedCopy,
} from "@/hooks/learner-permits/usePermitMutations";
import { getApiErrorCode, getApiErrorMessage, isGloballyHandledError } from "@/lib/api/error-messages";
import { formatCalendarDate, isValidCalendarDate } from "@/lib/dates";
import { amountIssue } from "@/lib/licence-applications";
import { formatLKR } from "@/lib/utils";
import type { LearnerPermit } from "@/types/learner-permit";
import { CopyPicker } from "./copy-picker";

/** Stale state closes the dialog (the page reloads); globally handled errors just close it. */
const closeOn = (e: unknown, onDone: () => void, closing: Set<string> = PERMIT_STALE_CODES): boolean => {
  if (isGloballyHandledError(e)) {
    onDone();
    return true;
  }
  if (closing.has(getApiErrorCode(e) ?? "")) {
    toast.error(getApiErrorMessage(e));
    onDone();
    return true;
  }
  return false;
};

const alertable = (error: unknown, inline: string[] = []) =>
  error && !isGloballyHandledError(error) && !inline.includes(getApiErrorCode(error) ?? "") ? error : null;

const SimpleDialog = ({
  open,
  onOpenChange,
  title,
  description,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: ReactNode;
  children: ReactNode;
}) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
      </DialogHeader>
      {open && children}
    </DialogContent>
  </Dialog>
);

const Footer = ({ pending, onCancel, label }: { pending: boolean; onCancel: () => void; label: string }) => (
  <DialogFooter>
    <Button type="button" variant="outline" onClick={onCancel} disabled={pending}>
      Cancel
    </Button>
    <Button type="submit" disabled={pending}>
      {pending && <Loader2Icon className="animate-spin" />}
      {label}
    </Button>
  </DialogFooter>
);

// ── Confirm the learner period ─────────────────────────────────────────────

export type EntitlementTarget = { entitlementId: string; classCode: string; issuedDate: string | null };

const ContinuityForm = ({
  applicationId,
  target,
  onDone,
}: {
  applicationId: string;
  target: EntitlementTarget;
  onDone: () => void;
}) => {
  const confirm = useConfirmPermitContinuity(applicationId);
  const [continuity, setContinuity] = useState<"NEW_PERIOD" | "CONTINUED" | "">("");
  const [since, setSince] = useState("");
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [errors, setErrors] = useState<Partial<Record<"continuity" | "since" | "reference", string>>>({});

  const submit = () => {
    const next: typeof errors = {};
    if (!continuity) next.continuity = "Choose what the DMT confirmed";
    if (continuity === "CONTINUED") {
      if (!since || !isValidCalendarDate(since)) next.since = "Enter the date the DMT recognises";
      else if (target.issuedDate && since > target.issuedDate) next.since = "Can't be after the class issue date";
    }
    if (!reference.trim()) next.reference = "Enter how the DMT confirmed it";
    setErrors(next);
    if (Object.keys(next).length || !continuity) return;
    confirm.mutate(
      {
        entitlementId: target.entitlementId,
        input: {
          continuity,
          ...(continuity === "CONTINUED" ? { recognisedLearnerSinceDate: since } : {}),
          reference: reference.trim(),
          ...(notes.trim() ? { notes: notes.trim() } : {}),
        },
      },
      {
        onSuccess: () => {
          toast.success(`Learner period confirmed for class ${target.classCode}`);
          onDone();
        },
        onError: (e) => {
          if (getApiErrorCode(e) === "LEARNER_PERMIT_INVALID_CONTINUITY") setErrors({ since: getApiErrorMessage(e) ?? undefined });
          else closeOn(e, onDone);
        },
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
        <span className="text-sm font-medium" id="lp-cc-q">
          What did the DMT confirm?
        </span>
        <RadioGroup
          aria-labelledby="lp-cc-q"
          value={continuity}
          onValueChange={(v) => {
            setContinuity(v as "NEW_PERIOD" | "CONTINUED");
            setErrors((x) => ({ ...x, continuity: undefined }));
          }}
          disabled={confirm.isPending}
          className="grid gap-1.5"
          aria-describedby={errors.continuity ? "lp-cc-q-error" : undefined}
        >
          <div className="flex items-center gap-2">
            <RadioGroupItem id="lp-cc-cont" value="CONTINUED" />
            <Label htmlFor="lp-cc-cont" className="font-normal">
              The earlier learner period continues
            </Label>
          </div>
          <div className="flex items-center gap-2">
            <RadioGroupItem id="lp-cc-new" value="NEW_PERIOD" />
            <Label htmlFor="lp-cc-new" className="font-normal">
              A new learner period starts
              {target.issuedDate ? ` (from ${formatCalendarDate(target.issuedDate)})` : ""}
            </Label>
          </div>
        </RadioGroup>
        <FieldError id="lp-cc-q-error" message={errors.continuity} />
      </div>
      {continuity === "CONTINUED" && (
        <div className="grid gap-2">
          <Label htmlFor="lp-cc-since">Learner since</Label>
          <Input
            id="lp-cc-since"
            type="date"
            max={target.issuedDate ?? undefined}
            value={since}
            onChange={(e) => {
              setSince(e.target.value);
              setErrors((x) => ({ ...x, since: undefined }));
            }}
            disabled={confirm.isPending}
            className="w-auto"
            {...errorProps("lp-cc-since-error", errors.since)}
          />
          <FieldError id="lp-cc-since-error" message={errors.since} />
        </div>
      )}
      <div className="grid gap-2">
        <Label htmlFor="lp-cc-ref">How the DMT confirmed it</Label>
        <Input
          id="lp-cc-ref"
          maxLength={200}
          placeholder="e.g. Letter ref, officer name"
          value={reference}
          onChange={(e) => {
            setReference(e.target.value);
            setErrors((x) => ({ ...x, reference: undefined }));
          }}
          disabled={confirm.isPending}
          {...errorProps("lp-cc-ref-error", errors.reference)}
        />
        <FieldError id="lp-cc-ref-error" message={errors.reference} />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="lp-cc-notes">Notes (optional)</Label>
        <Textarea id="lp-cc-notes" rows={2} maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} disabled={confirm.isPending} />
      </div>
      <FormErrorAlert error={alertable(confirm.error, ["LEARNER_PERMIT_INVALID_CONTINUITY"])} />
      <Footer pending={confirm.isPending} onCancel={onDone} label="Confirm learner period" />
    </form>
  );
};

export const ContinuityDialog = ({
  applicationId,
  target,
  onOpenChange,
}: {
  applicationId: string;
  target: EntitlementTarget | null;
  onOpenChange: (open: boolean) => void;
}) => (
  <SimpleDialog
    open={Boolean(target)}
    onOpenChange={onOpenChange}
    title={`Confirm the learner period — class ${target?.classCode ?? ""}`}
    description="Until it's confirmed, the waiting period for this class can't be worked out."
  >
    {target && <ContinuityForm applicationId={applicationId} target={target} onDone={() => onOpenChange(false)} />}
  </SimpleDialog>
);

// ── Reconfirm a class added back ───────────────────────────────────────────

const ReasonForm = ({
  pending,
  error,
  label,
  placeholder,
  onSubmit,
  onCancel,
  inlineCodes = [],
}: {
  pending: boolean;
  error: unknown;
  label: string;
  placeholder: string;
  onSubmit: (reason: string, setError: (m: string) => void) => void;
  onCancel: () => void;
  inlineCodes?: string[];
}) => {
  const [reason, setReason] = useState("");
  const [fieldError, setFieldError] = useState<string>();
  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!reason.trim()) return setFieldError("Give a reason");
        onSubmit(reason.trim(), setFieldError);
      }}
    >
      <div className="grid gap-2">
        <Label htmlFor="lp-reason">Reason</Label>
        <Textarea
          id="lp-reason"
          rows={3}
          maxLength={500}
          placeholder={placeholder}
          value={reason}
          onChange={(e) => {
            setReason(e.target.value);
            setFieldError(undefined);
          }}
          disabled={pending}
          {...errorProps("lp-reason-error", fieldError)}
        />
        <FieldError id="lp-reason-error" message={fieldError} />
      </div>
      <FormErrorAlert error={alertable(error, inlineCodes)} />
      <Footer pending={pending} onCancel={onCancel} label={label} />
    </form>
  );
};

export const ReconfirmDialog = ({
  applicationId,
  target,
  onOpenChange,
}: {
  applicationId: string;
  target: EntitlementTarget | null;
  onOpenChange: (open: boolean) => void;
}) => {
  const reconfirm = useReconfirmEntitlement(applicationId);
  const done = () => onOpenChange(false);
  return (
    <SimpleDialog
      open={Boolean(target)}
      onOpenChange={onOpenChange}
      title={`Reconfirm class ${target?.classCode ?? ""}`}
      description="This class was withdrawn and added back. Reconfirm that its earlier permit entry still applies, or replace the permit instead."
    >
      {target && (
        <ReasonForm
          pending={reconfirm.isPending}
          error={reconfirm.error}
          label="Reconfirm"
          placeholder="e.g. Same permit still in force; checked with the applicant"
          onCancel={done}
          onSubmit={(reason) =>
            reconfirm.mutate(
              { entitlementId: target.entitlementId, reason },
              {
                onSuccess: () => {
                  toast.success(`Class ${target.classCode} reconfirmed`);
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

// ── Attach a copy ──────────────────────────────────────────────────────────

const AttachForm = ({ applicationId, permit, onDone }: { applicationId: string; permit: LearnerPermit; onDone: () => void }) => {
  const attach = useAttachPermitCopy(applicationId, permit.id);
  const [copy, setCopy] = useState<PickedCopy | null>(null);
  const [copyError, setCopyError] = useState<string | null>(null);
  const [uploadedFileId, setUploadedFileId] = useState<string | null>(null);
  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!copy) return setCopyError("Choose the copy to attach");
        attach.mutate(
          { input: uploadedFileId ? { fileId: uploadedFileId } : {}, copy, onUploaded: setUploadedFileId },
          {
            onSuccess: () => {
              toast.success("Copy attached");
              onDone();
            },
            onError: (e) => closeOn(e, onDone),
          },
        );
      }}
    >
      <CopyPicker
        copy={copy}
        error={copyError}
        disabled={attach.isPending}
        label="Choose the copy"
        onChange={(c) => {
          setCopy(c);
          setUploadedFileId(null);
        }}
        onError={setCopyError}
      />
      <FormErrorAlert error={alertable(attach.error)} />
      <Footer pending={attach.isPending} onCancel={onDone} label={attach.step === "uploading" ? "Uploading…" : "Attach copy"} />
    </form>
  );
};

export const AttachCopyDialog = ({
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
    title="Attach the permit copy"
    description={permit ? `For the permit issued ${formatCalendarDate(permit.issuedDate)}. Each view of the copy is recorded.` : ""}
  >
    {permit && <AttachForm applicationId={applicationId} permit={permit} onDone={() => onOpenChange(false)} />}
  </SimpleDialog>
);

// ── Fee on a subsequent permit ─────────────────────────────────────────────

const FEE_CLOSING = new Set([...PERMIT_STALE_CODES].filter((c) => c !== "APPLICATION_PRICE_REVISION_CONFLICT"));

const FeeForm = ({ applicationId, permit, onDone }: { applicationId: string; permit: LearnerPermit; onDone: () => void }) => {
  const fee = useAddPermitFee(applicationId);
  const finance = useFinancialSummary(applicationId, true);
  const [amount, setAmount] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string>();

  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const issue = amountIssue(amount, { allowZero: false });
        if (issue) return setError(issue);
        if (!finance.data) return setError("Wait for the current price to load");
        if (!finance.data.agreedPrice) return setError("No price is agreed yet");
        setError(undefined);
        fee.mutate(
          {
            permitId: permit.id,
            input: {
              amount: amount.trim(),
              expectedFinancialSequence: finance.data.financialSequence,
              ...(notes.trim() ? { notes: notes.trim() } : {}),
            },
          },
          {
            onSuccess: () => {
              toast.success(`Permit fee ${formatLKR(amount.trim())} added. Collect it with Payments.`);
              onDone();
            },
            onError: (e) => {
              const code = getApiErrorCode(e);
              if (code === "APPLICATION_PRICE_REVISION_CONFLICT") void finance.refetch();
              if (code === "INVALID_FEE_AMOUNT") setError(getApiErrorMessage(e) ?? undefined);
              else closeOn(e, onDone, FEE_CLOSING);
            },
          },
        );
      }}
    >
      <div className="grid gap-2">
        <Label htmlFor="lp-fee-amount">Extra amount (LKR)</Label>
        <Input
          id="lp-fee-amount"
          inputMode="decimal"
          placeholder="e.g. 1500"
          autoFocus
          value={amount}
          onChange={(e) => {
            setAmount(e.target.value);
            setError(undefined);
          }}
          disabled={fee.isPending}
          {...errorProps("lp-fee-amount-error", error)}
        />
        <FieldError id="lp-fee-amount-error" message={error} />
        <FeePreview applicationId={applicationId} amount={amount} />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="lp-fee-notes">Notes (optional)</Label>
        <Textarea id="lp-fee-notes" rows={2} maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} disabled={fee.isPending} />
      </div>
      <FormErrorAlert error={alertable(fee.error, ["INVALID_FEE_AMOUNT"])} />
      <Footer pending={fee.isPending} onCancel={onDone} label="Add fee" />
    </form>
  );
};

export const PermitFeeDialog = ({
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
    title="Add permit fee"
    description="Raises the agreed price (one fee per permit). It isn't a payment: collect it with Payments."
  >
    {permit && <FeeForm applicationId={applicationId} permit={permit} onDone={() => onOpenChange(false)} />}
  </SimpleDialog>
);

export { ReasonForm, SimpleDialog, closeOn };
