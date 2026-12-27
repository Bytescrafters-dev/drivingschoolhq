"use client";

import { useState } from "react";
import { Loader2Icon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FormErrorAlert } from "@/components/common/form-feedback";
import { CopyPicker } from "@/components/learner-permits/copy-picker";
import type { PickedCopy } from "@/hooks/learner-permits/usePermitMutations";
import { useAttachIssuanceCopy, useRecordLicenceIssuance } from "@/hooks/licence-issuance/useIssuanceMutations";
import { useRequestId } from "@/hooks/use-request-id";
import { getApiErrorCode, getApiErrorMessage, isGloballyHandledError } from "@/lib/api/error-messages";
import { todayInColombo } from "@/lib/dates";
import {
  coveredClasses,
  emptyEvidence,
  evidenceInput,
  evidenceIssues,
  hasIssues,
  type EvidenceForm,
  type EvidenceIssues,
} from "@/lib/licence-issuance";
import type { IssuanceClassFact } from "@/types/licence-issuance";
import { DATE_FIELD_CODES, EvidenceFields } from "./evidence-fields";

/** Codes after which the form can't succeed as is: close and let the refreshed stage explain. */
export const CLOSE_ON_CODES = new Set([
  "ISSUANCE_ALREADY_CONFIRMED_REVIEW_REQUIRED",
  "INCOMPLETE_REQUIRED_PRACTICAL_TESTS",
  "ISSUANCE_CLASS_COVERAGE_MISMATCH",
  "LICENCE_ISSUANCE_CLASS_NOT_IN_APPLICATION",
  "LICENCE_ISSUANCE_SOURCE_INVALID",
  "LICENCE_ISSUANCE_NOT_APPLICABLE",
  "APPLICATION_NOT_ACTIVE",
  "APPLICATION_ALREADY_FINALIZED",
]);

/** Backend codes shown next to a field instead of in the alert. */
export const isFieldCode = (code: string | undefined) =>
  Boolean(code && (code in DATE_FIELD_CODES || code === "LICENCE_ISSUANCE_ENDORSEMENT_DATE_INVALID"));

/** The evidence form plus the optional copy (uploaded on save; kept for retries). */
export const useEvidenceForm = (classes: IssuanceClassFact[]) => {
  const [form, setForm] = useState<EvidenceForm>(() => emptyEvidence(todayInColombo()));
  const [issues, setIssues] = useState<EvidenceIssues>({});
  const [copy, setCopy] = useState<PickedCopy | null>(null);
  const [copyError, setCopyError] = useState<string | null>(null);
  const [fileId, setFileId] = useState<string | null>(null);
  const requestIdFor = useRequestId();
  const covered = coveredClasses(classes);
  return {
    form,
    issues,
    setIssues,
    copy,
    copyError,
    setCopyError,
    fileId,
    setFileId,
    covered,
    change: (patch: Partial<EvidenceForm>) => setForm((f) => ({ ...f, ...patch })),
    pick: (next: PickedCopy | null) => {
      setCopy(next);
      setFileId(null);
    },
    /** Validates; returns the input (with a request id per payload) or null. */
    build: () => {
      const found = evidenceIssues(form, classes, todayInColombo());
      setIssues(found);
      if (hasIssues(found)) return null;
      const draft = evidenceInput(form, classes, "");
      return { ...draft, requestId: requestIdFor(draft) };
    },
    newRequestId: () => requestIdFor.reset(),
    /** Puts backend date errors next to their field; true when handled. */
    fieldError: (error: unknown) => {
      const field = DATE_FIELD_CODES[getApiErrorCode(error) ?? ""];
      if (field) setIssues((i) => ({ ...i, [field]: getApiErrorMessage(error) ?? undefined }));
      if (getApiErrorCode(error) === "LICENCE_ISSUANCE_ENDORSEMENT_DATE_INVALID") {
        setIssues((i) => ({ ...i, endorsed: Object.fromEntries(covered.map((c) => [c.applicationVehicleClassId, "Check this date"])) }));
        return true;
      }
      return Boolean(field);
    },
  };
};

const RecordBody = ({
  applicationId,
  classes,
  onDone,
}: {
  applicationId: string;
  classes: IssuanceClassFact[];
  onDone: () => void;
}) => {
  const evidence = useEvidenceForm(classes);
  const record = useRecordLicenceIssuance(applicationId);
  const busy = record.isPending;

  const submit = () => {
    const input = evidence.build();
    if (!input) return;
    record.mutate(
      { input, copy: evidence.copy, fileId: evidence.fileId, onUploaded: evidence.setFileId },
      {
        onSuccess: () => {
          toast.success("DMT endorsement recorded");
          onDone();
        },
        onError: (e) => {
          const code = getApiErrorCode(e);
          if (evidence.fieldError(e)) return;
          // The earlier record with this request id was voided: the next try gets a new id.
          if (code === "LICENCE_ISSUANCE_VOIDED") evidence.newRequestId();
          else if (isGloballyHandledError(e)) onDone();
          else if (code && CLOSE_ON_CODES.has(code)) {
            toast.error(getApiErrorMessage(e));
            onDone();
          }
        },
      },
    );
  };

  const shownError = isFieldCode(getApiErrorCode(record.error)) ? null : record.error;
  return (
    <>
      <EvidenceFields
        idPrefix="li-record"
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
      <FormErrorAlert error={shownError} />
      <DialogFooter>
        <Button variant="outline" onClick={onDone} disabled={busy}>
          Cancel
        </Button>
        <Button onClick={submit} disabled={busy}>
          {busy && <Loader2Icon className="animate-spin" />}
          {record.step === "uploading" ? "Uploading copy…" : "Record endorsement"}
        </Button>
      </DialogFooter>
    </>
  );
};

export const RecordIssuanceDialog = ({
  applicationId,
  classes,
  open,
  onOpenChange,
}: {
  applicationId: string;
  classes: IssuanceClassFact[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
      <DialogHeader>
        <DialogTitle>Record DMT endorsement</DialogTitle>
        <DialogDescription>
          The endorsed learner permit is the temporary licence. Recording it doesn&apos;t complete the application.
        </DialogDescription>
      </DialogHeader>
      {open && <RecordBody applicationId={applicationId} classes={classes} onDone={() => onOpenChange(false)} />}
    </DialogContent>
  </Dialog>
);

const AttachBody = ({ applicationId, issuanceId, onDone }: { applicationId: string; issuanceId: string; onDone: () => void }) => {
  const attach = useAttachIssuanceCopy(applicationId, issuanceId);
  const [copy, setCopy] = useState<PickedCopy | null>(null);
  const [copyError, setCopyError] = useState<string | null>(null);
  const [fileId, setFileId] = useState<string | null>(null);
  const submit = () => {
    if (!copy) {
      setCopyError("Choose the file");
      return;
    }
    attach.mutate(
      { input: null, copy, fileId, onUploaded: setFileId },
      {
        onSuccess: () => {
          toast.success("Copy attached");
          onDone();
        },
        onError: (e) => {
          if (isGloballyHandledError(e)) onDone();
        },
      },
    );
  };
  return (
    <>
      <CopyPicker
        copy={copy}
        error={copyError}
        disabled={attach.isPending}
        label="Choose the scan"
        onChange={(next) => {
          setCopy(next);
          setFileId(null);
        }}
        onError={setCopyError}
      />
      <FormErrorAlert error={attach.error} />
      <DialogFooter>
        <Button variant="outline" onClick={onDone} disabled={attach.isPending}>
          Cancel
        </Button>
        <Button onClick={submit} disabled={attach.isPending}>
          {attach.isPending && <Loader2Icon className="animate-spin" />}
          {attach.step === "uploading" ? "Uploading…" : "Attach copy"}
        </Button>
      </DialogFooter>
    </>
  );
};

/** Attach or replace the scan; a replaced copy stays in the history. */
export const AttachIssuanceCopyDialog = ({
  applicationId,
  issuanceId,
  replacing,
  onOpenChange,
}: {
  applicationId: string;
  /** Null while closed. */
  issuanceId: string | null;
  replacing: boolean;
  onOpenChange: (open: boolean) => void;
}) => (
  <Dialog open={Boolean(issuanceId)} onOpenChange={onOpenChange}>
    <DialogContent className="sm:max-w-md">
      <DialogHeader>
        <DialogTitle>{replacing ? "Replace the copy" : "Attach a copy"}</DialogTitle>
        <DialogDescription>
          A scan of the endorsed learner permit.{replacing ? " The previous copy stays in the history." : ""}
        </DialogDescription>
      </DialogHeader>
      {issuanceId && <AttachBody applicationId={applicationId} issuanceId={issuanceId} onDone={() => onOpenChange(false)} />}
    </DialogContent>
  </Dialog>
);
