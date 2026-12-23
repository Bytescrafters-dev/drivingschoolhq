"use client";

import { useRef, useState } from "react";
import { Controller, useForm, type Resolver } from "react-hook-form";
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
import { useEligibleTrainers } from "@/hooks/theory-training/useTheoryTraining";
import {
  useCreateTheorySession,
  useUpdateTheorySession,
} from "@/hooks/theory-training/useTheoryMutations";
import {
  getApiErrorCode,
  getApiErrorMessage,
  isGloballyHandledError,
} from "@/lib/api/error-messages";
import { toDateTimeLocal } from "@/lib/dates";
import {
  conflictNames,
  defaultSessionTimes,
  formatSessionTime,
  sessionFormIssues,
  sessionInput,
  sessionPatch,
  type SessionForm,
} from "@/lib/theory-training";
import { THEORY_LANGUAGES, THEORY_LANGUAGE_LABELS } from "@/shared/constants/theory-training";
import type { WarningAcknowledgement } from "@/lib/training-warnings";
import type { SessionInput, SessionPatch, TheoryLanguage, TheorySessionDetail } from "@/types/theory-training";
import { AcknowledgeDialog } from "./confirm-dialog";

const NONE = "__none__";

const toForm = (s: TheorySessionDetail | null): SessionForm => {
  if (!s) {
    const { start, end } = defaultSessionTimes(new Date());
    return {
      title: "",
      start: toDateTimeLocal(start),
      end: toDateTimeLocal(end),
      trainerId: "",
      capacity: "",
      language: "",
      location: "",
      notes: "",
    };
  }
  return {
    title: s.title ?? "",
    start: toDateTimeLocal(new Date(s.scheduledStartAt)),
    end: toDateTimeLocal(new Date(s.scheduledEndAt)),
    trainerId: s.trainer?.id ?? "",
    capacity: s.capacity ? String(s.capacity) : "",
    language: s.language ?? "",
    location: s.location ?? "",
    notes: s.notes ?? "",
  };
};

const resolverFor = (isNew: boolean): Resolver<SessionForm> =>
  zodResolver(
    z.custom<SessionForm>().superRefine((value, ctx) => {
      for (const issue of sessionFormIssues(value, { now: new Date(), isNew })) {
        ctx.addIssue({ code: "custom", path: [issue.field], message: issue.message });
      }
    }),
  ) as unknown as Resolver<SessionForm>;

// Field-level backend errors.
const FIELD_ERRORS: Record<string, keyof SessionForm> = {
  SESSION_START_IN_PAST: "start",
  SESSION_TIMES_INVALID: "end",
  TRAINER_NOT_ELIGIBLE: "trainerId",
};

const SessionFormBody = ({
  session,
  branchId,
  onDone,
}: {
  /** null = create (in `branchId`, else the working branch). */
  session: TheorySessionDetail | null;
  branchId?: string;
  onDone: (created?: TheorySessionDetail) => void;
}) => {
  const isNew = !session;
  const create = useCreateTheorySession(branchId);
  const update = useUpdateTheorySession(session?.id ?? "");
  const mutation = isNew ? create : update;
  const trainers = useEligibleTrainers(isNew, branchId);
  const [defaults] = useState(() => toForm(session));
  const form = useForm<SessionForm>({ resolver: resolverFor(isNew), defaultValues: defaults });
  const { errors } = form.formState;
  const [alert, setAlert] = useState<string | null>(null);
  // Lowering capacity below the bookings: confirm, then resend with the flag.
  const [belowEnrolment, setBelowEnrolment] = useState<SessionPatch | null>(null);
  const pending = mutation.isPending;

  const onError = (e: unknown) => {
    if (isGloballyHandledError(e)) {
      onDone();
      return;
    }
    const code = getApiErrorCode(e) ?? "";
    if (code === "SESSION_NOT_SCHEDULED" || code === "THEORY_SESSION_NOT_FOUND" || code === "BRANCH_CLOSED") {
      toast.error(getApiErrorMessage(e));
      onDone();
      return;
    }
    const field = FIELD_ERRORS[code];
    if (field) {
      form.setError(field, { message: getApiErrorMessage(e) ?? undefined });
      return;
    }
    if (code === "TRAINER_SCHEDULE_CONFLICT" || code === "APPLICATION_SCHEDULE_CONFLICT") {
      const names = conflictNames((e as { details?: unknown }).details, session?.participants ?? []);
      setAlert(
        `${getApiErrorMessage(e)}${names.length ? ` (${names.join(", ")})` : ""} Nothing was changed: choose another time.`,
      );
      return;
    }
    setAlert(getApiErrorMessage(e));
  };

  // An overlap with practical training: resend the same request, acknowledged.
  const warnings = useTrainingWarnings();
  const resend = useRef<((answer: WarningAcknowledgement) => void) | null>(null);

  const sendPatch = (patch: SessionPatch) => {
    resend.current = (answer) => sendPatch({ ...patch, acknowledgement: answer });
    update.mutate(patch, {
      onSuccess: () => {
        setBelowEnrolment(null);
        warnings.clear();
        toast.success("Session updated");
        onDone();
      },
      onError: (e) => {
        if (warnings.capture(e)) return;
        if (getApiErrorCode(e) === "SESSION_CAPACITY_BELOW_ENROLMENT" && !patch.acknowledgeCapacityBelowEnrolment) {
          setBelowEnrolment(patch);
          return;
        }
        setBelowEnrolment(null);
        onError(e);
      },
    });
  };

  const sendCreate = (input: SessionInput) => {
    resend.current = (answer) => sendCreate({ ...input, acknowledgement: answer });
    create.mutate(input, {
      onSuccess: (detail) => {
        warnings.clear();
        toast.success(`Session created: ${formatSessionTime(detail.scheduledStartAt, detail.scheduledEndAt)}`);
        onDone(detail);
      },
      onError: (e) => {
        if (warnings.capture(e)) return;
        onError(e);
      },
    });
  };

  const submit = form.handleSubmit((values) => {
    setAlert(null);
    if (isNew) {
      sendCreate(sessionInput(values));
      return;
    }
    const patch = sessionPatch(defaults, values);
    if (Object.keys(patch).length === 0) {
      onDone();
      return;
    }
    sendPatch(patch);
  });

  const textInput = (name: "title" | "location", label: string, placeholder: string) => (
    <div className="grid gap-2">
      <Label htmlFor={`session-${name}`}>{label}</Label>
      <Input
        id={`session-${name}`}
        placeholder={placeholder}
        maxLength={200}
        disabled={pending}
        {...form.register(name)}
      />
    </div>
  );

  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      {textInput("title", "Title (optional)", "e.g. Road signs and rules")}
      <div className="grid gap-4 sm:grid-cols-2">
        {(["start", "end"] as const).map((name) => (
          <div key={name} className="grid gap-2">
            <Label htmlFor={`session-${name}`}>{name === "start" ? "Starts" : "Ends"}</Label>
            <Input
              id={`session-${name}`}
              type="datetime-local"
              disabled={pending}
              {...errorProps(`session-${name}-error`, errors[name]?.message)}
              {...form.register(name)}
            />
            <FieldError id={`session-${name}-error`} message={errors[name]?.message} />
          </div>
        ))}
      </div>
      {isNew && (
        <Controller
          control={form.control}
          name="trainerId"
          render={({ field }) => (
            <div className="grid gap-2">
              <Label htmlFor="session-trainer">Trainer (optional)</Label>
              <Select
                value={field.value || NONE}
                onValueChange={(v) => field.onChange(v === NONE ? "" : v)}
                disabled={pending || trainers.isPending}
              >
                <SelectTrigger
                  id="session-trainer"
                  className="w-full"
                  {...errorProps("session-trainer-error", errors.trainerId?.message)}
                >
                  <SelectValue placeholder={trainers.isPending ? "Loading…" : "No trainer yet"} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>No trainer yet</SelectItem>
                  {(trainers.data ?? []).map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.fullName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FieldError id="session-trainer-error" message={errors.trainerId?.message} />
              <p className="text-muted-foreground text-xs">
                Applicants can be booked without a trainer. Only the trainer can start the class.
              </p>
            </div>
          )}
        />
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="session-capacity">Capacity (optional)</Label>
          <Input
            id="session-capacity"
            inputMode="numeric"
            placeholder="e.g. 20"
            disabled={pending}
            {...errorProps("session-capacity-error", errors.capacity?.message)}
            {...form.register("capacity")}
          />
          <FieldError id="session-capacity-error" message={errors.capacity?.message} />
        </div>
        <Controller
          control={form.control}
          name="language"
          render={({ field }) => (
            <div className="grid gap-2">
              <Label htmlFor="session-language">Language (optional)</Label>
              <Select
                value={field.value || NONE}
                onValueChange={(v) => field.onChange(v === NONE ? "" : (v as TheoryLanguage))}
                disabled={pending}
              >
                <SelectTrigger id="session-language" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Not set</SelectItem>
                  {THEORY_LANGUAGES.map((l) => (
                    <SelectItem key={l} value={l}>
                      {THEORY_LANGUAGE_LABELS[l]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
        />
      </div>
      {textInput("location", "Location (optional)", "e.g. Classroom 2")}
      <div className="grid gap-2">
        <Label htmlFor="session-notes">Notes (optional)</Label>
        <Textarea id="session-notes" rows={2} maxLength={2000} disabled={pending} {...form.register("notes")} />
      </div>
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

      <AcknowledgeLowerCapacity
        open={Boolean(belowEnrolment)}
        pending={update.isPending}
        booked={session?.counts.enrolled ?? 0}
        onConfirm={() => belowEnrolment && sendPatch({ ...belowEnrolment, acknowledgeCapacityBelowEnrolment: true })}
        onCancel={() => setBelowEnrolment(null)}
      />
      <TrainingWarningsDialog
        state={warnings}
        pending={pending}
        confirmLabel={isNew ? "Create anyway" : "Save anyway"}
        onConfirm={(answer) => resend.current?.(answer)}
      />
    </form>
  );
};

const AcknowledgeLowerCapacity = ({
  open,
  pending,
  booked,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  pending: boolean;
  booked: number;
  onConfirm: () => void;
  onCancel: () => void;
}) => (
  <AcknowledgeDialog
    open={open}
    title="Lower the capacity below the bookings?"
    description={`${booked} applicant${booked === 1 ? " is" : "s are"} already booked. Nobody is removed; the session just shows as over capacity.`}
    confirmLabel="Lower it anyway"
    pending={pending}
    onConfirm={onConfirm}
    onCancel={onCancel}
  />
);

/** Create (in the working branch, or `branch`) or edit a SCHEDULED session. */
export const SessionDialog = ({
  open,
  session,
  onOpenChange,
  onCreated,
  branch: forBranch,
}: {
  open: boolean;
  /** null = create. */
  session: TheorySessionDetail | null;
  onOpenChange: (open: boolean) => void;
  onCreated?: (session: TheorySessionDetail) => void;
  /** Create in this branch instead of the working branch. */
  branch?: { id: string; name: string };
}) => {
  const { branch: activeBranch } = useActiveBranch();
  const branch = forBranch ?? activeBranch;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{session ? "Edit session" : "Create a written test training session"}</DialogTitle>
          <DialogDescription>
            {session
              ? "Moving the time re-checks the trainer and every booked applicant for clashes."
              : `In ${branch?.name ?? "your branch"}. Book applicants once it's created.`}
          </DialogDescription>
        </DialogHeader>
        {open && (
          <SessionFormBody
            key={session?.id ?? "new"}
            session={session}
            branchId={forBranch?.id}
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
