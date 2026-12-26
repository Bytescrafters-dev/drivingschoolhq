"use client";

import { useMemo, useState } from "react";
import { AlertTriangleIcon, Loader2Icon } from "lucide-react";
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
  acknowledgementOf,
  pendingWarningsOf,
  warningTitle,
  type PendingWarnings,
  type WarningAcknowledgement,
} from "@/lib/training-warnings";

/** The warnings of the last 409 that asked for an acknowledgement. */
export const useTrainingWarnings = () => {
  const [pending, setPending] = useState<PendingWarnings | null>(null);
  return useMemo(
    () => ({
      pending,
      /** True (and shows the dialog) when the error asks for an acknowledgement. */
      capture: (error: unknown) => {
        const next = pendingWarningsOf(error);
        setPending(next);
        return next !== null;
      },
      clear: () => setPending(null),
    }),
    [pending],
  );
};

export type TrainingWarningsState = ReturnType<typeof useTrainingWarnings>;

/**
 * Lists the warnings and resends the same request with every code shown and
 * the fingerprint. The backend records who went ahead.
 */
export const TrainingWarningsDialog = ({
  state,
  confirmLabel = "Continue anyway",
  pending,
  onConfirm,
}: {
  state: TrainingWarningsState;
  confirmLabel?: string;
  pending: boolean;
  onConfirm: (answer: WarningAcknowledgement) => void;
}) => {
  const current = state.pending;
  return (
    <AlertDialog open={Boolean(current)} onOpenChange={(o) => !o && !pending && state.clear()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{current?.changed ? "The warnings changed" : "Check before continuing"}</AlertDialogTitle>
          <AlertDialogDescription>
            {current?.changed
              ? "Something changed since you reviewed them. Read the new list before continuing."
              : "You can go ahead knowingly; it will be recorded."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <ul className="grid gap-2">
          {current?.warnings.map((w, i) => (
            <li key={`${w.code}-${i}`} className="flex gap-2 rounded-md border p-3 text-sm">
              <AlertTriangleIcon className="mt-0.5 size-4 shrink-0 text-amber-600" aria-hidden />
              <div className="grid gap-0.5">
                <span className="font-medium">
                  {typeof w.vehicleClassCode === "string" && `Class ${w.vehicleClassCode}: `}
                  {warningTitle(w.code)}
                </span>
                {w.message && <span className="text-muted-foreground">{w.message}</span>}
              </div>
            </li>
          ))}
        </ul>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Go back</AlertDialogCancel>
          <Button onClick={() => current && onConfirm(acknowledgementOf(current))} disabled={pending}>
            {pending && <Loader2Icon className="animate-spin" />}
            {confirmLabel}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};
