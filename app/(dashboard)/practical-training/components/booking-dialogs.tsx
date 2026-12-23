"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2Icon, SearchIcon, UserPlusIcon } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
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
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { FieldError, errorProps } from "@/components/common/field-error";
import { FormErrorAlert } from "@/components/common/form-feedback";
import { TrainingWarningsDialog, useTrainingWarnings } from "@/components/common/training-warnings-dialog";
import {
  useCancelPracticalParticipant,
  useEnrolPracticalParticipant,
  useEnrolPracticalParticipants,
  useReschedulePracticalParticipant,
} from "@/hooks/practical-training/usePracticalMutations";
import { usePracticalEligibleApplications, usePracticalSessions } from "@/hooks/practical-training/usePracticalTraining";
import { getApiErrorCode, getApiErrorMessage, isGloballyHandledError, messageForCode } from "@/lib/api/error-messages";
import { todayInColombo } from "@/lib/dates";
import { MAX_BULK_ENROL, practicalBookedLabel } from "@/lib/practical-training";
import { bulkErrors, formatSessionTime } from "@/lib/theory-training";
import { isAcknowledgementError, type WarningAcknowledgement } from "@/lib/training-warnings";
import { practicalSessionDetail } from "@/shared/constants/pageUrls";
import type {
  PracticalEligibleApplication,
  PracticalParticipant,
  PracticalSessionDetail,
  PracticalSessionFilters,
} from "@/types/practical-training";
import { closeOnStale } from "./resource-dialogs";

const FIELD_CODES = new Set(["REASON_REQUIRED", "VALIDATION_FAILED"]);
const alertable = (error: unknown) =>
  !error ||
  FIELD_CODES.has(getApiErrorCode(error) ?? "") ||
  isAcknowledgementError(error) ||
  isGloballyHandledError(error)
    ? null
    : error;

// ── Add applicants ─────────────────────────────────────────────────────────

const AddApplicantsForm = ({ session, onDone }: { session: PracticalSessionDetail; onDone: () => void }) => {
  const [search, setSearch] = useState("");
  const results = usePracticalEligibleApplications(session.id, search, true);
  const [selected, setSelected] = useState<Map<string, PracticalEligibleApplication>>(new Map());
  const [rowErrors, setRowErrors] = useState<Map<string, string>>(new Map());
  const [alert, setAlert] = useState<string | null>(null);
  const one = useEnrolPracticalParticipant(session.id);
  const many = useEnrolPracticalParticipants(session.id);
  const pending = one.isPending || many.isPending;
  const warnings = useTrainingWarnings();
  const resend = useRef<((answer: WarningAcknowledgement) => void) | null>(null);
  // One id per booking attempt; the acknowledged resend reuses it.
  const requestId = useRef<string | null>(null);

  const toggle = (app: PracticalEligibleApplication, on: boolean) => {
    // A different request from now on.
    requestId.current = null;
    setSelected((prev) => {
      const next = new Map(prev);
      if (on && next.size < MAX_BULK_ENROL) next.set(app.id, app);
      else next.delete(app.id);
      return next;
    });
    setRowErrors((prev) => {
      if (!prev.has(app.id)) return prev;
      const next = new Map(prev);
      next.delete(app.id);
      return next;
    });
  };

  const onError = (e: unknown) => {
    if (warnings.capture(e) || closeOnStale(e, onDone)) return;
    const code = getApiErrorCode(e);
    if (code === "BULK_ENROLMENT_FAILED") {
      setRowErrors(bulkErrors((e as { details?: unknown }).details, messageForCode));
      setAlert(getApiErrorMessage(e));
      return;
    }
    if (code === "SESSION_NOT_BOOKABLE" || code === "SESSION_START_PASSED" || code === "SESSION_OVERDUE") {
      toast.error(getApiErrorMessage(e));
      onDone();
      return;
    }
    const only = selected.size === 1 ? [...selected.keys()][0] : null;
    if (only) setRowErrors(new Map([[only, getApiErrorMessage(e) ?? "Can't be booked"]]));
    setAlert(getApiErrorMessage(e));
  };

  const send = (answer?: WarningAcknowledgement) => {
    const ids = [...selected.keys()];
    if (ids.length === 0) return;
    setAlert(null);
    setRowErrors(new Map());
    resend.current = (next) => send(next);
    const ack = answer ? { acknowledgement: answer } : {};
    const onSuccess = () => {
      warnings.clear();
      requestId.current = null;
      toast.success(ids.length === 1 ? "Applicant booked" : `${ids.length} applicants booked`);
      onDone();
    };
    if (ids.length === 1) {
      requestId.current ??= crypto.randomUUID();
      one.mutate({ requestId: requestId.current, applicationId: ids[0], ...ack }, { onSuccess, onError });
    } else {
      many.mutate({ applicationIds: ids, ...ack }, { onSuccess, onError });
    }
  };

  const items = results.data ?? [];
  const hidden = [...selected.values()].filter((a) => !items.some((i) => i.id === a.id));
  const row = (app: PracticalEligibleApplication) => (
    <li key={app.id} className="flex items-start gap-3 border-b py-2 last:border-b-0">
      <Checkbox
        id={`pa-${app.id}`}
        checked={selected.has(app.id)}
        onCheckedChange={(on) => toggle(app, on === true)}
        disabled={pending || (!selected.has(app.id) && selected.size >= MAX_BULK_ENROL)}
        className="mt-1"
      />
      <Label htmlFor={`pa-${app.id}`} className="grid flex-1 gap-0.5 font-normal">
        <span className="font-medium">{app.applicant.nameWithInitials}</span>
        <span className="text-muted-foreground font-mono text-xs">
          {app.applicationNumber}
          {app.applicationType ? ` · ${app.applicationType.name}` : ""}
        </span>
        {rowErrors.get(app.id) && <span className="text-destructive text-xs">{rowErrors.get(app.id)}</span>}
      </Label>
    </li>
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 px-4">
      <div className="relative">
        <SearchIcon className="text-muted-foreground absolute top-2.5 left-2.5 size-4" aria-hidden />
        <Input
          aria-label="Search by application number or name"
          placeholder="Application number or name"
          className="pl-8"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          maxLength={100}
        />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {results.isPending ? (
          <div className="grid gap-2" aria-busy="true">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
            <span className="sr-only">Loading applications</span>
          </div>
        ) : results.isError ? (
          <div className="flex items-center gap-3 rounded-md border border-dashed p-4 text-sm">
            Couldn&apos;t load the applications.
            <Button variant="outline" size="sm" onClick={() => results.refetch()}>
              Retry
            </Button>
          </div>
        ) : items.length === 0 && hidden.length === 0 ? (
          <p className="text-muted-foreground rounded-md border border-dashed p-4 text-center text-sm">
            {search.trim()
              ? "No open application with this class matches."
              : `No open applications with class ${session.vehicleClass.code} to book.`}
          </p>
        ) : (
          <ul>
            {hidden.map(row)}
            {items.map(row)}
          </ul>
        )}
      </div>
      {alert && (
        <p role="alert" className="border-destructive/40 text-destructive rounded-md border p-3 text-sm">
          {alert}
        </p>
      )}
      <SheetFooter className="flex-row items-center justify-between px-0">
        <span className="text-muted-foreground text-sm">
          {selected.size} selected{selected.size >= MAX_BULK_ENROL ? ` (up to ${MAX_BULK_ENROL} at once)` : ""}
        </span>
        <div className="flex gap-2">
          <Button variant="outline" onClick={onDone} disabled={pending}>
            Cancel
          </Button>
          <Button onClick={() => send()} disabled={pending || selected.size === 0}>
            {pending ? <Loader2Icon className="animate-spin" /> : <UserPlusIcon />}
            {selected.size > 1 ? `Book ${selected.size}` : "Book"}
          </Button>
        </div>
      </SheetFooter>
      <TrainingWarningsDialog
        state={warnings}
        pending={pending}
        confirmLabel="Book anyway"
        onConfirm={(answer) => resend.current?.(answer)}
      />
    </div>
  );
};

export const AddApplicantsSheet = ({
  session,
  open,
  onOpenChange,
}: {
  session: PracticalSessionDetail;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) => (
  <Sheet open={open} onOpenChange={onOpenChange}>
    <SheetContent className="flex w-full flex-col sm:max-w-lg">
      <SheetHeader>
        <SheetTitle>Book applicants</SheetTitle>
        <SheetDescription>
          Open applications of {session.branch.name} with class {session.vehicleClass.code}. Booking several is all or
          nothing. Booked: {practicalBookedLabel(session)}.
        </SheetDescription>
      </SheetHeader>
      {open && <AddApplicantsForm session={session} onDone={() => onOpenChange(false)} />}
    </SheetContent>
  </Sheet>
);

// ── Cancel a booking ───────────────────────────────────────────────────────

const CancelBookingForm = ({
  sessionId,
  participant,
  onDone,
}: {
  sessionId: string;
  participant: PracticalParticipant;
  onDone: () => void;
}) => {
  const cancel = useCancelPracticalParticipant(sessionId);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string>();

  const submit = () => {
    if (!reason.trim()) {
      setError("Give a reason");
      return;
    }
    setError(undefined);
    cancel.mutate(
      { participantId: participant.id, reason: reason.trim() },
      {
        onSuccess: () => {
          toast.success("Booking cancelled");
          onDone();
        },
        onError: (e) => {
          if (closeOnStale(e, onDone)) return;
          if (FIELD_CODES.has(getApiErrorCode(e) ?? "")) setError(getApiErrorMessage(e) ?? undefined);
        },
      },
    );
  };

  return (
    <div className="grid gap-4">
      <div className="grid gap-2">
        <Label htmlFor="pcb-reason">Reason</Label>
        <Textarea
          id="pcb-reason"
          rows={2}
          maxLength={500}
          placeholder="e.g. Asked to come another day"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          disabled={cancel.isPending}
          {...errorProps("pcb-reason-error", error)}
        />
        <FieldError id="pcb-reason-error" message={error} />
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
  sessionId,
  participant,
  onOpenChange,
}: {
  sessionId: string;
  participant: PracticalParticipant | null;
  onOpenChange: (open: boolean) => void;
}) => (
  <Dialog open={Boolean(participant)} onOpenChange={onOpenChange}>
    <DialogContent className="sm:max-w-md">
      <DialogHeader>
        <DialogTitle>Cancel {participant?.application.nameWithInitials}&apos;s booking?</DialogTitle>
        <DialogDescription>The class then shows as needing a new booking.</DialogDescription>
      </DialogHeader>
      {participant && (
        <CancelBookingForm
          key={participant.id}
          sessionId={sessionId}
          participant={participant}
          onDone={() => onOpenChange(false)}
        />
      )}
    </DialogContent>
  </Dialog>
);

// ── Move a booking ─────────────────────────────────────────────────────────

const targetFilters = (classCode: string): PracticalSessionFilters => ({
  from: todayInColombo(),
  to: null,
  status: "SCHEDULED",
  vehicleClassCode: classCode,
  vehicleId: null,
  instructorProfileId: null,
  assignment: null,
  overdue: false,
  bookable: true,
  page: 1,
  pageSize: 50,
});

const MoveBookingForm = ({
  session,
  participant,
  onDone,
}: {
  session: PracticalSessionDetail;
  participant: PracticalParticipant;
  onDone: () => void;
}) => {
  const move = useReschedulePracticalParticipant(session.id);
  const router = useRouter();
  const targets = usePracticalSessions(targetFilters(session.vehicleClass.code), true, session.branch.id);
  const [targetId, setTargetId] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<{ target?: string; reason?: string }>({});
  const warnings = useTrainingWarnings();
  const resend = useRef<((answer: WarningAcknowledgement) => void) | null>(null);
  const options = (targets.data?.items ?? []).filter((s) => s.id !== session.id);

  const send = (answer?: WarningAcknowledgement) => {
    if (!targetId) return;
    resend.current = (next) => send(next);
    move.mutate(
      {
        participantId: participant.id,
        targetSessionId: targetId,
        reason: reason.trim(),
        ...(answer ? { acknowledgement: answer } : {}),
      },
      {
        onSuccess: (detail) => {
          warnings.clear();
          toast.success(`Moved to ${formatSessionTime(detail.scheduledStartAt, detail.scheduledEndAt)}`);
          onDone();
          router.push(practicalSessionDetail(detail.id));
        },
        onError: (e) => {
          if (warnings.capture(e) || closeOnStale(e, onDone)) return;
          if (FIELD_CODES.has(getApiErrorCode(e) ?? "")) setErrors({ reason: getApiErrorMessage(e) ?? undefined });
        },
      },
    );
  };

  const submit = () => {
    const next: typeof errors = {};
    if (!targetId) next.target = "Choose a session";
    if (!reason.trim()) next.reason = "Give a reason";
    setErrors(next);
    if (Object.keys(next).length === 0) send();
  };

  return (
    <div className="grid gap-4">
      <div className="grid gap-2">
        <span className="text-sm font-medium" id="pmb-target-label">
          Move to
        </span>
        {targets.isPending ? (
          <Skeleton className="h-24 w-full" />
        ) : targets.isError ? (
          <div className="flex items-center gap-3 rounded-md border border-dashed p-4 text-sm">
            Couldn&apos;t load the sessions.
            <Button variant="outline" size="sm" onClick={() => targets.refetch()}>
              Retry
            </Button>
          </div>
        ) : options.length === 0 ? (
          <p className="text-muted-foreground rounded-md border border-dashed p-4 text-center text-sm">
            No other open class {session.vehicleClass.code} sessions in {session.branch.name}.
          </p>
        ) : (
          <RadioGroup
            value={targetId ?? ""}
            onValueChange={setTargetId}
            aria-labelledby="pmb-target-label"
            aria-describedby={errors.target ? "pmb-target-error" : undefined}
            disabled={move.isPending}
            className="max-h-64 overflow-y-auto"
          >
            {options.map((s) => (
              <Label
                key={s.id}
                htmlFor={`pmb-${s.id}`}
                className="flex items-start gap-3 rounded-md border p-3 font-normal"
              >
                <RadioGroupItem id={`pmb-${s.id}`} value={s.id} className="mt-0.5" />
                <span className="grid gap-0.5">
                  <span className="font-medium">{formatSessionTime(s.scheduledStartAt, s.scheduledEndAt)}</span>
                  <span className="text-muted-foreground text-xs">
                    {[s.vehicle?.registrationNumber, s.assignment?.instructor.fullName, `Booked ${practicalBookedLabel(s)}`]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
                {s.isFull && <Badge variant="secondary">Full</Badge>}
              </Label>
            ))}
          </RadioGroup>
        )}
        <FieldError id="pmb-target-error" message={errors.target} />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="pmb-reason">Reason</Label>
        <Textarea
          id="pmb-reason"
          rows={2}
          maxLength={500}
          placeholder="e.g. Asked for a weekend session"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          disabled={move.isPending}
          {...errorProps("pmb-reason-error", errors.reason)}
        />
        <FieldError id="pmb-reason-error" message={errors.reason} />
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
      <TrainingWarningsDialog
        state={warnings}
        pending={move.isPending}
        confirmLabel="Move anyway"
        onConfirm={(answer) => resend.current?.(answer)}
      />
    </div>
  );
};

export const MoveBookingDialog = ({
  session,
  participant,
  onOpenChange,
}: {
  session: PracticalSessionDetail;
  participant: PracticalParticipant | null;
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
          session={session}
          participant={participant}
          onDone={() => onOpenChange(false)}
        />
      )}
    </DialogContent>
  </Dialog>
);
