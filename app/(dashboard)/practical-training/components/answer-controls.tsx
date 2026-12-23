"use client";

import { useState } from "react";
import { CheckIcon, Loader2Icon, UndoIcon, XIcon } from "lucide-react";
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
  useAcceptPracticalSession,
  useDeclinePracticalSession,
  useWithdrawPracticalAcceptance,
} from "@/hooks/practical-training/usePracticalMutations";
import { getApiErrorCode, getApiErrorMessage, isGloballyHandledError } from "@/lib/api/error-messages";
import type { WarningAcknowledgement } from "@/lib/training-warnings";
import { blockerText } from "@/shared/constants/practical-training";
import type { PracticalSessionDetail } from "@/types/practical-training";

// The session changed while it was on screen: it reloads; review it again.
const CHANGED_CODES = new Set([
  "SESSION_REVISION_CONFLICT",
  "ASSIGNMENT_ALREADY_ANSWERED",
  "SESSION_NOT_SCHEDULED",
  "PRACTICAL_SESSION_NOT_FOUND",
]);

const changedMessage = (error: unknown) =>
  getApiErrorCode(error) === "SESSION_REVISION_CONFLICT"
    ? "The session changed while you were looking at it. Review the new details and answer again."
    : getApiErrorMessage(error);

const TurnDownForm = ({
  session,
  kind,
  onDone,
}: {
  session: PracticalSessionDetail;
  kind: "decline" | "withdraw";
  onDone: () => void;
}) => {
  const decline = useDeclinePracticalSession(session.id);
  const withdraw = useWithdrawPracticalAcceptance(session.id);
  const mutation = kind === "decline" ? decline : withdraw;
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string>();

  const submit = () => {
    if (!reason.trim()) {
      setError("Give a reason");
      return;
    }
    setError(undefined);
    mutation.mutate(
      { revision: session.revision, reason: reason.trim() },
      {
        onSuccess: () => {
          toast.success(kind === "decline" ? "Session declined" : "Acceptance withdrawn");
          onDone();
        },
        onError: (e) => {
          if (isGloballyHandledError(e)) {
            onDone();
            return;
          }
          if (CHANGED_CODES.has(getApiErrorCode(e) ?? "")) {
            toast.error(changedMessage(e));
            onDone();
          }
        },
      },
    );
  };

  return (
    <div className="grid gap-4">
      <div className="grid gap-2">
        <Label htmlFor="pa-reason">Reason</Label>
        <Textarea
          id="pa-reason"
          rows={2}
          maxLength={500}
          placeholder={kind === "decline" ? "e.g. On leave that day" : "e.g. Called away to another branch"}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          disabled={mutation.isPending}
          {...errorProps("pa-reason-error", error)}
        />
        <FieldError id="pa-reason-error" message={error} />
      </div>
      <FormErrorAlert
        error={
          mutation.error && !isGloballyHandledError(mutation.error) && !CHANGED_CODES.has(getApiErrorCode(mutation.error) ?? "")
            ? mutation.error
            : null
        }
      />
      <DialogFooter>
        <Button variant="outline" onClick={onDone} disabled={mutation.isPending}>
          Go back
        </Button>
        <Button variant="destructive" onClick={submit} disabled={mutation.isPending}>
          {mutation.isPending && <Loader2Icon className="animate-spin" />}
          {kind === "decline" ? "Decline" : "Withdraw"}
        </Button>
      </DialogFooter>
    </div>
  );
};

/**
 * Accept, decline or withdraw (the assigned instructor only). Each answer
 * sends the revision on screen: a change meanwhile reloads for review.
 */
export const AnswerControls = ({ session: s }: { session: PracticalSessionDetail }) => {
  const caps = s.capabilities;
  const accept = useAcceptPracticalSession(s.id);
  const warnings = useTrainingWarnings();
  const [turningDown, setTurningDown] = useState<"decline" | "withdraw" | null>(null);
  const pendingOffer = s.assignment?.status === "PENDING_ACCEPTANCE" && caps.canDecline;

  const sendAccept = (answer?: WarningAcknowledgement) =>
    accept.mutate(
      { revision: s.revision, ...(answer ? { acknowledgement: answer } : {}) },
      {
        onSuccess: () => {
          warnings.clear();
          toast.success("Session accepted");
        },
        onError: (e) => {
          if (warnings.capture(e) || isGloballyHandledError(e)) return;
          toast.error(CHANGED_CODES.has(getApiErrorCode(e) ?? "") ? changedMessage(e) : getApiErrorMessage(e));
        },
      },
    );

  if (!pendingOffer && !caps.canWithdrawAcceptance) return null;
  return (
    <>
      {pendingOffer && (
        <div className="flex flex-col gap-2 rounded-lg border border-sky-200 bg-sky-50 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-sky-500/30 dark:bg-sky-500/10">
          <div className="grid gap-0.5 text-sm">
            <span className="font-medium">You&apos;ve been asked to take this session</span>
            {s.assignment?.note && <span className="text-muted-foreground">Note: {s.assignment.note}</span>}
            {!caps.canAccept && caps.acceptBlocker && (
              <span className="text-amber-800 dark:text-amber-300">
                Can&apos;t accept yet: {blockerText(caps.acceptBlocker)}.
              </span>
            )}
          </div>
          <div className="flex gap-2">
            <Button onClick={() => sendAccept()} disabled={!caps.canAccept || accept.isPending}>
              {accept.isPending ? <Loader2Icon className="animate-spin" /> : <CheckIcon />}
              Accept
            </Button>
            <Button variant="outline" onClick={() => setTurningDown("decline")} disabled={accept.isPending}>
              <XIcon />
              Decline
            </Button>
          </div>
        </div>
      )}
      {caps.canWithdrawAcceptance && (
        <Button variant="outline" onClick={() => setTurningDown("withdraw")}>
          <UndoIcon />
          Withdraw acceptance
        </Button>
      )}
      <Dialog open={turningDown !== null} onOpenChange={(o) => !o && setTurningDown(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{turningDown === "withdraw" ? "Withdraw your acceptance?" : "Decline this session?"}</DialogTitle>
            <DialogDescription>
              The office is told and finds another instructor. Bookings stay, but nobody new can book until someone
              accepts.
            </DialogDescription>
          </DialogHeader>
          {turningDown && <TurnDownForm session={s} kind={turningDown} onDone={() => setTurningDown(null)} />}
        </DialogContent>
      </Dialog>
      <TrainingWarningsDialog
        state={warnings}
        pending={accept.isPending}
        confirmLabel="Accept anyway"
        onConfirm={(answer) => sendAccept(answer)}
      />
    </>
  );
};
