"use client";

import { useState } from "react";
import { CheckCircle2Icon, Loader2Icon, PlayIcon } from "lucide-react";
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
import { useCompleteSession, useStartSession } from "@/hooks/theory-training/useTheoryMutations";
import { getApiErrorCode, getApiErrorMessage, isGloballyHandledError } from "@/lib/api/error-messages";
import { pendingAttendance, remainingAbsentLabel, startBlockerText } from "@/lib/theory-training";
import type { TheorySessionDetail } from "@/types/theory-training";

const plural = (n: number) => (n === 1 ? "1 applicant has" : `${n} applicants have`);

/** Start (or why not) and Complete, driven by the session's capabilities. */
export const SessionRunControls = ({
  session: s,
  onReview,
}: {
  session: TheorySessionDetail;
  /** Close the dialog and point at the unmarked applicants. */
  onReview: (participantIds: string[]) => void;
}) => {
  const caps = s.capabilities;
  const start = useStartSession(s.id);
  const complete = useCompleteSession(s.id);
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState<{ count: number; participantIds: string[] } | null>(null);
  const blocker = s.status === "SCHEDULED" && !caps.canStart ? startBlockerText(caps.startBlocker, s.trainer?.fullName ?? null) : null;

  const onStart = () =>
    start.mutate(undefined, {
      onSuccess: () => toast.success("Session started"),
      onError: (e) => {
        if (!isGloballyHandledError(e)) toast.error(getApiErrorMessage(e));
      },
    });

  const send = (markRemainingAbsent: boolean) =>
    complete.mutate(markRemainingAbsent ? { markRemainingAbsent: true } : {}, {
      onSuccess: () => {
        setConfirming(false);
        setPending(null);
        toast.success("Session completed");
      },
      onError: (e) => {
        if (getApiErrorCode(e) === "PENDING_ATTENDANCE" && !markRemainingAbsent) {
          const details = pendingAttendance((e as { details?: unknown }).details);
          // Without details, fall back to the roster's own count.
          setPending(details ?? { count: s.counts.pending, participantIds: [] });
          setConfirming(false);
          return;
        }
        setConfirming(false);
        setPending(null);
        if (!isGloballyHandledError(e)) toast.error(getApiErrorMessage(e));
      },
    });

  if (!caps.canStart && !caps.canComplete && !blocker) return null;
  return (
    <>
      {caps.canStart && (
        <Button onClick={onStart} disabled={start.isPending}>
          {start.isPending ? <Loader2Icon className="animate-spin" /> : <PlayIcon />}
          Start session
        </Button>
      )}
      {blocker && <p className="text-muted-foreground self-center text-sm">{blocker}</p>}
      {caps.canComplete && (
        <Button onClick={() => setConfirming(true)} disabled={complete.isPending}>
          <CheckCircle2Icon />
          Complete session
        </Button>
      )}

      <AlertDialog open={confirming} onOpenChange={(o) => !o && !complete.isPending && setConfirming(false)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Complete this session?</AlertDialogTitle>
            <AlertDialogDescription>
              Outcomes and feedback can still be recorded afterwards. The session&apos;s times and trainer can&apos;t be
              changed once it&apos;s complete.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={complete.isPending}>Not yet</AlertDialogCancel>
            <Button onClick={() => send(false)} disabled={complete.isPending}>
              {complete.isPending && <Loader2Icon className="animate-spin" />}
              Complete
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={Boolean(pending)} onOpenChange={(o) => !o && !complete.isPending && setPending(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{pending ? `${plural(pending.count)} no attendance` : ""}</AlertDialogTitle>
            <AlertDialogDescription>
              Review them and mark each one, or mark everyone still unmarked as absent and complete the session.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <Button
              variant="outline"
              disabled={complete.isPending}
              onClick={() => {
                const ids = pending?.participantIds ?? [];
                setPending(null);
                onReview(ids);
              }}
            >
              Review
            </Button>
            <Button variant="destructive" onClick={() => send(true)} disabled={complete.isPending}>
              {complete.isPending && <Loader2Icon className="animate-spin" />}
              {pending ? remainingAbsentLabel(pending.count) : ""}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};
