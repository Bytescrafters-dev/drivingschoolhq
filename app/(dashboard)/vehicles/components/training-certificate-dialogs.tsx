"use client";

import { useState } from "react";
import { Loader2Icon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { FieldError, errorProps } from "@/components/common/field-error";
import { FormErrorAlert } from "@/components/common/form-feedback";
import { useRequestId } from "@/hooks/use-request-id";
import {
  useCorrectTrainingCertificate,
  useRecordTrainingCertificate,
  useVoidTrainingCertificate,
} from "@/hooks/vehicles/useVehicleMutations";
import { getApiErrorCode, getApiErrorMessage, isGloballyHandledError } from "@/lib/api/error-messages";
import { formatCalendarDate, todayInColombo } from "@/lib/dates";
import {
  CERTIFICATE_FIELD_CODES,
  CERTIFICATE_LIMITS,
  certificateCorrection,
  certificateFormOf,
  certificateInput,
  certificateIssues,
  emptyCertificate,
  type CertificateForm,
  type CertificateIssues,
} from "@/lib/vehicles";
import type { TrainingCertificate } from "@/types/vehicle";

/** The vehicle can't take this change as it stands (refreshed by the hook): say so and close. */
const CLOSE_ON = new Set([
  "VEHICLE_RETIRED",
  "BRANCH_CLOSED",
  "VEHICLE_HOME_BRANCH_ONLY",
  "VEHICLE_NOT_TENANT_OWNED",
  "VEHICLE_NOT_FOUND",
  "TRAINING_CERTIFICATE_NOT_FOUND",
  "TRAINING_CERTIFICATE_STALE_VERSION",
  "TRAINING_CERTIFICATE_VOIDED",
]);

const onFailure = (e: unknown, setIssues: (fn: (i: CertificateIssues) => CertificateIssues) => void, onDone: () => void) => {
  const code = getApiErrorCode(e) ?? "";
  const field = CERTIFICATE_FIELD_CODES[code];
  if (field) setIssues((i) => ({ ...i, [field]: getApiErrorMessage(e) ?? undefined }));
  else if (isGloballyHandledError(e)) onDone();
  else if (CLOSE_ON.has(code)) {
    toast.error(getApiErrorMessage(e));
    onDone();
  }
};
const shown = (error: unknown) => {
  const code = getApiErrorCode(error) ?? "";
  return code in CERTIFICATE_FIELD_CODES || code === "INVALID_DATE" ? null : error;
};

const CertificateFields = ({
  form,
  issues,
  disabled,
  onChange,
}: {
  form: CertificateForm;
  issues: CertificateIssues;
  disabled: boolean;
  onChange: (patch: Partial<CertificateForm>) => void;
}) => {
  const date = (key: "inspectionDate" | "issuedDate" | "expiryDate", label: string, hint?: string) => (
    <div className="grid gap-1.5">
      <Label htmlFor={`tc-${key}`}>{label}</Label>
      <Input
        id={`tc-${key}`}
        type="date"
        value={form[key]}
        disabled={disabled}
        onChange={(e) => onChange({ [key]: e.target.value })}
        {...errorProps(`tc-${key}-error`, issues[key])}
      />
      {hint && <p className="text-muted-foreground text-xs">{hint}</p>}
      <FieldError id={`tc-${key}-error`} message={issues[key]} />
    </div>
  );
  return (
    <div className="grid gap-4">
      <div className="grid gap-1.5">
        <Label htmlFor="tc-number">Certificate number (optional)</Label>
        <Input
          id="tc-number"
          value={form.certificateNumber}
          maxLength={CERTIFICATE_LIMITS.number}
          disabled={disabled}
          onChange={(e) => onChange({ certificateNumber: e.target.value })}
          {...errorProps("tc-number-error", issues.certificateNumber)}
        />
        <FieldError id="tc-number-error" message={issues.certificateNumber} />
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {date("inspectionDate", "Inspection date (optional)")}
        {date("issuedDate", "Issue date")}
        {date("expiryDate", "Expiry date", "The last valid day.")}
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="tc-notes">Notes (optional)</Label>
        <Textarea
          id="tc-notes"
          rows={2}
          maxLength={CERTIFICATE_LIMITS.notes}
          value={form.notes}
          disabled={disabled}
          onChange={(e) => onChange({ notes: e.target.value })}
          {...errorProps("tc-notes-error", issues.notes)}
        />
        <FieldError id="tc-notes-error" message={issues.notes} />
      </div>
    </div>
  );
};

const RecordBody = ({ vehicleId, onDone }: { vehicleId: string; onDone: () => void }) => {
  const record = useRecordTrainingCertificate(vehicleId);
  const requestIdFor = useRequestId();
  const [form, setForm] = useState(() => emptyCertificate(todayInColombo()));
  const [issues, setIssues] = useState<CertificateIssues>({});
  const submit = () => {
    const found = certificateIssues(form, todayInColombo());
    setIssues(found);
    if (Object.keys(found).length) return;
    const body = certificateInput(form);
    record.mutate(
      { ...body, requestId: requestIdFor(body) },
      {
        onSuccess: () => {
          toast.success("Certificate recorded");
          onDone();
        },
        onError: (e) => {
          // Same id, different data: the next save gets a new one.
          if (getApiErrorCode(e) === "REQUEST_ID_REUSED") requestIdFor.reset();
          onFailure(e, setIssues, onDone);
        },
      },
    );
  };
  return (
    <>
      <CertificateFields form={form} issues={issues} disabled={record.isPending} onChange={(p) => setForm((f) => ({ ...f, ...p }))} />
      <FormErrorAlert error={shown(record.error)} />
      <DialogFooter>
        <Button variant="outline" onClick={onDone} disabled={record.isPending}>
          Cancel
        </Button>
        <Button onClick={submit} disabled={record.isPending}>
          {record.isPending && <Loader2Icon className="animate-spin" />}
          Record certificate
        </Button>
      </DialogFooter>
    </>
  );
};

/** First certificate or a renewal: always a new record (older ones stay). */
export const RecordCertificateDialog = ({
  vehicleId,
  renewal,
  open,
  onOpenChange,
}: {
  vehicleId: string;
  renewal: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
      <DialogHeader>
        <DialogTitle>{renewal ? "Record renewal" : "Record certificate"}</DialogTitle>
        <DialogDescription>
          From the paper DMT Training Vehicle Certificate.{renewal ? " The earlier record stays in the history." : ""}
        </DialogDescription>
      </DialogHeader>
      {open && <RecordBody vehicleId={vehicleId} onDone={() => onOpenChange(false)} />}
    </DialogContent>
  </Dialog>
);

const CorrectBody = ({ vehicleId, certificate, onDone }: { vehicleId: string; certificate: TrainingCertificate; onDone: () => void }) => {
  const correct = useCorrectTrainingCertificate(vehicleId);
  const [form, setForm] = useState(() => certificateFormOf(certificate));
  const [reason, setReason] = useState("");
  const [issues, setIssues] = useState<CertificateIssues>({});
  const [unchanged, setUnchanged] = useState(false);
  const submit = () => {
    const found = certificateIssues(form, todayInColombo());
    const why = reason.trim();
    if (!why) found.reason = "Give a reason";
    else if (why.length > CERTIFICATE_LIMITS.reason) found.reason = "Up to 500 characters";
    setIssues(found);
    if (Object.keys(found).length) return;
    const input = certificateCorrection(form, certificate, reason);
    setUnchanged(!input);
    if (!input) return;
    correct.mutate(
      { certificateId: certificate.id, input },
      {
        onSuccess: () => {
          toast.success("Certificate corrected");
          onDone();
        },
        onError: (e) => onFailure(e, setIssues, onDone),
      },
    );
  };
  return (
    <>
      <CertificateFields form={form} issues={issues} disabled={correct.isPending} onChange={(p) => setForm((f) => ({ ...f, ...p }))} />
      <div className="grid gap-1.5">
        <Label htmlFor="tc-reason">Reason for the correction</Label>
        <Textarea
          id="tc-reason"
          rows={2}
          maxLength={CERTIFICATE_LIMITS.reason}
          value={reason}
          disabled={correct.isPending}
          onChange={(e) => setReason(e.target.value)}
          {...errorProps("tc-reason-error", issues.reason)}
        />
        <FieldError id="tc-reason-error" message={issues.reason} />
      </div>
      {unchanged && <p className="text-muted-foreground text-sm">Nothing has changed.</p>}
      <FormErrorAlert error={shown(correct.error)} />
      <DialogFooter>
        <Button variant="outline" onClick={onDone} disabled={correct.isPending}>
          Cancel
        </Button>
        <Button onClick={submit} disabled={correct.isPending}>
          {correct.isPending && <Loader2Icon className="animate-spin" />}
          Save correction
        </Button>
      </DialogFooter>
    </>
  );
};

/** Fix a mistake in a record (audited). A renewal is recorded as a new certificate instead. */
export const CorrectCertificateDialog = ({
  vehicleId,
  certificate,
  onOpenChange,
}: {
  vehicleId: string;
  certificate: TrainingCertificate | null;
  onOpenChange: (open: boolean) => void;
}) => (
  <Dialog open={Boolean(certificate)} onOpenChange={onOpenChange}>
    <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
      <DialogHeader>
        <DialogTitle>Correct the certificate</DialogTitle>
        <DialogDescription>For a mistake in what was recorded. A renewal is recorded as a new certificate.</DialogDescription>
      </DialogHeader>
      {certificate && (
        <CorrectBody key={certificate.version} vehicleId={vehicleId} certificate={certificate} onDone={() => onOpenChange(false)} />
      )}
    </DialogContent>
  </Dialog>
);

const VoidBody = ({ vehicleId, certificate, onDone }: { vehicleId: string; certificate: TrainingCertificate; onDone: () => void }) => {
  const voiding = useVoidTrainingCertificate(vehicleId);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string>();
  const submit = () => {
    const value = reason.trim();
    const issue = !value ? "Give a reason" : value.length > CERTIFICATE_LIMITS.reason ? "Up to 500 characters" : undefined;
    setError(issue);
    if (issue) return;
    voiding.mutate(
      { certificateId: certificate.id, reason: value },
      {
        onSuccess: () => {
          toast.success("Certificate voided");
          onDone();
        },
        onError: (e) => onFailure(e, () => undefined, onDone),
      },
    );
  };
  return (
    <>
      <p className="text-muted-foreground text-sm">
        Only for a record entered in error. It stays in the history, marked voided, and no longer counts for the status.
      </p>
      <div className="grid gap-1.5">
        <Label htmlFor="tc-void-reason">Reason</Label>
        <Textarea
          id="tc-void-reason"
          rows={2}
          maxLength={CERTIFICATE_LIMITS.reason}
          placeholder="e.g. Recorded on the wrong vehicle"
          value={reason}
          disabled={voiding.isPending}
          onChange={(e) => setReason(e.target.value)}
          {...errorProps("tc-void-reason-error", error)}
        />
        <FieldError id="tc-void-reason-error" message={error} />
      </div>
      <FormErrorAlert error={voiding.error} />
      <DialogFooter>
        <Button variant="outline" onClick={onDone} disabled={voiding.isPending}>
          Keep it
        </Button>
        <Button variant="destructive" onClick={submit} disabled={voiding.isPending}>
          {voiding.isPending && <Loader2Icon className="animate-spin" />}
          Void certificate
        </Button>
      </DialogFooter>
    </>
  );
};

export const VoidCertificateDialog = ({
  vehicleId,
  certificate,
  onOpenChange,
}: {
  vehicleId: string;
  certificate: TrainingCertificate | null;
  onOpenChange: (open: boolean) => void;
}) => (
  <Dialog open={Boolean(certificate)} onOpenChange={onOpenChange}>
    <DialogContent className="sm:max-w-md">
      <DialogHeader>
        <DialogTitle>Void this certificate record?</DialogTitle>
        <DialogDescription>
          {certificate
            ? `Issued ${formatCalendarDate(certificate.issuedDate)}, expiring ${formatCalendarDate(certificate.expiryDate)}.`
            : ""}
        </DialogDescription>
      </DialogHeader>
      {certificate && <VoidBody vehicleId={vehicleId} certificate={certificate} onDone={() => onOpenChange(false)} />}
    </DialogContent>
  </Dialog>
);
