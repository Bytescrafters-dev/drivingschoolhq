"use client";

import { useState } from "react";
import { Loader2Icon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { FieldError, errorProps } from "@/components/common/field-error";
import { FormErrorAlert } from "@/components/common/form-feedback";
import { ISSUANCE_STALE_CODES, useCorrectLicenceIssuance, useVoidLicenceIssuance } from "@/hooks/licence-issuance/useIssuanceMutations";
import { getApiErrorCode, getApiErrorMessage, isGloballyHandledError } from "@/lib/api/error-messages";
import { formatCalendarDate, todayInColombo } from "@/lib/dates";
import {
  ISSUANCE_LIMITS,
  correctionFormOf,
  correctionInput,
  correctionIssues,
  hasIssues,
  type CorrectionForm,
  type EvidenceIssues,
} from "@/lib/licence-issuance";
import type { LicenceIssuance } from "@/types/licence-issuance";
import { DATE_FIELD_CODES, EvidenceFields } from "./evidence-fields";
import { isFieldCode } from "./record-issuance-dialog";

/** After these the dialog can't succeed as is: close; the stage reloads. */
const closeOn = (error: unknown, onDone: () => void) => {
  const code = getApiErrorCode(error);
  if (isGloballyHandledError(error)) onDone();
  else if (code && ISSUANCE_STALE_CODES.has(code) && !isFieldCode(code)) {
    toast.error(getApiErrorMessage(error));
    onDone();
  }
};

const CorrectBody = ({ applicationId, issuance, onDone }: { applicationId: string; issuance: LicenceIssuance; onDone: () => void }) => {
  const correct = useCorrectLicenceIssuance(applicationId);
  const [form, setForm] = useState<CorrectionForm>(() => correctionFormOf(issuance));
  const [issues, setIssues] = useState<EvidenceIssues & { reason?: string }>({});
  const [unchanged, setUnchanged] = useState(false);

  const submit = () => {
    const found = correctionIssues(form, issuance, todayInColombo());
    setIssues(found);
    if (hasIssues(found)) return;
    const input = correctionInput(form, issuance);
    setUnchanged(!input);
    if (!input) return;
    correct.mutate(
      { issuanceId: issuance.id, input },
      {
        onSuccess: () => {
          toast.success("Endorsement corrected");
          onDone();
        },
        onError: (e) => {
          const field = DATE_FIELD_CODES[getApiErrorCode(e) ?? ""];
          if (field) setIssues((i) => ({ ...i, [field]: getApiErrorMessage(e) ?? undefined }));
          else closeOn(e, onDone);
        },
      },
    );
  };

  return (
    <>
      <EvidenceFields
        idPrefix="li-correct"
        form={form}
        classes={issuance.classes}
        issues={issues}
        disabled={correct.isPending}
        confirm={false}
        onChange={(patch) => setForm((f) => ({ ...f, ...patch }))}
      />
      <p className="text-muted-foreground text-xs">
        The classes can&apos;t change here. To cover different classes, void the record and record it again (open
        applications only).
      </p>
      <div className="grid gap-1.5">
        <Label htmlFor="li-correct-reason">Reason for the correction</Label>
        <Textarea
          id="li-correct-reason"
          rows={2}
          maxLength={ISSUANCE_LIMITS.correctReason}
          value={form.reason}
          disabled={correct.isPending}
          onChange={(e) => setForm((f) => ({ ...f, reason: e.target.value }))}
          {...errorProps("li-correct-reason-error", issues.reason)}
        />
        <FieldError id="li-correct-reason-error" message={issues.reason} />
      </div>
      {unchanged && <p className="text-muted-foreground text-sm">Nothing has changed yet.</p>}
      <FormErrorAlert error={isFieldCode(getApiErrorCode(correct.error)) ? null : correct.error} />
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

/** Fix the recorded facts. Allowed after completion too (the closed case isn't touched). */
export const CorrectIssuanceDialog = ({
  applicationId,
  issuance,
  onOpenChange,
}: {
  applicationId: string;
  /** Null while closed. */
  issuance: LicenceIssuance | null;
  onOpenChange: (open: boolean) => void;
}) => (
  <Dialog open={Boolean(issuance)} onOpenChange={onOpenChange}>
    <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
      <DialogHeader>
        <DialogTitle>Correct the endorsement</DialogTitle>
        <DialogDescription>Only what you change is saved. The previous values stay in the history.</DialogDescription>
      </DialogHeader>
      {issuance && <CorrectBody key={issuance.version} applicationId={applicationId} issuance={issuance} onDone={() => onOpenChange(false)} />}
    </DialogContent>
  </Dialog>
);

const VoidBody = ({ applicationId, issuance, onDone }: { applicationId: string; issuance: LicenceIssuance; onDone: () => void }) => {
  const voiding = useVoidLicenceIssuance(applicationId);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string>();
  const submit = () => {
    const value = reason.trim();
    const issue = !value ? "Give a reason" : value.length > ISSUANCE_LIMITS.voidReason ? "Up to 500 characters" : undefined;
    setError(issue);
    if (issue) return;
    voiding.mutate(
      { issuanceId: issuance.id, expectedVersion: issuance.version, reason: value },
      {
        onSuccess: () => {
          toast.success("Endorsement voided");
          onDone();
        },
        onError: (e) => closeOn(e, onDone),
      },
    );
  };
  return (
    <>
      <p className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
        Only for a record entered in error. It stays in the history as voided, the stage goes back to pending, and the
        endorsement can be recorded again. Nothing changes at the DMT.
      </p>
      <div className="grid gap-1.5">
        <Label htmlFor="li-void-reason">Reason</Label>
        <Textarea
          id="li-void-reason"
          rows={2}
          maxLength={ISSUANCE_LIMITS.voidReason}
          placeholder="e.g. Recorded on the wrong application"
          value={reason}
          disabled={voiding.isPending}
          onChange={(e) => setReason(e.target.value)}
          {...errorProps("li-void-reason-error", error)}
        />
        <FieldError id="li-void-reason-error" message={error} />
      </div>
      <FormErrorAlert error={voiding.error} />
      <DialogFooter>
        <Button variant="outline" onClick={onDone} disabled={voiding.isPending}>
          Keep it
        </Button>
        <Button variant="destructive" onClick={submit} disabled={voiding.isPending}>
          {voiding.isPending && <Loader2Icon className="animate-spin" />}
          Void endorsement
        </Button>
      </DialogFooter>
    </>
  );
};

/** Entered in error (open applications only; after closure, correct instead). */
export const VoidIssuanceDialog = ({
  applicationId,
  issuance,
  onOpenChange,
}: {
  applicationId: string;
  issuance: LicenceIssuance | null;
  onOpenChange: (open: boolean) => void;
}) => (
  <Dialog open={Boolean(issuance)} onOpenChange={onOpenChange}>
    <DialogContent className="sm:max-w-md">
      <DialogHeader>
        <DialogTitle>Void the endorsement?</DialogTitle>
        <DialogDescription>{issuance ? `Recorded as issued ${formatCalendarDate(issuance.issuedDate)}.` : ""}</DialogDescription>
      </DialogHeader>
      {issuance && <VoidBody applicationId={applicationId} issuance={issuance} onDone={() => onOpenChange(false)} />}
    </DialogContent>
  </Dialog>
);
