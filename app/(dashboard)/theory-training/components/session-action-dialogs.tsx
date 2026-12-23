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
import { FormErrorAlert } from "@/components/common/form-feedback";
import { TrainingWarningsDialog, useTrainingWarnings } from "@/components/common/training-warnings-dialog";
import { useEligibleTrainers } from "@/hooks/theory-training/useTheoryTraining";
import {
  useAssignTrainer,
  useCancelTheorySession,
} from "@/hooks/theory-training/useTheoryMutations";
import {
  getApiErrorCode,
  getApiErrorMessage,
  isGloballyHandledError,
} from "@/lib/api/error-messages";
import { isAcknowledgementError, type WarningAcknowledgement } from "@/lib/training-warnings";
import type { AssignTrainerInput, TheorySessionDetail } from "@/types/theory-training";

const NONE = "__none__";
const FIELD_CODES = new Set(["REASON_REQUIRED", "VALIDATION_FAILED"]);
// The session changed underneath (started, cancelled…): close; it reloads.
const CLOSING_CODES = new Set([
  "SESSION_NOT_SCHEDULED",
  "TRAINER_ASSIGNMENT_LOCKED",
  "THEORY_SESSION_NOT_FOUND",
  "BRANCH_CLOSED",
]);

/** true = handled by closing. */
const closeOn = (error: unknown, onDone: () => void) => {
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

// ── Trainer ────────────────────────────────────────────────────────────────

const TrainerForm = ({ session, onDone }: { session: TheorySessionDetail; onDone: () => void }) => {
  const assign = useAssignTrainer(session.id);
  // The session's own branch (it may not be the working branch).
  const trainers = useEligibleTrainers(true, session.branch.id);
  const [trainerId, setTrainerId] = useState(session.trainer?.id ?? NONE);
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<{ trainer?: string; reason?: string }>({});
  const replacing = Boolean(session.trainer);
  const chosen = trainerId === NONE ? null : trainerId;
  const unchanged = chosen === (session.trainer?.id ?? null);
  // The trainer has practical training then: resend the same request, acknowledged.
  const warnings = useTrainingWarnings();
  const resend = useRef<((answer: WarningAcknowledgement) => void) | null>(null);

  const submit = () => {
    const next: typeof errors = {};
    if (unchanged) next.trainer = replacing ? "Choose a different trainer, or no trainer" : "Choose a trainer";
    if (replacing && !reason.trim()) next.reason = "Say why the trainer is changing";
    setErrors(next);
    if (Object.keys(next).length) return;
    send({ trainerTenantUserId: chosen, ...(reason.trim() ? { reason: reason.trim() } : {}) });
  };

  const send = (input: AssignTrainerInput) =>
    assign.mutate(input, {
      onSuccess: (detail) => {
        warnings.clear();
        toast.success(detail.trainer ? `Trainer: ${detail.trainer.fullName}` : "Trainer removed");
        onDone();
      },
      onError: (e) => {
        if (warnings.capture(e)) {
          resend.current = (answer) => send({ ...input, acknowledgement: answer });
          return;
        }
        if (closeOn(e, onDone)) return;
        const code = getApiErrorCode(e) ?? "";
        if (FIELD_CODES.has(code)) setErrors({ reason: getApiErrorMessage(e) ?? undefined });
        else if (code === "TRAINER_NOT_ELIGIBLE" || code === "TRAINER_SCHEDULE_CONFLICT") {
          setErrors({ trainer: getApiErrorMessage(e) ?? undefined });
          void trainers.refetch();
        }
      },
    });
  const fieldError = (code: string) => FIELD_CODES.has(code) || code === "TRAINER_NOT_ELIGIBLE" || code === "TRAINER_SCHEDULE_CONFLICT";

  return (
    <div className="grid gap-4">
      <div className="grid gap-2">
        <Label htmlFor="assign-trainer">Trainer</Label>
        <Select value={trainerId} onValueChange={setTrainerId} disabled={assign.isPending || trainers.isPending}>
          <SelectTrigger id="assign-trainer" className="w-full" {...errorProps("assign-trainer-error", errors.trainer)}>
            <SelectValue placeholder={trainers.isPending ? "Loading…" : "Choose a trainer"} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={NONE}>No trainer</SelectItem>
            {/* Keep the current trainer listed even if no longer eligible. */}
            {session.trainer && !(trainers.data ?? []).some((t) => t.id === session.trainer?.id) && (
              <SelectItem value={session.trainer.id}>{session.trainer.fullName} (current)</SelectItem>
            )}
            {(trainers.data ?? []).map((t) => (
              <SelectItem key={t.id} value={t.id}>
                {t.fullName}
                {t.id === session.trainer?.id ? " (current)" : ""}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <FieldError id="assign-trainer-error" message={errors.trainer} />
        {trainers.isError && <p className="text-destructive text-xs">Couldn&apos;t load the trainers.</p>}
        <p className="text-muted-foreground text-xs">
          Staff allowed to train who can work in {session.branch.name}. Only the trainer can start and complete
          the class.
        </p>
      </div>
      {replacing && (
        <div className="grid gap-2">
          <Label htmlFor="assign-reason">Reason</Label>
          <Textarea
            id="assign-reason"
            rows={2}
            maxLength={1000}
            placeholder="e.g. Nimal is on leave that day"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            disabled={assign.isPending}
            {...errorProps("assign-reason-error", errors.reason)}
          />
          <FieldError id="assign-reason-error" message={errors.reason} />
        </div>
      )}
      <FormErrorAlert
        error={fieldError(getApiErrorCode(assign.error) ?? "") || isAcknowledgementError(assign.error) ? null : assign.error}
      />
      <DialogFooter>
        <Button variant="outline" onClick={onDone} disabled={assign.isPending}>
          Cancel
        </Button>
        <Button onClick={submit} disabled={assign.isPending}>
          {assign.isPending && <Loader2Icon className="animate-spin" />}
          Save
        </Button>
      </DialogFooter>
      <TrainingWarningsDialog
        state={warnings}
        pending={assign.isPending}
        confirmLabel="Assign anyway"
        onConfirm={(answer) => resend.current?.(answer)}
      />
    </div>
  );
};

export const TrainerDialog = ({
  session,
  open,
  onOpenChange,
}: {
  session: TheorySessionDetail;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="sm:max-w-md">
      <DialogHeader>
        <DialogTitle>{session.trainer ? "Change trainer" : "Assign a trainer"}</DialogTitle>
        <DialogDescription>
          The trainer can only be changed before the session starts.
          {session.trainer && " Replacing or removing a trainer needs a reason."}
        </DialogDescription>
      </DialogHeader>
      {open && <TrainerForm session={session} onDone={() => onOpenChange(false)} />}
    </DialogContent>
  </Dialog>
);

// ── Cancel session ─────────────────────────────────────────────────────────

const CancelForm = ({ session, onDone }: { session: TheorySessionDetail; onDone: () => void }) => {
  const cancel = useCancelTheorySession(session.id);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string>();

  const submit = () => {
    const value = reason.trim();
    if (!value) {
      setError("Give a reason");
      return;
    }
    setError(undefined);
    cancel.mutate(value, {
      onSuccess: () => {
        toast.success("Session cancelled");
        onDone();
      },
      onError: (e) => {
        if (closeOn(e, onDone)) return;
        if (FIELD_CODES.has(getApiErrorCode(e) ?? "")) setError(getApiErrorMessage(e) ?? undefined);
      },
    });
  };

  return (
    <div className="grid gap-4">
      <div className="grid gap-2">
        <Label htmlFor="cancel-session-reason">Reason</Label>
        <Textarea
          id="cancel-session-reason"
          rows={2}
          maxLength={1000}
          autoFocus
          placeholder="e.g. Trainer unavailable; moved to Friday"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          disabled={cancel.isPending}
          {...errorProps("cancel-session-reason-error", error)}
        />
        <FieldError id="cancel-session-reason-error" message={error} />
      </div>
      <FormErrorAlert error={FIELD_CODES.has(getApiErrorCode(cancel.error) ?? "") ? null : cancel.error} />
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
  session: TheorySessionDetail;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) => {
  const outstanding = session.counts.pending;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Cancel this session?</DialogTitle>
          <DialogDescription>
            {outstanding > 0
              ? `Its ${outstanding} outstanding booking${outstanding === 1 ? " is" : "s are"} cancelled with the same reason. Those applicants then need booking into another session.`
              : "Nobody is booked into it. It stays in the list as cancelled."}
          </DialogDescription>
        </DialogHeader>
        {open && <CancelForm session={session} onDone={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  );
};
