"use client";

import { CalendarClockIcon, CheckIcon, ClipboardCheckIcon, Loader2Icon, MoreHorizontalIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useCheckInPracticalTests } from "@/hooks/practical-tests/usePracticalTestMutations";
import { getApiErrorMessage, isGloballyHandledError } from "@/lib/api/error-messages";
import type { PracticalTestAttempt } from "@/types/practical-test";
import type { AttemptAction, AttemptActionKind } from "./attempt-dialogs";

type MenuItem = { kind: AttemptActionKind | "reschedule"; label: string; danger?: boolean };

/** Secondary actions, from the attempt's `actions` hints (the server re-checks). */
const menuOf = (a: PracticalTestAttempt, trialDay: boolean): MenuItem[][] => {
  const x = a.actions;
  const trial: MenuItem[] = [
    ...(x.canMarkConducted ? [{ kind: "conducted", label: "Examined, result later" } as const] : []),
    ...(x.canMarkNotConducted ? [{ kind: "not-conducted", label: "Not examined…" } as const] : []),
    ...(x.canMarkAbsent ? [{ kind: "absent", label: "Mark absent…" } as const] : []),
  ];
  const appointment: MenuItem[] = [
    // Off the trial day, Reschedule is a button.
    ...(x.canReschedule && trialDay ? [{ kind: "reschedule", label: "Reschedule…" } as const] : []),
    ...(x.canUpdateDetails ? [{ kind: "details", label: "Edit details…" } as const] : []),
    ...(x.canSelectVehicle ? [{ kind: "vehicle", label: a.vehicle ? "Change vehicle…" : "Choose vehicle…" } as const] : []),
    ...(x.canCancel ? [{ kind: "cancel", label: "Cancel appointment…", danger: true } as const] : []),
  ];
  const manager: MenuItem[] = [
    ...(x.canAddFee ? [{ kind: "fee", label: "Add re-examination fee…" } as const] : []),
    ...(x.canCorrect ? [{ kind: "correct", label: "Correct…" } as const] : []),
    ...(x.canRaiseReview ? [{ kind: "raise-review", label: "Raise a review…" } as const] : []),
    ...(x.canResolveReview ? [{ kind: "resolve-review", label: "Resolve review…" } as const] : []),
  ];
  return (trialDay ? [trial, appointment, manager] : [appointment, trial, manager]).filter((g) => g.length > 0);
};

/**
 * Buttons for one attempt: check in and record result up front (trial day),
 * everything else in a menu. Dialogs live with the parent (`onAction`).
 */
export const AttemptActions = ({
  applicationId,
  attempt,
  onAction,
  onReschedule,
  trialDay = false,
}: {
  applicationId: string;
  attempt: PracticalTestAttempt;
  onAction: (action: AttemptAction) => void;
  onReschedule: (attempt: PracticalTestAttempt) => void;
  /** On the trial-day card: check-in and result are the main buttons. */
  trialDay?: boolean;
}) => {
  const checkIn = useCheckInPracticalTests(applicationId);
  const x = attempt.actions;
  const groups = menuOf(attempt, trialDay);
  const resultInMenu = !trialDay && x.canRecordResult && attempt.status === "SCHEDULED";
  const open = (kind: MenuItem["kind"]) =>
    kind === "reschedule" ? onReschedule(attempt) : onAction({ kind, attempt });
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {trialDay && x.canCheckIn && (
        <Button
          size="sm"
          variant="outline"
          disabled={checkIn.isPending}
          onClick={() =>
            checkIn.mutate([attempt.id], {
              onSuccess: () => toast.success(`Class ${attempt.vehicleClassCode}: checked in`),
              onError: (e) => {
                if (!isGloballyHandledError(e)) toast.error(getApiErrorMessage(e));
              },
            })
          }
        >
          {checkIn.isPending ? <Loader2Icon className="animate-spin" /> : <CheckIcon />}
          Check in
        </Button>
      )}
      {x.canRecordResult && (trialDay || attempt.status === "AWAITING_RESULT") && (
        <Button size="sm" onClick={() => onAction({ kind: "result", attempt })}>
          <ClipboardCheckIcon />
          Record result
        </Button>
      )}
      {!trialDay && x.canReschedule && (
        <Button size="sm" variant="outline" onClick={() => onReschedule(attempt)}>
          <CalendarClockIcon />
          Reschedule
        </Button>
      )}
      {(groups.length > 0 || resultInMenu) && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="icon" variant="ghost" aria-label={`More for class ${attempt.vehicleClassCode} appointment ${attempt.appointmentNumber}`}>
              <MoreHorizontalIcon />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {groups.map((group, i) => (
              <div key={i}>
                {i > 0 && <DropdownMenuSeparator />}
                {group.map((m) => (
                  <DropdownMenuItem key={m.kind} variant={m.danger ? "destructive" : "default"} onSelect={() => open(m.kind)}>
                    {m.label}
                  </DropdownMenuItem>
                ))}
              </div>
            ))}
            {resultInMenu && (
              <>
                {groups.length > 0 && <DropdownMenuSeparator />}
                <DropdownMenuItem onSelect={() => onAction({ kind: "result", attempt })}>Record result…</DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  );
};
