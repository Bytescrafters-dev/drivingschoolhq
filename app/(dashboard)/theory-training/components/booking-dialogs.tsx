"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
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
import { Textarea } from "@/components/ui/textarea";
import { FieldError, errorProps } from "@/components/common/field-error";
import { FormErrorAlert } from "@/components/common/form-feedback";
import { TrainingWarningsDialog, useTrainingWarnings } from "@/components/common/training-warnings-dialog";
import {
  useCancelParticipant,
  useEnrolInto,
  useRescheduleParticipant,
} from "@/hooks/theory-training/useTheoryMutations";
import {
  getApiErrorCode,
  getApiErrorMessage,
  isGloballyHandledError,
} from "@/lib/api/error-messages";
import { capacityWarning, formatSessionTime, theoryAckFields, type TheoryAck } from "@/lib/theory-training";
import { isAcknowledgementError } from "@/lib/training-warnings";
import { theorySessionDetail } from "@/shared/constants/pageUrls";
import type { FollowUpApplication, Participant, TheorySession } from "@/types/theory-training";
import { AcknowledgeDialog } from "./confirm-dialog";
import { SessionPicker } from "./session-picker";

const FIELD_CODES = new Set(["REASON_REQUIRED", "VALIDATION_FAILED"]);
const isField = (error: unknown) => FIELD_CODES.has(getApiErrorCode(error) ?? "");
const isCapacity = (error: unknown) => getApiErrorCode(error) === "SESSION_CAPACITY_EXCEEDED";

/** Shown in the form unless it's a field error, the capacity prompt or handled app-wide. */
const alertable = (error: unknown) =>
  !error || isField(error) || isCapacity(error) || isAcknowledgementError(error) || isGloballyHandledError(error)
    ? null
    : error;

// ── Cancel a booking ───────────────────────────────────────────────────────

const CancelBookingForm = ({ participant, onDone }: { participant: Participant; onDone: () => void }) => {
  const cancel = useCancelParticipant();
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string>();

  const submit = () => {
    const value = reason.trim();
    if (!value) {
      setError("Give a reason");
      return;
    }
    setError(undefined);
    cancel.mutate(
      { participantId: participant.id, reason: value },
      {
        onSuccess: () => {
          toast.success(`Booking cancelled: ${participant.application.applicationNumber}`);
          onDone();
        },
        onError: (e) => {
          if (isGloballyHandledError(e)) onDone();
          else if (isField(e)) setError(getApiErrorMessage(e) ?? undefined);
        },
      },
    );
  };

  return (
    <div className="grid gap-4">
      <div className="grid gap-2">
        <Label htmlFor="cancel-booking-reason">Reason</Label>
        <Textarea
          id="cancel-booking-reason"
          rows={2}
          maxLength={1000}
          autoFocus
          placeholder="e.g. Applicant can't come that day"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          disabled={cancel.isPending}
          {...errorProps("cancel-booking-reason-error", error)}
        />
        <FieldError id="cancel-booking-reason-error" message={error} />
      </div>
      <FormErrorAlert error={alertable(cancel.error)} />
      <DialogFooter>
        <Button variant="outline" onClick={onDone} disabled={cancel.isPending}>
          Keep it
        </Button>
        <Button variant="destructive" onClick={submit} disabled={cancel.isPending}>
          {cancel.isPending && <Loader2Icon className="animate-spin" />}
          Cancel booking
        </Button>
      </DialogFooter>
    </div>
  );
};

export const CancelBookingDialog = ({
  participant,
  onOpenChange,
}: {
  participant: Participant | null;
  onOpenChange: (open: boolean) => void;
}) => (
  <Dialog open={Boolean(participant)} onOpenChange={onOpenChange}>
    <DialogContent className="sm:max-w-md">
      <DialogHeader>
        <DialogTitle>Cancel {participant?.application.nameWithInitials}&apos;s booking?</DialogTitle>
        <DialogDescription>
          The booking stays on the roster as cancelled, with your reason. Book them into another session when
          ready.
        </DialogDescription>
      </DialogHeader>
      {participant && (
        <CancelBookingForm key={participant.id} participant={participant} onDone={() => onOpenChange(false)} />
      )}
    </DialogContent>
  </Dialog>
);

// ── Move a booking ─────────────────────────────────────────────────────────

const MoveBookingForm = ({
  participant,
  fromSession,
  onDone,
}: {
  participant: Participant;
  fromSession: Pick<TheorySession, "id" | "branch">;
  onDone: () => void;
}) => {
  const move = useRescheduleParticipant();
  const router = useRouter();
  const [target, setTarget] = useState<TheorySession | null>(null);
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<{ target?: string; reason?: string }>({});
  const [ack, setAck] = useState<string | null>(null);
  // Agreed so far (capacity, training warnings): a resend keeps both.
  const sent = useRef<TheoryAck>({});
  const warnings = useTrainingWarnings();

  const send = (opts: TheoryAck) => {
    sent.current = opts;
    if (!target) return;
    move.mutate(
      {
        participantId: participant.id,
        targetSessionId: target.id,
        reason: reason.trim(),
        ...theoryAckFields(opts),
      },
      {
        onSuccess: (detail) => {
          setAck(null);
          warnings.clear();
          toast.success(`Moved to ${formatSessionTime(detail.scheduledStartAt, detail.scheduledEndAt)}`);
          onDone();
          router.push(theorySessionDetail(detail.id));
        },
        onError: (e) => {
          if (warnings.capture(e)) {
            setAck(null);
            return;
          }
          if (isCapacity(e) && !opts.capacity) {
            setAck(capacityWarning((e as { details?: unknown }).details));
            return;
          }
          setAck(null);
          if (isGloballyHandledError(e)) onDone();
          else if (isField(e)) setErrors({ reason: getApiErrorMessage(e) ?? undefined });
        },
      },
    );
  };

  const submit = () => {
    const next: typeof errors = {};
    if (!target) next.target = "Choose a session";
    if (!reason.trim()) next.reason = "Give a reason";
    setErrors(next);
    if (Object.keys(next).length === 0) send({});
  };

  return (
    <div className="grid gap-4">
      <div className="grid gap-2">
        <span className="text-sm font-medium" id="move-target-label">
          Move to
        </span>
        <SessionPicker
          branchId={fromSession.branch.id}
          excludeSessionId={fromSession.id}
          value={target?.id ?? null}
          onChange={setTarget}
          disabled={move.isPending}
          describedBy={errors.target ? "move-target-error" : undefined}
        />
        <FieldError id="move-target-error" message={errors.target} />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="move-reason">Reason</Label>
        <Textarea
          id="move-reason"
          rows={2}
          maxLength={1000}
          placeholder="e.g. Asked for a weekend class"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          disabled={move.isPending}
          {...errorProps("move-reason-error", errors.reason)}
        />
        <FieldError id="move-reason-error" message={errors.reason} />
      </div>
      <FormErrorAlert error={alertable(move.error)} />
      <DialogFooter>
        <Button variant="outline" onClick={onDone} disabled={move.isPending}>
          Cancel
        </Button>
        <Button onClick={submit} disabled={move.isPending}>
          {move.isPending && <Loader2Icon className="animate-spin" />}
          Move booking
        </Button>
      </DialogFooter>
      <AcknowledgeDialog
        open={Boolean(ack)}
        title="This session is full"
        description={ack ?? ""}
        confirmLabel="Move anyway"
        pending={move.isPending}
        onConfirm={() => send({ ...sent.current, capacity: true })}
        onCancel={() => setAck(null)}
      />
      <TrainingWarningsDialog
        state={warnings}
        pending={move.isPending}
        confirmLabel="Move anyway"
        onConfirm={(answer) => send({ ...sent.current, answer })}
      />
    </div>
  );
};

export const MoveBookingDialog = ({
  participant,
  fromSession,
  onOpenChange,
}: {
  participant: Participant | null;
  fromSession: Pick<TheorySession, "id" | "branch">;
  onOpenChange: (open: boolean) => void;
}) => (
  <Dialog open={Boolean(participant)} onOpenChange={onOpenChange}>
    <DialogContent className="sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>Move {participant?.application.nameWithInitials} to another session</DialogTitle>
        <DialogDescription>
          The new session is checked first: if it can&apos;t take them, this booking stays as it is.
        </DialogDescription>
      </DialogHeader>
      {participant && (
        <MoveBookingForm
          key={participant.id}
          participant={participant}
          fromSession={fromSession}
          onDone={() => onOpenChange(false)}
        />
      )}
    </DialogContent>
  </Dialog>
);

// ── Book an application into a chosen session (follow-ups) ─────────────────

const BookIntoForm = ({ application, onDone }: { application: FollowUpApplication; onDone: () => void }) => {
  const enrol = useEnrolInto();
  const [target, setTarget] = useState<TheorySession | null>(null);
  const [error, setError] = useState<string>();
  const [ack, setAck] = useState<string | null>(null);
  // Agreed so far (capacity, training warnings): a resend keeps both.
  const sent = useRef<TheoryAck>({});
  const warnings = useTrainingWarnings();

  const send = (opts: TheoryAck) => {
    sent.current = opts;
    if (!target) return;
    enrol.mutate(
      {
        sessionId: target.id,
        // A fresh id per attempt (the acknowledged resend is a new action).
        requestId: crypto.randomUUID(),
        applicationId: application.id,
        ...theoryAckFields(opts),
      },
      {
        onSuccess: (detail) => {
          setAck(null);
          warnings.clear();
          toast.success(
            `${application.applicationNumber} booked: ${formatSessionTime(detail.scheduledStartAt, detail.scheduledEndAt)}`,
          );
          onDone();
        },
        onError: (e) => {
          if (warnings.capture(e)) {
            setAck(null);
            return;
          }
          if (isCapacity(e) && !opts.capacity) {
            setAck(capacityWarning((e as { details?: unknown }).details));
            return;
          }
          setAck(null);
          if (isGloballyHandledError(e)) onDone();
        },
      },
    );
  };

  return (
    <div className="grid gap-4">
      <SessionPicker
        value={target?.id ?? null}
        onChange={(s) => {
          setTarget(s);
          setError(undefined);
        }}
        disabled={enrol.isPending}
        describedBy={error ? "book-into-error" : undefined}
      />
      <FieldError id="book-into-error" message={error} />
      <FormErrorAlert error={alertable(enrol.error)} />
      <DialogFooter>
        <Button variant="outline" onClick={onDone} disabled={enrol.isPending}>
          Cancel
        </Button>
        <Button
          onClick={() => (target ? send({}) : setError("Choose a session"))}
          disabled={enrol.isPending}
        >
          {enrol.isPending && <Loader2Icon className="animate-spin" />}
          Book
        </Button>
      </DialogFooter>
      <AcknowledgeDialog
        open={Boolean(ack)}
        title="This session is full"
        description={ack ?? ""}
        confirmLabel="Book anyway"
        pending={enrol.isPending}
        onConfirm={() => send({ ...sent.current, capacity: true })}
        onCancel={() => setAck(null)}
      />
      <TrainingWarningsDialog
        state={warnings}
        pending={enrol.isPending}
        confirmLabel="Book anyway"
        onConfirm={(answer) => send({ ...sent.current, answer })}
      />
    </div>
  );
};

export const BookIntoSessionDialog = ({
  application,
  onOpenChange,
}: {
  application: FollowUpApplication | null;
  onOpenChange: (open: boolean) => void;
}) => (
  <Dialog open={Boolean(application)} onOpenChange={onOpenChange}>
    <DialogContent className="sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>
          Book {application?.nameWithInitials} ({application?.applicationNumber})
        </DialogTitle>
        <DialogDescription>Upcoming sessions in this branch. Booking doesn&apos;t complete the stage.</DialogDescription>
      </DialogHeader>
      {application && (
        <BookIntoForm key={application.id} application={application} onDone={() => onOpenChange(false)} />
      )}
    </DialogContent>
  </Dialog>
);
