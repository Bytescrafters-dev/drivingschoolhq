"use client";

import { useRef, useState } from "react";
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
import { Textarea } from "@/components/ui/textarea";
import { FieldError, errorProps } from "@/components/common/field-error";
import { FormErrorAlert } from "@/components/common/form-feedback";
import { TrainingWarningsDialog, useTrainingWarnings } from "@/components/common/training-warnings-dialog";
import {
  useCancelPracticalSession,
  useSetSessionInstructor,
  useSetSessionVehicle,
} from "@/hooks/practical-training/usePracticalMutations";
import { getApiErrorCode, getApiErrorMessage, isGloballyHandledError } from "@/lib/api/error-messages";
import { resourceQueryOf, vehicleText } from "@/lib/practical-training";
import { isAcknowledgementError, type WarningAcknowledgement } from "@/lib/training-warnings";
import type { PracticalSessionDetail, SetInstructorInput, SetVehicleInput } from "@/types/practical-training";
import { InstructorPicker, VehiclePicker } from "./resource-pickers";

const CLOSING_CODES = new Set([
  "SESSION_NOT_SCHEDULED",
  "SESSION_REVISION_CONFLICT",
  "PRACTICAL_SESSION_NOT_FOUND",
  "BRANCH_CLOSED",
]);
const FIELD_CODES = new Set(["REASON_REQUIRED", "VALIDATION_FAILED"]);

/** true = handled by closing (the session reloads). */
export const closeOnStale = (error: unknown, onDone: () => void) => {
  if (isGloballyHandledError(error)) {
    onDone();
    return true;
  }
  if (CLOSING_CODES.has(getApiErrorCode(error) ?? "")) {
    toast.error(getApiErrorMessage(error));
    onDone();
    return true;
  }
  return false;
};

/** Shown in the form unless handled elsewhere (field, warnings, app-wide). */
const alertable = (error: unknown, fieldCodes: Set<string>) =>
  !error || fieldCodes.has(getApiErrorCode(error) ?? "") || isAcknowledgementError(error) || isGloballyHandledError(error)
    ? null
    : error;

const queryFor = (s: PracticalSessionDetail) =>
  resourceQueryOf(s.vehicleClass.code, s.scheduledStartAt, s.scheduledEndAt, s.id);

// ── Vehicle ────────────────────────────────────────────────────────────────

const VEHICLE_CODES = new Set([
  "VEHICLE_RESERVED_FOR_TRAINING",
  "VEHICLE_NOT_USABLE",
  "VEHICLE_NOT_IN_BRANCH",
  "VEHICLE_CLASS_MISMATCH",
  "VEHICLE_BOOKING_CONFLICT",
  "VEHICLE_RENTED_OUT",
  "VEHICLE_IN_USE",
  "VEHICLE_NOT_FOUND",
]);

const VehicleForm = ({ session, onDone }: { session: PracticalSessionDetail; onDone: () => void }) => {
  const set = useSetSessionVehicle(session.id);
  const [vehicleId, setVehicleId] = useState(session.vehicle?.id ?? "");
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<{ vehicle?: string; reason?: string }>({});
  const warnings = useTrainingWarnings();
  const resend = useRef<((answer: WarningAcknowledgement) => void) | null>(null);
  const replacing = Boolean(session.vehicle);

  const send = (input: SetVehicleInput) => {
    resend.current = (answer) => send({ ...input, acknowledgement: answer });
    set.mutate(input, {
      onSuccess: (detail) => {
        warnings.clear();
        toast.success(detail.vehicle ? `Vehicle: ${detail.vehicle.registrationNumber}` : "Vehicle removed");
        onDone();
      },
      onError: (e) => {
        if (warnings.capture(e) || closeOnStale(e, onDone)) return;
        const code = getApiErrorCode(e) ?? "";
        if (FIELD_CODES.has(code)) setErrors({ reason: getApiErrorMessage(e) ?? undefined });
        else if (VEHICLE_CODES.has(code)) setErrors({ vehicle: getApiErrorMessage(e) ?? undefined });
      },
    });
  };

  const submit = () => {
    const next: typeof errors = {};
    if (vehicleId === (session.vehicle?.id ?? "")) {
      next.vehicle = replacing ? "Choose a different vehicle, or no vehicle" : "Choose a vehicle";
    }
    if (replacing && !reason.trim()) next.reason = "Say why the vehicle is changing";
    setErrors(next);
    if (Object.keys(next).length) return;
    send({
      vehicleId: vehicleId || null,
      expectedRevision: session.revision,
      ...(reason.trim() ? { reason: reason.trim() } : {}),
    });
  };

  return (
    <div className="grid gap-4">
      <div className="grid gap-2">
        <Label htmlFor="sv-vehicle">Vehicle</Label>
        <VehiclePicker
          id="sv-vehicle"
          query={queryFor(session)}
          value={vehicleId}
          onChange={setVehicleId}
          disabled={set.isPending}
          branchId={session.branch.id}
          current={session.vehicle ? { id: session.vehicle.id, label: vehicleText(session.vehicle) } : null}
          noneLabel="No vehicle"
          describedBy={errors.vehicle ? "sv-vehicle-error" : undefined}
          invalid={Boolean(errors.vehicle)}
        />
        <FieldError id="sv-vehicle-error" message={errors.vehicle} />
      </div>
      {replacing && (
        <div className="grid gap-2">
          <Label htmlFor="sv-reason">Reason</Label>
          <Textarea
            id="sv-reason"
            rows={2}
            maxLength={500}
            placeholder="e.g. The car is in for service"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            disabled={set.isPending}
            {...errorProps("sv-reason-error", errors.reason)}
          />
          <FieldError id="sv-reason-error" message={errors.reason} />
        </div>
      )}
      {session.assignment && (
        <p className="text-muted-foreground text-xs">
          A different vehicle asks {session.assignment.instructor.fullName} to accept the session again.
        </p>
      )}
      <FormErrorAlert error={alertable(set.error, new Set([...FIELD_CODES, ...VEHICLE_CODES]))} />
      <DialogFooter>
        <Button variant="outline" onClick={onDone} disabled={set.isPending}>
          Cancel
        </Button>
        <Button onClick={submit} disabled={set.isPending}>
          {set.isPending && <Loader2Icon className="animate-spin" />}
          Save
        </Button>
      </DialogFooter>
      <TrainingWarningsDialog
        state={warnings}
        pending={set.isPending}
        onConfirm={(answer) => resend.current?.(answer)}
      />
    </div>
  );
};

export const VehicleDialog = ({
  session,
  open,
  onOpenChange,
}: {
  session: PracticalSessionDetail;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="sm:max-w-md">
      <DialogHeader>
        <DialogTitle>{session.vehicle ? "Change vehicle" : "Assign a vehicle"}</DialogTitle>
        <DialogDescription>
          Vehicles of class {session.vehicleClass.code} that are free for the whole session.
        </DialogDescription>
      </DialogHeader>
      {open && <VehicleForm session={session} onDone={() => onOpenChange(false)} />}
    </DialogContent>
  </Dialog>
);

// ── Instructor ─────────────────────────────────────────────────────────────

const INSTRUCTOR_CODES = new Set([
  "INSTRUCTOR_NOT_IN_BRANCH",
  "INSTRUCTOR_NOT_QUALIFIED",
  "INSTRUCTOR_NOT_ASSIGNABLE",
  "INSTRUCTOR_NOT_FOUND",
]);

const InstructorForm = ({ session, onDone }: { session: PracticalSessionDetail; onDone: () => void }) => {
  const set = useSetSessionInstructor(session.id);
  const current = session.assignment;
  const [instructorId, setInstructorId] = useState(current?.instructorProfileId ?? "");
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<{ instructor?: string; reason?: string }>({});
  const warnings = useTrainingWarnings();
  const resend = useRef<((answer: WarningAcknowledgement) => void) | null>(null);
  const replacing = Boolean(current);
  // Sending the same instructor again after a decline or withdrawal offers it again.
  const answeredNo = current?.status === "DECLINED" || current?.status === "WITHDRAWN";
  const same = instructorId === (current?.instructorProfileId ?? "");

  const send = (input: SetInstructorInput) => {
    resend.current = (answer) => send({ ...input, acknowledgement: answer });
    set.mutate(input, {
      onSuccess: (detail) => {
        warnings.clear();
        toast.success(
          detail.assignment ? `Offered to ${detail.assignment.instructor.fullName}` : "Instructor removed",
        );
        onDone();
      },
      onError: (e) => {
        if (warnings.capture(e) || closeOnStale(e, onDone)) return;
        const code = getApiErrorCode(e) ?? "";
        if (FIELD_CODES.has(code)) setErrors({ reason: getApiErrorMessage(e) ?? undefined });
        else if (INSTRUCTOR_CODES.has(code)) setErrors({ instructor: getApiErrorMessage(e) ?? undefined });
      },
    });
  };

  const submit = () => {
    const next: typeof errors = {};
    if (same && !(answeredNo && instructorId)) {
      next.instructor = replacing ? "Choose a different instructor, or no instructor" : "Choose an instructor";
    }
    if (replacing && !reason.trim()) next.reason = "Say why the instructor is changing";
    setErrors(next);
    if (Object.keys(next).length) return;
    send({
      instructorProfileId: instructorId || null,
      expectedRevision: session.revision,
      ...(reason.trim() ? { reason: reason.trim() } : {}),
      ...(instructorId && note.trim() ? { note: note.trim() } : {}),
    });
  };

  return (
    <div className="grid gap-4">
      <div className="grid gap-2">
        <Label htmlFor="si-instructor">Instructor</Label>
        <InstructorPicker
          id="si-instructor"
          query={queryFor(session)}
          value={instructorId}
          onChange={setInstructorId}
          disabled={set.isPending}
          branchId={session.branch.id}
          current={current ? { id: current.instructorProfileId, label: current.instructor.fullName } : null}
          noneLabel="No instructor"
          describedBy={errors.instructor ? "si-instructor-error" : undefined}
          invalid={Boolean(errors.instructor)}
        />
        <FieldError id="si-instructor-error" message={errors.instructor} />
        {answeredNo && same && instructorId && (
          <p className="text-muted-foreground text-xs">Saving offers the session to them again.</p>
        )}
      </div>
      {instructorId && (
        <div className="grid gap-2">
          <Label htmlFor="si-note">Note for the instructor (optional)</Label>
          <Input
            id="si-note"
            maxLength={500}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            disabled={set.isPending}
          />
        </div>
      )}
      {replacing && (
        <div className="grid gap-2">
          <Label htmlFor="si-reason">Reason</Label>
          <Textarea
            id="si-reason"
            rows={2}
            maxLength={500}
            placeholder="e.g. Declined: on leave that day"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            disabled={set.isPending}
            {...errorProps("si-reason-error", errors.reason)}
          />
          <FieldError id="si-reason-error" message={errors.reason} />
        </div>
      )}
      <FormErrorAlert error={alertable(set.error, new Set([...FIELD_CODES, ...INSTRUCTOR_CODES]))} />
      <DialogFooter>
        <Button variant="outline" onClick={onDone} disabled={set.isPending}>
          Cancel
        </Button>
        <Button onClick={submit} disabled={set.isPending}>
          {set.isPending && <Loader2Icon className="animate-spin" />}
          Save
        </Button>
      </DialogFooter>
      <TrainingWarningsDialog
        state={warnings}
        pending={set.isPending}
        confirmLabel="Offer anyway"
        onConfirm={(answer) => resend.current?.(answer)}
      />
    </div>
  );
};

export const InstructorDialog = ({
  session,
  open,
  onOpenChange,
}: {
  session: PracticalSessionDetail;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="sm:max-w-md">
      <DialogHeader>
        <DialogTitle>{session.assignment ? "Change instructor" : "Assign an instructor"}</DialogTitle>
        <DialogDescription>
          The instructor is asked to accept. Only they can start the session, run the driving and assess.
        </DialogDescription>
      </DialogHeader>
      {open && <InstructorForm session={session} onDone={() => onOpenChange(false)} />}
    </DialogContent>
  </Dialog>
);

// ── Cancel ─────────────────────────────────────────────────────────────────

const CancelForm = ({ session, onDone }: { session: PracticalSessionDetail; onDone: () => void }) => {
  const cancel = useCancelPracticalSession(session.id);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string>();
  const booked = session.counts.enrolled;

  const submit = () => {
    if (!reason.trim()) {
      setError("Give a reason");
      return;
    }
    setError(undefined);
    cancel.mutate(reason.trim(), {
      onSuccess: () => {
        toast.success("Session cancelled");
        onDone();
      },
      onError: (e) => {
        if (closeOnStale(e, onDone)) return;
        if (FIELD_CODES.has(getApiErrorCode(e) ?? "")) setError(getApiErrorMessage(e) ?? undefined);
      },
    });
  };

  return (
    <div className="grid gap-4">
      {booked > 0 && (
        <p className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
          {booked} booking{booked === 1 ? " is" : "s are"} cancelled with it. Their classes then show as needing a
          new booking.
        </p>
      )}
      <div className="grid gap-2">
        <Label htmlFor="sc-reason">Reason</Label>
        <Textarea
          id="sc-reason"
          rows={2}
          maxLength={500}
          placeholder="e.g. Heavy rain"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          disabled={cancel.isPending}
          {...errorProps("sc-reason-error", error)}
        />
        <FieldError id="sc-reason-error" message={error} />
      </div>
      <FormErrorAlert error={alertable(cancel.error, FIELD_CODES)} />
      <DialogFooter>
        <Button variant="outline" onClick={onDone} disabled={cancel.isPending}>
          Keep it
        </Button>
        <Button variant="destructive" onClick={submit} disabled={cancel.isPending}>
          {cancel.isPending && <Loader2Icon className="animate-spin" />}
          Cancel session
        </Button>
      </DialogFooter>
    </div>
  );
};

export const CancelSessionDialog = ({
  session,
  open,
  onOpenChange,
}: {
  session: PracticalSessionDetail;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="sm:max-w-md">
      <DialogHeader>
        <DialogTitle>Cancel this session?</DialogTitle>
        <DialogDescription>This can&apos;t be undone. The vehicle and instructor are freed.</DialogDescription>
      </DialogHeader>
      {open && <CancelForm session={session} onDone={() => onOpenChange(false)} />}
    </DialogContent>
  </Dialog>
);
