"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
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
import { Textarea } from "@/components/ui/textarea";
import { FieldError, errorProps } from "@/components/common/field-error";
import { FormErrorAlert } from "@/components/common/form-feedback";
import {
  useCancelMedical,
  useMarkMedicalAttended,
  useScheduleMedical,
  useUpdateMedical,
} from "@/hooks/licence-applications/useApplicationMutations";
import {
  getApiErrorCode,
  getApiErrorMessage,
  isGloballyHandledError,
} from "@/lib/api/error-messages";
import { formatDateTime, toDateTimeLocal } from "@/lib/dates";
import { appointmentPatch } from "@/lib/licence-applications";
import type { MedicalAssessment } from "@/types/licence-application";

/** The record or application changed underneath: close (the details reload). */
export const MEDICAL_CLOSING_CODES = new Set([
  "MEDICAL_ASSESSMENT_NOT_FOUND",
  "MEDICAL_ASSESSMENT_NOT_EDITABLE",
  "MEDICAL_ASSESSMENT_NOT_SCHEDULED",
  "MEDICAL_ASSESSMENT_NOT_CANCELLABLE",
  "MEDICAL_RESULT_ALREADY_FINAL",
  "MEDICAL_RESULT_NOT_RECORDED",
  "MEDICAL_RESULT_ALREADY_CORRECTED",
  "VEHICLE_CLASS_NOT_ACTIVE",
  "APPLICATION_VEHICLE_CLASS_NOT_FOUND",
  "INVALID_APPLICATION_TRANSITION",
  "APPLICATION_NOT_FOUND",
  "BRANCH_CLOSED",
]);

/** true = handled (closed); false = show it in the form. */
export const closeOnStaleError = (error: unknown, onDone: () => void): boolean => {
  if (isGloballyHandledError(error)) {
    onDone();
    return true;
  }
  if (MEDICAL_CLOSING_CODES.has(getApiErrorCode(error) ?? "")) {
    toast.error(getApiErrorMessage(error));
    onDone();
    return true;
  }
  return false;
};

// ── Schedule / edit ────────────────────────────────────────────────────────

const appointmentSchema = z.object({
  scheduledAt: z
    .string()
    .min(1, "Enter the date and time")
    .refine((v) => !Number.isNaN(new Date(v).getTime()), "Enter a valid date and time"),
  appointmentReference: z.string().max(100, "Up to 100 characters"),
  provider: z.string().max(200, "Up to 200 characters"),
  location: z.string().max(200, "Up to 200 characters"),
  notes: z.string().max(2000, "Up to 2000 characters"),
});
type AppointmentValues = z.infer<typeof appointmentSchema>;

const toValues = (a: MedicalAssessment | null): AppointmentValues => ({
  scheduledAt: a?.appointment ? toDateTimeLocal(new Date(a.appointment.scheduledAt)) : "",
  appointmentReference: a?.appointment?.appointmentReference ?? "",
  provider: a ? (a.provider ?? "") : "NTMI",
  location: a?.location ?? "",
  notes: a?.notes ?? "",
});

const AppointmentForm = ({
  applicationId,
  assessment,
  onDone,
}: {
  applicationId: string;
  /** null = schedule a new appointment. */
  assessment: MedicalAssessment | null;
  onDone: () => void;
}) => {
  const schedule = useScheduleMedical(applicationId);
  const update = useUpdateMedical(applicationId);
  const mutation = assessment ? update : schedule;
  // One id per form: a retry after a lost response changes nothing.
  const [requestId] = useState(() => crypto.randomUUID());
  const defaults = toValues(assessment);
  const form = useForm<AppointmentValues>({ resolver: zodResolver(appointmentSchema), defaultValues: defaults });
  const { errors } = form.formState;
  const pending = mutation.isPending;

  const onError = (e: unknown) => {
    if (closeOnStaleError(e, onDone)) return;
    if (getApiErrorCode(e) === "MEDICAL_APPOINTMENT_TIME_REQUIRED") {
      form.setError("scheduledAt", { message: getApiErrorMessage(e) ?? undefined });
    }
  };

  const submit = form.handleSubmit((values) => {
    const iso = new Date(values.scheduledAt).toISOString();
    if (!assessment) {
      const text = (v: string) => (v.trim() ? v.trim() : undefined);
      schedule.mutate(
        {
          requestId,
          scheduledAt: iso,
          ...(text(values.appointmentReference) ? { appointmentReference: text(values.appointmentReference) } : {}),
          ...(text(values.provider) ? { provider: text(values.provider) } : {}),
          ...(text(values.location) ? { location: text(values.location) } : {}),
          ...(text(values.notes) ? { notes: text(values.notes) } : {}),
        },
        {
          onSuccess: () => {
            toast.success(`Medical appointment on ${formatDateTime(iso)}`);
            onDone();
          },
          onError,
        },
      );
      return;
    }
    const patch = appointmentPatch(
      {
        scheduledAt: defaults.scheduledAt,
        appointmentReference: assessment.appointment?.appointmentReference ?? null,
        provider: assessment.provider,
        location: assessment.location,
        notes: assessment.notes,
      },
      values,
    );
    if (patch.scheduledAt) patch.scheduledAt = iso;
    if (Object.keys(patch).length === 0) {
      onDone();
      return;
    }
    update.mutate(
      { assessmentId: assessment.id, patch },
      {
        onSuccess: () => {
          toast.success(patch.scheduledAt ? `Rescheduled to ${formatDateTime(iso)}` : "Appointment updated");
          onDone();
        },
        onError,
      },
    );
  });

  const field = (name: Exclude<keyof AppointmentValues, "scheduledAt" | "notes">, label: string, placeholder: string) => (
    <div className="grid gap-2">
      <Label htmlFor={`appt-${name}`}>{label}</Label>
      <Input
        id={`appt-${name}`}
        placeholder={placeholder}
        disabled={pending}
        {...errorProps(`appt-${name}-error`, errors[name]?.message)}
        {...form.register(name)}
      />
      <FieldError id={`appt-${name}-error`} message={errors[name]?.message} />
    </div>
  );

  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      <div className="grid gap-2">
        <Label htmlFor="appt-scheduledAt">Date and time</Label>
        <Input
          id="appt-scheduledAt"
          type="datetime-local"
          disabled={pending}
          {...errorProps("appt-scheduledAt-error", errors.scheduledAt?.message)}
          {...form.register("scheduledAt")}
        />
        <FieldError id="appt-scheduledAt-error" message={errors.scheduledAt?.message} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {field("provider", "Provider", "e.g. NTMI")}
        {field("appointmentReference", "Appointment reference (optional)", "e.g. NTMI-2291")}
      </div>
      {field("location", "Location (optional)", "e.g. NTMI Narahenpita")}
      <div className="grid gap-2">
        <Label htmlFor="appt-notes">Notes (optional)</Label>
        <Textarea
          id="appt-notes"
          rows={2}
          placeholder="Operational notes only, no medical details"
          disabled={pending}
          {...errorProps("appt-notes-error", errors.notes?.message)}
          {...form.register("notes")}
        />
        <FieldError id="appt-notes-error" message={errors.notes?.message} />
      </div>
      <FormErrorAlert
        error={getApiErrorCode(mutation.error) === "MEDICAL_APPOINTMENT_TIME_REQUIRED" ? null : mutation.error}
      />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone} disabled={pending}>
          Cancel
        </Button>
        <Button type="submit" disabled={pending}>
          {pending && <Loader2Icon className="animate-spin" />}
          {assessment ? "Save changes" : "Schedule"}
        </Button>
      </DialogFooter>
    </form>
  );
};

export const AppointmentDialog = ({
  applicationId,
  open,
  assessment,
  onOpenChange,
}: {
  applicationId: string;
  open: boolean;
  /** null = schedule; otherwise edit / reschedule this one. */
  assessment: MedicalAssessment | null;
  onOpenChange: (open: boolean) => void;
}) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>{assessment ? "Edit appointment" : "Schedule a medical appointment"}</DialogTitle>
        <DialogDescription>
          {assessment
            ? "A new time is recorded as a reschedule. To drop the appointment, cancel it."
            : "Record the appointment with the medical authority. The result is recorded afterwards."}
        </DialogDescription>
      </DialogHeader>
      {open && (
        <AppointmentForm
          key={assessment?.id ?? "new"}
          applicationId={applicationId}
          assessment={assessment}
          onDone={() => onOpenChange(false)}
        />
      )}
    </DialogContent>
  </Dialog>
);

// ── Mark attended ──────────────────────────────────────────────────────────

export const MarkAttendedDialog = ({
  applicationId,
  assessment,
  onOpenChange,
}: {
  applicationId: string;
  assessment: MedicalAssessment | null;
  onOpenChange: (open: boolean) => void;
}) => {
  const attend = useMarkMedicalAttended(applicationId);
  const close = () => onOpenChange(false);
  const confirm = () => {
    if (!assessment) return;
    attend.mutate(assessment.id, {
      onSuccess: () => {
        toast.success("Marked attended: awaiting the result");
        close();
      },
      onError: (e) => {
        if (!closeOnStaleError(e, close)) toast.error(getApiErrorMessage(e));
      },
    });
  };
  return (
    <AlertDialog open={Boolean(assessment)} onOpenChange={(o) => !attend.isPending && onOpenChange(o)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Mark the appointment attended?</AlertDialogTitle>
          <AlertDialogDescription>
            The applicant attended
            {assessment?.appointment && ` on ${formatDateTime(assessment.appointment.scheduledAt)}`}. It then
            shows as awaiting the result.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={attend.isPending}>Not yet</AlertDialogCancel>
          <Button onClick={confirm} disabled={attend.isPending}>
            {attend.isPending && <Loader2Icon className="animate-spin" />}
            Mark attended
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};

// ── Cancel ─────────────────────────────────────────────────────────────────

const CancelForm = ({
  applicationId,
  assessment,
  onDone,
}: {
  applicationId: string;
  assessment: MedicalAssessment;
  onDone: () => void;
}) => {
  const cancel = useCancelMedical(applicationId);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string>();
  const fieldCodes = ["REASON_REQUIRED", "VALIDATION_FAILED"];

  const submit = () => {
    const value = reason.trim();
    if (!value) {
      setError("Give a reason");
      return;
    }
    setError(undefined);
    cancel.mutate(
      { assessmentId: assessment.id, reason: value },
      {
        onSuccess: () => {
          toast.success("Medical appointment cancelled");
          onDone();
        },
        onError: (e) => {
          if (closeOnStaleError(e, onDone)) return;
          if (fieldCodes.includes(getApiErrorCode(e) ?? "")) setError(getApiErrorMessage(e) ?? undefined);
        },
      },
    );
  };

  return (
    <div className="grid gap-4">
      <div className="grid gap-2">
        <Label htmlFor="medical-cancel-reason">Reason</Label>
        <Textarea
          id="medical-cancel-reason"
          rows={2}
          maxLength={1000}
          autoFocus
          placeholder="e.g. Customer asked to change the date"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          disabled={cancel.isPending}
          {...errorProps("medical-cancel-reason-error", error)}
        />
        <FieldError id="medical-cancel-reason-error" message={error} />
      </div>
      <FormErrorAlert error={fieldCodes.includes(getApiErrorCode(cancel.error) ?? "") ? null : cancel.error} />
      <DialogFooter>
        <Button variant="outline" onClick={onDone} disabled={cancel.isPending}>
          Keep it
        </Button>
        <Button variant="destructive" onClick={submit} disabled={cancel.isPending}>
          {cancel.isPending && <Loader2Icon className="animate-spin" />}
          Cancel appointment
        </Button>
      </DialogFooter>
    </div>
  );
};

export const CancelMedicalDialog = ({
  applicationId,
  assessment,
  onOpenChange,
}: {
  applicationId: string;
  assessment: MedicalAssessment | null;
  onOpenChange: (open: boolean) => void;
}) => (
  <Dialog open={Boolean(assessment)} onOpenChange={onOpenChange}>
    <DialogContent className="sm:max-w-md">
      <DialogHeader>
        <DialogTitle>Cancel this medical appointment?</DialogTitle>
        <DialogDescription>It stays in the list as cancelled, with your reason.</DialogDescription>
      </DialogHeader>
      {assessment && (
        <CancelForm
          key={assessment.id}
          applicationId={applicationId}
          assessment={assessment}
          onDone={() => onOpenChange(false)}
        />
      )}
    </DialogContent>
  </Dialog>
);
