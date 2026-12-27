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
import { CopyPicker } from "@/components/learner-permits/copy-picker";
import { ISSUANCE_STALE_CODES, useCompleteApplication } from "@/hooks/licence-issuance/useIssuanceMutations";
import { getApiErrorCode, getApiErrorMessage, isGloballyHandledError } from "@/lib/api/error-messages";
import { completeInput, ISSUANCE_LIMITS } from "@/lib/licence-issuance";
import { formatLKR } from "@/lib/utils";
import type { FinalizationReadiness, IssuanceClassFact } from "@/types/licence-issuance";
import { EvidenceFields } from "./evidence-fields";
import { isFieldCode, useEvidenceForm } from "./record-issuance-dialog";

/** confirm: endorsed and settled · waive: only the balance blocks · record: endorse and complete at once. */
export type CompleteMode = "confirm" | "waive" | "record";

const TITLES: Record<CompleteMode, string> = {
  confirm: "Mark licence issued & complete",
  waive: "Waive the balance and complete",
  record: "Mark licence issued & complete",
};

const CompleteBody = ({
  applicationId,
  mode,
  readiness,
  classes,
  onDone,
}: {
  applicationId: string;
  mode: CompleteMode;
  readiness: FinalizationReadiness;
  classes: IssuanceClassFact[];
  onDone: () => void;
}) => {
  const complete = useCompleteApplication(applicationId);
  const evidence = useEvidenceForm(classes);
  const [notes, setNotes] = useState("");
  const [waiverReason, setWaiverReason] = useState("");
  const [waiverError, setWaiverError] = useState<string>();
  const outstanding = readiness.financialSettlement.outstanding;
  const busy = complete.isPending;

  const submit = () => {
    let evidenceBody;
    if (mode === "record") {
      evidenceBody = evidence.build();
      if (!evidenceBody) return;
    }
    if (mode === "waive") {
      const value = waiverReason.trim();
      const issue = !value ? "Explain why the balance is waived" : value.length > ISSUANCE_LIMITS.waiverReason ? "Up to 500 characters" : undefined;
      setWaiverError(issue);
      if (issue) return;
    }
    const input = completeInput({ mode, readiness, notes, waiverReason, evidence: evidenceBody });
    complete.mutate(
      { input, copy: mode === "record" ? evidence.copy : null, fileId: evidence.fileId, onUploaded: evidence.setFileId },
      {
        onSuccess: (response) => {
          toast.success(`${response.application.applicationNumber} completed`);
          onDone();
        },
        onError: (e) => {
          const code = getApiErrorCode(e);
          if (mode === "record" && evidence.fieldError(e)) return;
          if (code === "APPLICATION_FINANCIAL_CLOSURE_REASON_REQUIRED") {
            setWaiverError(getApiErrorMessage(e) ?? undefined);
            return;
          }
          if (code === "LICENCE_ISSUANCE_VOIDED") evidence.newRequestId();
          else if (isGloballyHandledError(e)) onDone();
          // The position changed (money, appointments, the record): the panel reloads and shows what's next.
          else if (code && ISSUANCE_STALE_CODES.has(code)) {
            toast.error(getApiErrorMessage(e));
            onDone();
          }
        },
      },
    );
  };

  return (
    <>
      {mode === "record" && (
        <>
          <EvidenceFields
            idPrefix="li-complete"
            form={evidence.form}
            classes={evidence.covered}
            issues={evidence.issues}
            disabled={busy}
            confirm
            onChange={evidence.change}
          />
          <CopyPicker
            copy={evidence.copy}
            error={evidence.copyError}
            disabled={busy}
            label="Attach a scan of the endorsement (optional)"
            onChange={evidence.pick}
            onError={evidence.setCopyError}
          />
        </>
      )}
      {mode === "waive" && (
        <div className="grid gap-2 rounded-lg border p-3">
          <p className="text-sm font-medium">
            {outstanding ? `${formatLKR(outstanding)} is still owed` : "A balance is still owed"}
          </p>
          <p className="text-muted-foreground text-xs">
            The school won&apos;t collect it. It&apos;s recorded as a waiver for the whole amount, then the application is
            completed.
          </p>
          <Label htmlFor="li-waive-reason">Why is it waived?</Label>
          <Textarea
            id="li-waive-reason"
            rows={2}
            maxLength={ISSUANCE_LIMITS.waiverReason}
            placeholder="e.g. Goodwill discount"
            value={waiverReason}
            disabled={busy}
            onChange={(e) => setWaiverReason(e.target.value)}
            {...errorProps("li-waive-reason-error", waiverError)}
          />
          <FieldError id="li-waive-reason-error" message={waiverError} />
        </div>
      )}
      <div className="grid gap-1.5">
        <Label htmlFor="li-complete-notes">Notes (optional)</Label>
        <Textarea
          id="li-complete-notes"
          rows={2}
          maxLength={ISSUANCE_LIMITS.completeNotes}
          placeholder="e.g. Licence handed over"
          value={notes}
          disabled={busy}
          onChange={(e) => setNotes(e.target.value)}
        />
      </div>
      <p className="text-muted-foreground text-xs">
        The application becomes read-only. Classes, tests and permits aren&apos;t changed by completing.
      </p>
      <FormErrorAlert
        error={
          isFieldCode(getApiErrorCode(complete.error)) ||
          getApiErrorCode(complete.error) === "APPLICATION_FINANCIAL_CLOSURE_REASON_REQUIRED"
            ? null
            : complete.error
        }
      />
      <DialogFooter>
        <Button variant="outline" onClick={onDone} disabled={busy}>
          Cancel
        </Button>
        <Button onClick={submit} disabled={busy}>
          {busy && <Loader2Icon className="animate-spin" />}
          {complete.step === "uploading"
            ? "Uploading copy…"
            : mode === "waive"
              ? "Waive and complete"
              : mode === "record"
                ? "Record and complete"
                : "Complete application"}
        </Button>
      </DialogFooter>
    </>
  );
};

export const CompleteApplicationDialog = ({
  applicationId,
  mode,
  readiness,
  classes,
  onOpenChange,
}: {
  applicationId: string;
  /** Null while closed. */
  mode: CompleteMode | null;
  readiness: FinalizationReadiness;
  /** The class facts (for record & complete). */
  classes: IssuanceClassFact[];
  onOpenChange: (open: boolean) => void;
}) => (
  <Dialog open={mode !== null} onOpenChange={onOpenChange}>
    <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
      <DialogHeader>
        <DialogTitle>{mode ? TITLES[mode] : ""}</DialogTitle>
        <DialogDescription>
          {mode === "record"
            ? "Records the DMT endorsement and completes the application together, or neither."
            : "Completes the application. It can't be reopened."}
        </DialogDescription>
      </DialogHeader>
      {mode && (
        <CompleteBody
          key={mode}
          applicationId={applicationId}
          mode={mode}
          readiness={readiness}
          classes={classes}
          onDone={() => onOpenChange(false)}
        />
      )}
    </DialogContent>
  </Dialog>
);
