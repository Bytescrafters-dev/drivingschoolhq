"use client";

import { useRef, useState } from "react";
import { FlagIcon, Loader2Icon, PlayIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { FieldError, errorProps } from "@/components/common/field-error";
import { TrainingWarningsDialog, useTrainingWarnings } from "@/components/common/training-warnings-dialog";
import {
  useCompletePracticalSession,
  useStartPracticalSession,
} from "@/hooks/practical-training/usePracticalMutations";
import { getApiErrorCode, getApiErrorMessage } from "@/lib/api/error-messages";
import {
  completeInput,
  needsNoDrivingReason,
  odometerInput,
  odometerIssue,
  participantIdsOf,
  type OdometerForm,
} from "@/lib/practical-training";
import type { WarningAcknowledgement } from "@/lib/training-warnings";
import { blockerText } from "@/shared/constants/practical-training";
import type { PracticalSessionDetail } from "@/types/practical-training";
import { closeOnStale } from "./resource-dialogs";

const ODOMETER_CODES = new Set(["ODOMETER_REQUIRED", "ODOMETER_DECREASE", "ODOMETER_OUT_OF_ORDER", "ODOMETER_IN_FUTURE"]);

const OdometerFields = ({
  idPrefix,
  value,
  onChange,
  error,
  disabled,
  hint,
}: {
  idPrefix: string;
  value: OdometerForm;
  onChange: (value: OdometerForm) => void;
  error?: string;
  disabled: boolean;
  hint: string;
}) => (
  <fieldset className="grid gap-3">
    <legend className="mb-1 text-sm font-medium">Odometer</legend>
    <RadioGroup
      value={value.mode}
      onValueChange={(mode) => onChange({ ...value, mode: mode as OdometerForm["mode"] })}
      className="flex flex-wrap gap-4"
      disabled={disabled}
    >
      <Label htmlFor={`${idPrefix}-reading`} className="flex items-center gap-2 font-normal">
        <RadioGroupItem id={`${idPrefix}-reading`} value="reading" />
        Reading
      </Label>
      <Label htmlFor={`${idPrefix}-none`} className="flex items-center gap-2 font-normal">
        <RadioGroupItem id={`${idPrefix}-none`} value="none" />
        No reading
      </Label>
    </RadioGroup>
    {value.mode === "reading" ? (
      <div className="grid gap-1.5">
        <Label htmlFor={`${idPrefix}-km`} className="sr-only">
          Odometer reading in km
        </Label>
        <div className="flex items-center gap-2">
          <Input
            id={`${idPrefix}-km`}
            inputMode="numeric"
            className="w-40"
            value={value.km}
            onChange={(e) => onChange({ ...value, km: e.target.value })}
            disabled={disabled}
            {...errorProps(`${idPrefix}-error`, error)}
          />
          <span className="text-muted-foreground text-sm">km</span>
        </div>
        <p className="text-muted-foreground text-xs">{hint}</p>
      </div>
    ) : (
      <div className="grid gap-1.5">
        <Label htmlFor={`${idPrefix}-reason`}>Why there&apos;s no reading</Label>
        <Input
          id={`${idPrefix}-reason`}
          maxLength={500}
          placeholder="e.g. The odometer display is broken"
          value={value.reason}
          onChange={(e) => onChange({ ...value, reason: e.target.value })}
          disabled={disabled}
          {...errorProps(`${idPrefix}-error`, error)}
        />
      </div>
    )}
    <FieldError id={`${idPrefix}-error`} message={error} />
  </fieldset>
);

// ── Start ──────────────────────────────────────────────────────────────────

const StartForm = ({ session, onDone }: { session: PracticalSessionDetail; onDone: () => void }) => {
  const start = useStartPracticalSession(session.id);
  const current = session.odometer.currentKm;
  const [odometer, setOdometer] = useState<OdometerForm>({
    mode: "reading",
    km: current !== null ? String(current) : "",
    reason: "",
  });
  const [error, setError] = useState<string>();
  const [alert, setAlert] = useState<string | null>(null);
  const warnings = useTrainingWarnings();

  const send = (answer?: WarningAcknowledgement) =>
    start.mutate(
      { ...odometerInput(odometer), ...(answer ? { acknowledgement: answer } : {}) },
      {
        onSuccess: () => {
          warnings.clear();
          toast.success("Session started");
          onDone();
        },
        onError: (e) => {
          if (warnings.capture(e) || closeOnStale(e, onDone)) return;
          const code = getApiErrorCode(e) ?? "";
          if (ODOMETER_CODES.has(code)) setError(getApiErrorMessage(e) ?? undefined);
          else setAlert(getApiErrorMessage(e));
        },
      },
    );

  const submit = () => {
    const issue = odometerIssue(odometer, current);
    setError(issue ?? undefined);
    setAlert(null);
    if (!issue) send();
  };

  return (
    <div className="grid gap-4">
      <OdometerFields
        idPrefix="pss-odo"
        value={odometer}
        onChange={setOdometer}
        error={error}
        disabled={start.isPending}
        hint={
          current !== null
            ? `Last recorded: ${current.toLocaleString()} km. Check the dashboard and correct it if needed.`
            : "Read it from the dashboard."
        }
      />
      {alert && (
        <p role="alert" className="border-destructive/40 text-destructive rounded-md border p-3 text-sm">
          {alert}
        </p>
      )}
      <DialogFooter>
        <Button variant="outline" onClick={onDone} disabled={start.isPending}>
          Cancel
        </Button>
        <Button onClick={submit} disabled={start.isPending}>
          {start.isPending && <Loader2Icon className="animate-spin" />}
          Start session
        </Button>
      </DialogFooter>
      <TrainingWarningsDialog
        state={warnings}
        pending={start.isPending}
        confirmLabel="Start anyway"
        onConfirm={(answer) => send(answer)}
      />
    </div>
  );
};

// ── Complete ───────────────────────────────────────────────────────────────

const CompleteForm = ({
  session,
  onDone,
  onReview,
}: {
  session: PracticalSessionDetail;
  onDone: () => void;
  onReview: (participantIds: string[]) => void;
}) => {
  const complete = useCompletePracticalSession(session.id);
  const startKm = session.odometer.startKm;
  const [odometer, setOdometer] = useState<OdometerForm>({ mode: "reading", km: "", reason: "" });
  const [markAbsent, setMarkAbsent] = useState(false);
  const [notes, setNotes] = useState("");
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [missing, setMissing] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string>();
  const [alert, setAlert] = useState<string | null>(null);
  const reasonRefs = useRef(new Map<string, HTMLInputElement>());
  const live = session.participants.filter((p) => p.attendanceStatus !== "CANCELLED");
  const pending = live.filter((p) => p.attendanceStatus === "PENDING");
  const neverDrove = live.filter(needsNoDrivingReason);
  const dueFeedback = live.filter((p) => p.feedbackDue).length;

  const submit = () => {
    const issue = odometerIssue(odometer, startKm);
    const empty = new Set(neverDrove.filter((p) => !reasons[p.id]?.trim()).map((p) => p.id));
    setError(issue ?? undefined);
    setMissing(empty);
    setAlert(null);
    if (issue || empty.size > 0) {
      if (empty.size > 0) reasonRefs.current.get([...empty][0])?.focus();
      return;
    }
    complete.mutate(completeInput(odometer, { markRemainingAbsent: markAbsent, reasons, notes }), {
      onSuccess: () => {
        toast.success("Session completed");
        onDone();
      },
      onError: (e) => {
        if (closeOnStale(e, onDone)) return;
        const code = getApiErrorCode(e) ?? "";
        if (ODOMETER_CODES.has(code)) {
          setError(getApiErrorMessage(e) ?? undefined);
          return;
        }
        if (code === "NO_DRIVING_REASON_REQUIRED") {
          setMissing(new Set(participantIdsOf((e as { details?: unknown }).details)));
        }
        if (code === "PENDING_ATTENDANCE" || code === "DRIVING_TURN_IN_PROGRESS") {
          onReview(participantIdsOf((e as { details?: unknown }).details));
        }
        setAlert(getApiErrorMessage(e));
      },
    });
  };

  return (
    <div className="grid gap-4">
      {session.counts.openTurns > 0 && (
        <p className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
          Someone is still driving. End the driving turn first.
        </p>
      )}
      <OdometerFields
        idPrefix="psc-odo"
        value={odometer}
        onChange={setOdometer}
        error={error}
        disabled={complete.isPending}
        hint={startKm !== null ? `At the start: ${startKm.toLocaleString()} km.` : "Read it from the dashboard."}
      />
      {pending.length > 0 && (
        <div className="grid gap-1.5">
          <div className="flex items-center gap-2">
            <Checkbox
              id="psc-absent"
              checked={markAbsent}
              onCheckedChange={(on) => setMarkAbsent(on === true)}
              disabled={complete.isPending}
            />
            <Label htmlFor="psc-absent" className="font-normal">
              Mark the {pending.length} without attendance absent
            </Label>
          </div>
          <p className="text-muted-foreground text-xs">
            {pending.map((p) => p.application.nameWithInitials).join(", ")}
          </p>
        </div>
      )}
      {neverDrove.length > 0 && (
        <fieldset className="grid gap-3">
          <legend className="mb-1 text-sm font-medium">Came but didn&apos;t drive: say why</legend>
          {neverDrove.map((p) => (
            <div key={p.id} className="grid gap-1.5">
              <Label htmlFor={`psc-nd-${p.id}`} className="font-normal">
                {p.application.nameWithInitials}
              </Label>
              <Input
                id={`psc-nd-${p.id}`}
                ref={(el) => {
                  if (el) reasonRefs.current.set(p.id, el);
                  else reasonRefs.current.delete(p.id);
                }}
                maxLength={500}
                placeholder="e.g. Felt unwell"
                value={reasons[p.id] ?? ""}
                onChange={(e) => setReasons((r) => ({ ...r, [p.id]: e.target.value }))}
                disabled={complete.isPending}
                {...errorProps(`psc-nd-${p.id}-error`, missing.has(p.id) ? "Give a reason" : undefined)}
              />
              <FieldError id={`psc-nd-${p.id}-error`} message={missing.has(p.id) ? "Give a reason" : undefined} />
            </div>
          ))}
        </fieldset>
      )}
      <div className="grid gap-2">
        <Label htmlFor="psc-notes">Notes (optional)</Label>
        <Textarea
          id="psc-notes"
          rows={2}
          maxLength={1000}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          disabled={complete.isPending}
        />
      </div>
      {dueFeedback > 0 && (
        <p className="text-muted-foreground text-xs">
          {dueFeedback} still need{dueFeedback === 1 ? "s" : ""} an assessment. You can assess them after completing.
        </p>
      )}
      {alert && (
        <p role="alert" className="border-destructive/40 text-destructive rounded-md border p-3 text-sm">
          {alert}
        </p>
      )}
      <DialogFooter>
        <Button variant="outline" onClick={onDone} disabled={complete.isPending}>
          Cancel
        </Button>
        <Button onClick={submit} disabled={complete.isPending || session.counts.openTurns > 0}>
          {complete.isPending && <Loader2Icon className="animate-spin" />}
          Complete session
        </Button>
      </DialogFooter>
    </div>
  );
};

/** Start and complete (the session's own instructor). */
export const RunControls = ({
  session: s,
  onReview,
}: {
  session: PracticalSessionDetail;
  onReview: (participantIds: string[]) => void;
}) => {
  const caps = s.capabilities;
  const [open, setOpen] = useState<"start" | "complete" | null>(null);
  const mineToStart = s.status === "SCHEDULED" && caps.startBlocker !== "ASSIGNED_INSTRUCTOR_ONLY";
  const running = s.status === "IN_PROGRESS" && (caps.canComplete || caps.canStartTurn);
  if (!caps.canStart && !mineToStart && !running) return null;
  return (
    <>
      {s.status === "SCHEDULED" && (caps.canStart || mineToStart) && (
        <div className="grid gap-1">
          <Button onClick={() => setOpen("start")} disabled={!caps.canStart}>
            <PlayIcon />
            Start session
          </Button>
          {!caps.canStart && caps.startBlocker && (
            <span className="text-muted-foreground text-xs">{blockerText(caps.startBlocker)}</span>
          )}
        </div>
      )}
      {running && (
        <Button onClick={() => setOpen("complete")}>
          <FlagIcon />
          Complete session
        </Button>
      )}
      <Dialog open={open !== null} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{open === "complete" ? "Complete the session" : "Start the session"}</DialogTitle>
            <DialogDescription>
              {open === "complete"
                ? "Missing assessments don't stop you completing. A start or completion can't be undone."
                : `Record the odometer of ${s.vehicle?.registrationNumber ?? "the vehicle"}. A start can't be undone.`}
            </DialogDescription>
          </DialogHeader>
          {open === "start" && <StartForm session={s} onDone={() => setOpen(null)} />}
          {open === "complete" && (
            <CompleteForm
              session={s}
              onDone={() => setOpen(null)}
              onReview={(ids) => {
                setOpen(null);
                onReview(ids);
              }}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
};
