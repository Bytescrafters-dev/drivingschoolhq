"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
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
import { FormErrorAlert, SubmitButton } from "@/components/common/form-feedback";
import { useUpdateApplication } from "@/hooks/licence-applications/useApplicationMutations";
import {
  getApiErrorCode,
  getApiErrorMessage,
  isGloballyHandledError,
} from "@/lib/api/error-messages";
import {
  existingLicenceToForm,
  existingLicenceToInput,
} from "@/lib/licence-applications";
import type { Application } from "@/types/licence-application";
import { draftFormSchema, type DraftFormValues } from "./draft-form-model";
import { ExistingLicenceFields } from "./existing-licence-fields";

// The draft changed meanwhile (no longer a DRAFT, gone, branch closed).
const CLOSING_CODES = new Set([
  "INVALID_APPLICATION_TRANSITION",
  "APPLICATION_NOT_FOUND",
  "BRANCH_CLOSED",
]);

const closeOnStale = (error: unknown, onDone: () => void) => {
  const code = getApiErrorCode(error);
  if (isGloballyHandledError(error)) onDone();
  else if (code && CLOSING_CODES.has(code)) {
    toast.error(getApiErrorMessage(error));
    onDone();
  }
};

const currentCodes = (application: Application) =>
  application.vehicleClasses
    .filter((c) => c.status !== "WITHDRAWN")
    .map((c) => c.vehicleClass.code);

// ── Existing licence ───────────────────────────────────────────────────────

const LicenceForm = ({
  application,
  onDone,
}: {
  application: Application;
  onDone: () => void;
}) => {
  const update = useUpdateApplication(application.id);
  const [initial] = useState(() => existingLicenceToForm(application.existingLicence));
  const form = useForm<DraftFormValues>({
    resolver: zodResolver(draftFormSchema),
    defaultValues: {
      // Not edited here; present so the shared schema validates.
      vehicleClassCodes: currentCodes(application),
      existingLicence: initial,
    },
  });

  const send = (existingLicence: ReturnType<typeof existingLicenceToInput>) =>
    update.mutate(
      { existingLicence },
      {
        onSuccess: () => {
          toast.success(existingLicence ? "Existing licence saved" : "Existing licence removed");
          onDone();
        },
        onError: (e) => closeOnStale(e, onDone),
      },
    );

  const onSubmit = form.handleSubmit((values) => {
    const next = existingLicenceToInput(values.existingLicence);
    const before = existingLicenceToInput(initial);
    if (JSON.stringify(next) === JSON.stringify(before)) {
      onDone();
      return;
    }
    // Nothing entered at all = remove the recorded licence.
    send(next);
  });

  return (
    <form onSubmit={onSubmit} className="grid gap-5" noValidate>
      <ExistingLicenceFields form={form} disabled={update.isPending} />
      <FormErrorAlert error={update.error} />
      <DialogFooter className="sm:justify-between">
        {application.existingLicence ? (
          <Button
            type="button"
            variant="ghost"
            className="text-destructive"
            disabled={update.isPending}
            onClick={() => send(null)}
          >
            Remove licence
          </Button>
        ) : (
          <span />
        )}
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={onDone} disabled={update.isPending}>
            Cancel
          </Button>
          <SubmitButton pending={update.isPending}>Save licence</SubmitButton>
        </div>
      </DialogFooter>
    </form>
  );
};

export const EditLicenceDialog = ({
  application,
  open,
  onOpenChange,
}: {
  application: Application;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
      <DialogHeader>
        <DialogTitle>Existing licence</DialogTitle>
        <DialogDescription>
          The licence the applicant holds now. Everything is optional.
        </DialogDescription>
      </DialogHeader>
      {open && (
        <LicenceForm key={application.id} application={application} onDone={() => onOpenChange(false)} />
      )}
    </DialogContent>
  </Dialog>
);
