"use client";

import { useRef, useState } from "react";
import { Controller, useForm, useWatch, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { FieldError, errorProps } from "@/components/common/field-error";
import { TrainingWarningsDialog, useTrainingWarnings } from "@/components/common/training-warnings-dialog";
import { useActiveBranch } from "@/components/branches/active-branch-provider";
import { useVehicleClasses } from "@/hooks/branches/useVehicleClasses";
import {
  useCreatePracticalSession,
  useUpdatePracticalSession,
} from "@/hooks/practical-training/usePracticalMutations";
import { getApiErrorCode, getApiErrorMessage, isGloballyHandledError } from "@/lib/api/error-messages";
import { toDateTimeLocal } from "@/lib/dates";
import {
  needsReacceptance,
  practicalFormIssues,
  practicalSessionInput,
  practicalSessionPatch,
  resourceQueryOf,
  type PracticalSessionForm,
} from "@/lib/practical-training";
import { defaultSessionTimes, formatSessionTime } from "@/lib/theory-training";
import type { WarningAcknowledgement } from "@/lib/training-warnings";
import type { PracticalSessionDetail, PracticalSessionInput, PracticalSessionPatch } from "@/types/practical-training";
import { InstructorPicker, VehiclePicker } from "./resource-pickers";

const toForm = (s: PracticalSessionDetail | null): PracticalSessionForm => {
  if (!s) {
    const { start, end } = defaultSessionTimes(new Date());
    return {
      vehicleClassCode: "",
      start: toDateTimeLocal(start),
      end: toDateTimeLocal(end),
      capacity: "",
      location: "",
      notes: "",
      vehicleId: "",
      instructorProfileId: "",
      instructorNote: "",
    };
  }
  return {
    vehicleClassCode: s.vehicleClass.code,
    start: toDateTimeLocal(new Date(s.scheduledStartAt)),
    end: toDateTimeLocal(new Date(s.scheduledEndAt)),
    capacity: s.capacity ? String(s.capacity) : "",
    location: s.location ?? "",
    notes: s.notes ?? "",
    vehicleId: "",
    instructorProfileId: "",
    instructorNote: "",
  };
};

const resolverFor = (isNew: boolean): Resolver<PracticalSessionForm> =>
  zodResolver(
    z.custom<PracticalSessionForm>().superRefine((value, ctx) => {
      for (const issue of practicalFormIssues(value, { now: new Date(), isNew })) {
        ctx.addIssue({ code: "custom", path: [issue.field], message: issue.message });
      }
    }),
  ) as unknown as Resolver<PracticalSessionForm>;

const FIELD_ERRORS: Record<string, keyof PracticalSessionForm> = {
  SESSION_START_IN_PAST: "start",
  SESSION_TIMES_INVALID: "end",
  SESSION_CLASS_LOCKED: "vehicleClassCode",
  VEHICLE_CLASS_NOT_OFFERED: "vehicleClassCode",
  VEHICLE_RESERVED_FOR_TRAINING: "vehicleId",
  VEHICLE_NOT_USABLE: "vehicleId",
  VEHICLE_NOT_IN_BRANCH: "vehicleId",
  VEHICLE_CLASS_MISMATCH: "vehicleId",
  VEHICLE_BOOKING_CONFLICT: "vehicleId",
  VEHICLE_RENTED_OUT: "vehicleId",
  VEHICLE_IN_USE: "vehicleId",
  INSTRUCTOR_NOT_IN_BRANCH: "instructorProfileId",
  INSTRUCTOR_NOT_QUALIFIED: "instructorProfileId",
  INSTRUCTOR_NOT_ASSIGNABLE: "instructorProfileId",
};

// The session moved on (started, cancelled, edited by someone else): close; it reloads.
const CLOSING_CODES = new Set([
  "SESSION_NOT_SCHEDULED",
  "SESSION_REVISION_CONFLICT",
  "PRACTICAL_SESSION_NOT_FOUND",
  "BRANCH_CLOSED",
]);

const SessionFormBody = ({
  session,
  onDone,
}: {
  /** null = create in the working branch. */
  session: PracticalSessionDetail | null;
  onDone: (created?: PracticalSessionDetail) => void;
}) => {
  const isNew = !session;
  const create = useCreatePracticalSession();
  const update = useUpdatePracticalSession(session?.id ?? "");
  const pending = isNew ? create.isPending : update.isPending;
  const classes = useVehicleClasses();
  const [defaults] = useState(() => toForm(session));
  const form = useForm<PracticalSessionForm>({ resolver: resolverFor(isNew), defaultValues: defaults });
  const { errors } = form.formState;
  const [alert, setAlert] = useState<string | null>(null);
  const warnings = useTrainingWarnings();
  const resend = useRef<((answer: WarningAcknowledgement) => void) | null>(null);
  const watched = useWatch({ control: form.control });
  const classLocked = Boolean(session && session.participants.length > 0);
  const query = isNew
    ? resourceQueryOf(watched.vehicleClassCode ?? "", watched.start ?? "", watched.end ?? "")
    : null;
  const preview = session ? practicalSessionPatch(defaults, { ...defaults, ...watched }, session.revision) : null;
  const reaccept = Boolean(session?.assignment) && needsReacceptance(preview);

  const onError = (e: unknown) => {
    if (warnings.capture(e)) return;
    if (isGloballyHandledError(e)) {
      onDone();
      return;
    }
    const code = getApiErrorCode(e) ?? "";
    if (CLOSING_CODES.has(code)) {
      toast.error(getApiErrorMessage(e));
      onDone();
      return;
    }
    const field = FIELD_ERRORS[code];
    if (field) {
      form.setError(field, { message: getApiErrorMessage(e) ?? undefined });
      return;
    }
    setAlert(getApiErrorMessage(e));
  };

  const sendCreate = (input: PracticalSessionInput) => {
    resend.current = (answer) => sendCreate({ ...input, acknowledgement: answer });
    create.mutate(input, {
      onSuccess: (detail) => {
        warnings.clear();
        toast.success(`Session created: ${formatSessionTime(detail.scheduledStartAt, detail.scheduledEndAt)}`);
        onDone(detail);
      },
      onError,
    });
  };

  const sendPatch = (patch: PracticalSessionPatch) => {
    resend.current = (answer) => sendPatch({ ...patch, acknowledgement: answer });
    update.mutate(patch, {
      onSuccess: () => {
        warnings.clear();
        toast.success("Session updated");
        onDone();
      },
      onError,
    });
  };

  const submit = form.handleSubmit((values) => {
    setAlert(null);
    if (isNew) {
      sendCreate(practicalSessionInput(values));
      return;
    }
    const patch = practicalSessionPatch(defaults, values, session.revision);
    if (!patch) onDone();
    else sendPatch(patch);
  });

  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      <Controller
        control={form.control}
        name="vehicleClassCode"
        render={({ field }) => (
          <div className="grid gap-2">
            <Label htmlFor="ps-class">Class</Label>
            <Select
              value={field.value}
              onValueChange={(v) => {
                field.onChange(v);
                // A vehicle or instructor chosen for another class no longer fits.
                form.setValue("vehicleId", "");
                form.setValue("instructorProfileId", "");
              }}
              disabled={pending || classLocked || classes.isPending}
            >
              <SelectTrigger
                id="ps-class"
                className="w-full"
                {...errorProps("ps-class-error", errors.vehicleClassCode?.message)}
              >
                <SelectValue placeholder={classes.isPending ? "Loading…" : "Choose the class"} />
              </SelectTrigger>
              <SelectContent>
                {(classes.data ?? []).map((c) => (
                  <SelectItem key={c.code} value={c.code}>
                    {c.code} — {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FieldError id="ps-class-error" message={errors.vehicleClassCode?.message} />
            {classLocked && (
              <p className="text-muted-foreground text-xs">The class can&apos;t change once anyone is booked.</p>
            )}
          </div>
        )}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        {(["start", "end"] as const).map((name) => (
          <div key={name} className="grid gap-2">
            <Label htmlFor={`ps-${name}`}>{name === "start" ? "Starts" : "Ends"}</Label>
            <Input
              id={`ps-${name}`}
              type="datetime-local"
              disabled={pending}
              {...errorProps(`ps-${name}-error`, errors[name]?.message)}
              {...form.register(name)}
            />
            <FieldError id={`ps-${name}-error`} message={errors[name]?.message} />
          </div>
        ))}
      </div>

      {isNew && (
        <>
          <Controller
            control={form.control}
            name="vehicleId"
            render={({ field }) => (
              <div className="grid gap-2">
                <Label htmlFor="ps-vehicle">Vehicle (optional)</Label>
                <VehiclePicker
                  id="ps-vehicle"
                  query={query}
                  value={field.value}
                  onChange={field.onChange}
                  disabled={pending}
                  noneLabel="Assign later"
                  describedBy={errors.vehicleId ? "ps-vehicle-error" : undefined}
                  invalid={Boolean(errors.vehicleId)}
                />
                <FieldError id="ps-vehicle-error" message={errors.vehicleId?.message} />
              </div>
            )}
          />
          <Controller
            control={form.control}
            name="instructorProfileId"
            render={({ field }) => (
              <div className="grid gap-2">
                <Label htmlFor="ps-instructor">Instructor (optional)</Label>
                <InstructorPicker
                  id="ps-instructor"
                  query={query}
                  value={field.value}
                  onChange={field.onChange}
                  disabled={pending}
                  noneLabel="Assign later"
                  describedBy={errors.instructorProfileId ? "ps-instructor-error" : undefined}
                  invalid={Boolean(errors.instructorProfileId)}
                />
                <FieldError id="ps-instructor-error" message={errors.instructorProfileId?.message} />
                <p className="text-muted-foreground text-xs">
                  The instructor is asked to accept. Applicants can be booked once they have and a vehicle is set.
                </p>
              </div>
            )}
          />
          {watched.instructorProfileId && (
            <div className="grid gap-2">
              <Label htmlFor="ps-instructor-note">Note for the instructor (optional)</Label>
              <Input id="ps-instructor-note" maxLength={500} disabled={pending} {...form.register("instructorNote")} />
            </div>
          )}
        </>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="ps-capacity">Capacity (optional)</Label>
          <Input
            id="ps-capacity"
            inputMode="numeric"
            placeholder="e.g. 4"
            disabled={pending}
            {...errorProps("ps-capacity-error", errors.capacity?.message)}
            {...form.register("capacity")}
          />
          <FieldError id="ps-capacity-error" message={errors.capacity?.message} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="ps-location">Meeting place (optional)</Label>
          <Input
            id="ps-location"
            maxLength={200}
            placeholder="e.g. Branch yard"
            disabled={pending}
            {...form.register("location")}
          />
        </div>
      </div>
      <div className="grid gap-2">
        <Label htmlFor="ps-notes">Notes (optional)</Label>
        <Textarea id="ps-notes" rows={2} maxLength={1000} disabled={pending} {...form.register("notes")} />
      </div>
      {reaccept && (
        <p className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
          Changing the class, time or place asks {session?.assignment?.instructor.fullName ?? "the instructor"} to
          accept again. Bookings stay.
        </p>
      )}
      {alert && (
        <p role="alert" className="border-destructive/40 text-destructive rounded-md border p-3 text-sm">
          {alert}
        </p>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => onDone()} disabled={pending}>
          Cancel
        </Button>
        <Button type="submit" disabled={pending}>
          {pending && <Loader2Icon className="animate-spin" />}
          {isNew ? "Create session" : "Save changes"}
        </Button>
      </DialogFooter>
      <TrainingWarningsDialog
        state={warnings}
        pending={pending}
        confirmLabel={isNew ? "Create anyway" : "Save anyway"}
        onConfirm={(answer) => resend.current?.(answer)}
      />
    </form>
  );
};

/** Create (in the working branch) or edit a SCHEDULED practical session. */
export const PracticalSessionDialog = ({
  open,
  session,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  /** null = create. */
  session: PracticalSessionDetail | null;
  onOpenChange: (open: boolean) => void;
  onCreated?: (session: PracticalSessionDetail) => void;
}) => {
  const { branch } = useActiveBranch();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{session ? "Edit session" : "Plan a practical training session"}</DialogTitle>
          <DialogDescription>
            {session
              ? "Change the vehicle or instructor from the session page."
              : `In ${branch?.name ?? "your branch"}. One class, one vehicle, one instructor.`}
          </DialogDescription>
        </DialogHeader>
        {open && (
          <SessionFormBody
            key={session?.id ?? "new"}
            session={session}
            onDone={(created) => {
              onOpenChange(false);
              if (created) onCreated?.(created);
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
};
