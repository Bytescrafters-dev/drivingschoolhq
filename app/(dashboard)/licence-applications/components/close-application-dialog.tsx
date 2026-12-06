"use client";

import { useState } from "react";
import { Loader2Icon } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { FieldError, errorProps } from "@/components/common/field-error";
import { FormErrorAlert } from "@/components/common/form-feedback";
import {
  useAbandonApplication,
  useCancelApplication,
} from "@/hooks/licence-applications/useApplicationMutations";
import {
  getApiErrorCode,
  getApiErrorMessage,
  isGloballyHandledError,
} from "@/lib/api/error-messages";
import type { Application } from "@/types/licence-application";

export type CloseMode = "cancel" | "abandon";

const COPY: Record<CloseMode, { title: string; description: string; action: string; placeholder: string }> = {
  cancel: {
    title: "Cancel",
    description:
      "The application becomes read-only and the customer can open a new one. Nothing is deleted.",
    action: "Cancel application",
    placeholder: "e.g. Created by mistake",
  },
  abandon: {
    title: "Abandon",
    description:
      "Use this when the applicant stopped coming. The application becomes read-only and the customer can open a new one later.",
    action: "Abandon application",
    placeholder: "e.g. No contact for 6 months",
  },
};

const CloseBody = ({
  application,
  mode,
  onDone,
}: {
  application: Application;
  mode: CloseMode;
  onDone: () => void;
}) => {
  const cancel = useCancelApplication(application.id);
  const abandon = useAbandonApplication(application.id);
  const mutation = mode === "cancel" ? cancel : abandon;
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string>();
  const copy = COPY[mode];

  const submit = () => {
    const value = reason.trim();
    if (!value) {
      setError("Give a reason");
      return;
    }
    setError(undefined);
    mutation.mutate(value, {
      onSuccess: () => {
        toast.success(`${application.applicationNumber} ${mode === "cancel" ? "cancelled" : "abandoned"}`);
        onDone();
      },
      onError: (e) => {
        const code = getApiErrorCode(e);
        if (code === "REASON_REQUIRED") setError(getApiErrorMessage(e) ?? undefined);
        else if (isGloballyHandledError(e)) onDone();
        else if (code === "INVALID_APPLICATION_TRANSITION") {
          toast.error(getApiErrorMessage(e));
          onDone();
        }
      },
    });
  };

  return (
    <>
      <AlertDialogHeader>
        <AlertDialogTitle>
          {copy.title} {application.applicationNumber}?
        </AlertDialogTitle>
        <AlertDialogDescription>{copy.description}</AlertDialogDescription>
      </AlertDialogHeader>
      <div className="grid gap-2">
        <Label htmlFor="close-reason">Reason</Label>
        <Textarea
          id="close-reason"
          rows={2}
          maxLength={500}
          placeholder={copy.placeholder}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          {...errorProps("close-reason-error", error)}
        />
        <FieldError id="close-reason-error" message={error} />
      </div>
      <FormErrorAlert
        error={
          ["REASON_REQUIRED", "INVALID_APPLICATION_TRANSITION"].includes(
            getApiErrorCode(mutation.error) ?? "",
          )
            ? null
            : mutation.error
        }
      />
      <AlertDialogFooter>
        <AlertDialogCancel disabled={mutation.isPending}>Keep it</AlertDialogCancel>
        <Button variant="destructive" onClick={submit} disabled={mutation.isPending}>
          {mutation.isPending && <Loader2Icon className="animate-spin" />}
          {copy.action}
        </Button>
      </AlertDialogFooter>
    </>
  );
};

export const CloseApplicationDialog = ({
  application,
  mode,
  onOpenChange,
}: {
  application: Application;
  /** Null while closed. */
  mode: CloseMode | null;
  onOpenChange: (open: boolean) => void;
}) => (
  <AlertDialog open={mode !== null} onOpenChange={onOpenChange}>
    <AlertDialogContent>
      {mode && (
        <CloseBody
          key={`${application.id}-${mode}`}
          application={application}
          mode={mode}
          onDone={() => onOpenChange(false)}
        />
      )}
    </AlertDialogContent>
  </AlertDialog>
);
