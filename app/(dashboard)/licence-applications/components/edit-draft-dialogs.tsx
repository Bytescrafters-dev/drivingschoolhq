"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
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
import { Skeleton } from "@/components/ui/skeleton";
import { FormErrorAlert, SubmitButton } from "@/components/common/form-feedback";
import { useBranchProfile } from "@/hooks/branches/useBranchProfile";
import { useUpdateApplication } from "@/hooks/licence-applications/useApplicationMutations";
import { ApiError } from "@/lib/api/client";
import {
  getApiErrorCode,
  getApiErrorMessage,
  isGloballyHandledError,
} from "@/lib/api/error-messages";
import {
  existingLicenceToForm,
  existingLicenceToInput,
  sameCodes,
} from "@/lib/licence-applications";
import type {
  Application,
  ApplicationConfiguration,
  ConfigVehicleClass,
} from "@/types/licence-application";
import { ClassChecklist } from "./class-checklist";
import { draftFormSchema, type DraftFormValues } from "./draft-form-model";
import { ExistingLicenceFields } from "./existing-licence-fields";

// The draft changed meanwhile (no longer a DRAFT, gone, branch closed).
const CLOSING_CODES = new Set([
  "INVALID_APPLICATION_TRANSITION",
  "APPLICATION_NOT_FOUND",
  "BRANCH_CLOSED",
]);

const CLASS_ERROR_CODES = new Set([
  "VEHICLE_CLASS_NOT_ALLOWED_FOR_APPLICATION_TYPE",
  "VEHICLE_CLASS_NOT_OFFERED_BY_BRANCH",
  "DUPLICATE_VEHICLE_CLASS",
  "VEHICLE_CLASS_REQUIRED",
]);

const closeOnStale = (error: unknown, onDone: () => void) => {
  const code = getApiErrorCode(error);
  if (isGloballyHandledError(error)) onDone();
  else if (code && CLOSING_CODES.has(code)) {
    toast.error(getApiErrorMessage(error));
    onDone();
  }
};

const errorClassCodes = (error: unknown): string[] => {
  const details = error instanceof ApiError ? (error.details as { vehicleClassCodes?: unknown }) : null;
  return Array.isArray(details?.vehicleClassCodes)
    ? details.vehicleClassCodes.filter((c): c is string => typeof c === "string")
    : [];
};

const currentCodes = (application: Application) =>
  application.vehicleClasses
    .filter((c) => c.status !== "CANCELLED")
    .map((c) => c.vehicleClass.code);

// ── Requested classes ──────────────────────────────────────────────────────

const ClassesForm = ({
  application,
  configuration,
  onDone,
}: {
  application: Application;
  configuration: ApplicationConfiguration;
  onDone: () => void;
}) => {
  const update = useUpdateApplication(application.id);
  // Newly added classes must be offered by the APPLICATION's branch.
  const profile = useBranchProfile(application.branch.id);
  const [initial] = useState(() => currentCodes(application));
  const [codes, setCodes] = useState<string[]>(initial);
  const [error, setError] = useState<string>();

  if (profile.isPending) return <Skeleton className="h-40 w-full" />;

  const offered = new Set((profile.data?.offeredVehicleClasses ?? []).map((c) => c.code));
  const classes: ConfigVehicleClass[] = configuration.vehicleClasses.map((c) => ({
    ...c,
    available: offered.has(c.code),
    unavailableReason: offered.has(c.code)
      ? null
      : profile.data?.currentLicence
        ? "VEHICLE_CLASS_NOT_OFFERED"
        : "BRANCH_PROFILE_INCOMPLETE",
  }));

  const save = () => {
    if (codes.length === 0) {
      setError("Choose at least one class");
      return;
    }
    if (sameCodes(codes, initial)) {
      onDone();
      return;
    }
    setError(undefined);
    update.mutate(
      { vehicleClassCodes: codes },
      {
        onSuccess: () => {
          toast.success("Classes updated");
          onDone();
        },
        onError: (e) => {
          const named = errorClassCodes(e);
          if (named.length || CLASS_ERROR_CODES.has(getApiErrorCode(e) ?? "")) {
            setError(`${getApiErrorMessage(e)}${named.length ? ` (${named.join(", ")})` : ""}`);
          } else {
            closeOnStale(e, onDone);
          }
        },
      },
    );
  };

  return (
    <>
      <ClassChecklist
        classes={classes}
        value={codes}
        onChange={setCodes}
        keepCodes={initial}
        error={error}
        disabled={update.isPending}
      />
      <FormErrorAlert error={error ? null : update.error} />
      <DialogFooter>
        <Button variant="outline" onClick={onDone} disabled={update.isPending}>
          Cancel
        </Button>
        <Button onClick={save} disabled={update.isPending}>
          {update.isPending && <Loader2Icon className="animate-spin" />}
          Save classes
        </Button>
      </DialogFooter>
    </>
  );
};

export const EditClassesDialog = ({
  application,
  configuration,
  open,
  onOpenChange,
}: {
  application: Application;
  configuration: ApplicationConfiguration;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>Requested classes</DialogTitle>
        <DialogDescription>
          Classes already on the draft stay valid. Newly added classes must be
          offered by {application.branch.name}.
        </DialogDescription>
      </DialogHeader>
      {open && (
        <ClassesForm
          key={application.id}
          application={application}
          configuration={configuration}
          onDone={() => onOpenChange(false)}
        />
      )}
    </DialogContent>
  </Dialog>
);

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
