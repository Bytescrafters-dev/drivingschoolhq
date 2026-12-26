"use client";

import { useRef, useState } from "react";
import { CheckCircle2Icon, Loader2Icon, XCircleIcon } from "lucide-react";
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
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { FieldError, errorProps } from "@/components/common/field-error";
import { FormErrorAlert } from "@/components/common/form-feedback";
import { TrainingWarningsDialog, useTrainingWarnings } from "@/components/common/training-warnings-dialog";
import { useQueryClient, type UseQueryResult } from "@tanstack/react-query";
import {
  useReschedulePracticalTest,
  useSchedulePracticalTests,
} from "@/hooks/practical-tests/usePracticalTestMutations";
import { usePracticalTestReadinessOn } from "@/hooks/practical-tests/usePracticalTests";
import { getApiErrorCode, getApiErrorMessage, isGloballyHandledError } from "@/lib/api/error-messages";
import { formatCalendarDate, isValidCalendarDate, todayInColombo } from "@/lib/dates";
import {
  EMPTY_DETAILS,
  EMPTY_VEHICLE,
  LIMITS,
  detailsInput,
  detailsIssues,
  detailsOf,
  vehicleFormOf,
  vehicleInput,
  vehicleIssue,
  type DetailsForm,
  type VehicleForm,
} from "@/lib/practical-tests";
import { isAcknowledgementError, type WarningAcknowledgement } from "@/lib/training-warnings";
import { MAX_SCHEDULE_CLASSES, testConditionLabel } from "@/shared/constants/practical-tests";
import type {
  PracticalTestAttempt,
  PracticalTestClassRow,
  PracticalTestReadiness,
  ScheduleTestsInput,
} from "@/types/practical-test";
import { RestrictionFlags } from "./practical-test-badges";
import { DetailsFields, VehicleFields } from "./practical-test-fields";

/** Field errors the form shows next to the date. */
const DATE_CODES = new Set(["PRACTICAL_TEST_DATE_IN_PAST", "VALIDATION_FAILED"]);

/** One request id per payload: the same request may be retried; a changed one is new. */
const useRequestId = () => {
  const ref = useRef<{ key: string; id: string } | null>(null);
  return (payload: unknown) => {
    const key = JSON.stringify(payload);
    if (ref.current?.key !== key) ref.current = { key, id: crypto.randomUUID() };
    return ref.current.id;
  };
};

type ReadinessQuery = UseQueryResult<PracticalTestReadiness>;

/** One class's readiness on a date: blockers stop scheduling, warnings are acknowledged when saving. */
const ReadinessLine = ({ query, classId, date }: { query: ReadinessQuery | undefined; classId: string; date: string }) => {
  if (!isValidCalendarDate(date) || !query) return null;
  if (query.isPending) return <Skeleton className="h-5 w-56" />;
  if (query.isError) {
    return (
      <p className="text-muted-foreground text-xs">
        Couldn&apos;t check readiness. It&apos;s checked again when you save.{" "}
        <button type="button" className="underline" onClick={() => query.refetch()}>
          Retry
        </button>
      </p>
    );
  }
  const r = query.data.classes.find((c) => c.applicationVehicleClassId === classId);
  if (!r) return null;
  return (
    <div className="grid gap-1 text-xs">
      {r.blockers.length > 0 ? (
        <ul className="grid gap-0.5 text-red-700 dark:text-red-400">
          {r.blockers.map((b) => (
            <li key={b.code} className="flex items-start gap-1">
              <XCircleIcon className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              {testConditionLabel(b.code)}
            </li>
          ))}
        </ul>
      ) : (
        <span className="flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
          <CheckCircle2Icon className="size-3.5" aria-hidden />
          No recorded blockers on {formatCalendarDate(date)}
        </span>
      )}
      {r.warnings.length > 0 && (
        <span className="text-amber-700 dark:text-amber-400">
          To acknowledge: {r.warnings.map((w) => testConditionLabel(w.code)).join("; ")}
        </span>
      )}
      {r.permit?.earliestPracticalTestDate && (
        <span className="text-muted-foreground">
          Earliest by age and waiting period: {formatCalendarDate(r.permit.earliestPracticalTestDate)}
          {r.permit.effectiveExpiryDate ? ` · permit until ${formatCalendarDate(r.permit.effectiveExpiryDate)}` : ""}
        </span>
      )}
      <RestrictionFlags restrictions={r.vehicleRestrictions} />
    </div>
  );
};

/** Whether the readiness shows blockers for the class on the date. */
const isBlocked = (query: ReadinessQuery | undefined, classId: string) =>
  Boolean(query?.data?.classes.find((c) => c.applicationVehicleClassId === classId)?.blockers.length);

// ── Schedule ───────────────────────────────────────────────────────────────

const ScheduleForm = ({
  applicationId,
  classes,
  initialClassId,
  onDone,
}: {
  applicationId: string;
  classes: PracticalTestClassRow[];
  initialClassId: string | null;
  onDone: () => void;
}) => {
  const today = todayInColombo();
  const queryClient = useQueryClient();
  const schedule = useSchedulePracticalTests(applicationId);
  const requestIdFor = useRequestId();
  const warnings = useTrainingWarnings();
  const [selected, setSelected] = useState<Set<string>>(
    () => new Set(initialClassId ? [initialClassId] : classes.length === 1 ? [classes[0].applicationVehicleClassId] : []),
  );
  const [sameDate, setSameDate] = useState(true);
  const [date, setDate] = useState(today);
  const [dates, setDates] = useState<Record<string, string>>({});
  const [details, setDetails] = useState<DetailsForm>(EMPTY_DETAILS);
  const [vehicle, setVehicle] = useState<VehicleForm>(EMPTY_VEHICLE);
  const [errors, setErrors] = useState<{ classes?: string; date?: string; vehicle?: string } & Partial<Record<keyof DetailsForm, string>>>({});
  const chosen = classes.filter((c) => selected.has(c.applicationVehicleClassId));
  const dateOf = (id: string) => (sameDate ? date : (dates[id] ?? date));
  const readiness = usePracticalTestReadinessOn(applicationId, chosen.map((c) => dateOf(c.applicationVehicleClassId)));
  const single = chosen.length === 1 ? chosen[0] : null;

  const payload = (): Omit<ScheduleTestsInput, "requestId" | "acknowledgement"> => ({
    classes: chosen.map((c) => ({
      applicationVehicleClassId: c.applicationVehicleClassId,
      scheduledDate: dateOf(c.applicationVehicleClassId),
      ...detailsInput(details),
      ...(single && vehicleInput(vehicle) ? { vehicle: vehicleInput(vehicle) } : {}),
    })),
  });

  const send = (answer?: WarningAcknowledgement) => {
    const body = payload();
    schedule.mutate(
      { requestId: requestIdFor(body), ...body, ...(answer ? { acknowledgement: answer } : {}) },
      {
        onSuccess: (result) => {
          warnings.clear();
          toast.success(`Practical test${result.attemptIds.length === 1 ? "" : "s"} scheduled`);
          onDone();
        },
        onError: (e) => {
          if (warnings.capture(e)) return;
          if (isGloballyHandledError(e)) return onDone();
          // The facts may have changed: check readiness again.
          void queryClient.invalidateQueries({ queryKey: ["applications", "practical-test-readiness", applicationId] });
          if (DATE_CODES.has(getApiErrorCode(e) ?? "")) setErrors({ date: getApiErrorMessage(e) ?? undefined });
        },
      },
    );
  };

  const submit = () => {
    const next: typeof errors = { ...detailsIssues(details) };
    if (chosen.length === 0) next.classes = "Choose at least one class";
    if (chosen.length > MAX_SCHEDULE_CLASSES) next.classes = `At most ${MAX_SCHEDULE_CLASSES} classes at a time`;
    const badDate = chosen.some((c) => {
      const d = dateOf(c.applicationVehicleClassId);
      return !isValidCalendarDate(d) || d < today;
    });
    if (badDate) next.date = "Choose a date from today";
    if (single) {
      const v = vehicleIssue(vehicle, false);
      if (v) next.vehicle = v;
    }
    setErrors(next);
    if (Object.values(next).some(Boolean)) return;
    send();
  };

  const anyBlocked = chosen.some((c) => isBlocked(readiness.get(dateOf(c.applicationVehicleClassId)), c.applicationVehicleClassId));
  const alertError =
    schedule.error && !isAcknowledgementError(schedule.error) && !DATE_CODES.has(getApiErrorCode(schedule.error) ?? "")
      ? schedule.error
      : null;

  return (
    <div className="grid gap-4">
      <fieldset className="grid gap-2" aria-describedby={errors.classes ? "pts-classes-error" : undefined}>
        <legend className="mb-1 text-sm font-medium">Classes</legend>
        {classes.map((c) => {
          const id = c.applicationVehicleClassId;
          const on = selected.has(id);
          return (
            <div key={id} className="grid gap-2 rounded-md border p-3">
              <div className="flex flex-wrap items-center gap-3">
                <Checkbox
                  id={`pts-class-${id}`}
                  checked={on}
                  onCheckedChange={(v) =>
                    setSelected((prev) => {
                      const next = new Set(prev);
                      if (v === true) next.add(id);
                      else next.delete(id);
                      return next;
                    })
                  }
                  disabled={schedule.isPending}
                />
                <Label htmlFor={`pts-class-${id}`} className="font-medium">
                  Class {c.vehicleClassCode}
                  {c.counts.appointments > 0 && (
                    <span className="text-muted-foreground ml-1 font-normal">· reattempt</span>
                  )}
                </Label>
                {on && !sameDate && (
                  <Input
                    type="date"
                    aria-label={`Date for class ${c.vehicleClassCode}`}
                    className="ml-auto w-40"
                    min={today}
                    value={dates[id] ?? date}
                    onChange={(e) => setDates((d) => ({ ...d, [id]: e.target.value }))}
                    disabled={schedule.isPending}
                  />
                )}
              </div>
              {on && (
                <ReadinessLine query={readiness.get(dateOf(id))} classId={id} date={dateOf(id)} />
              )}
            </div>
          );
        })}
        <FieldError id="pts-classes-error" message={errors.classes} />
      </fieldset>

      <div className="grid gap-2">
        <div className="flex flex-wrap items-end gap-3">
          {sameDate && (
            <div className="grid gap-1.5">
              <Label htmlFor="pts-date">Appointment date</Label>
              <Input
                id="pts-date"
                type="date"
                className="w-44"
                min={today}
                value={date}
                onChange={(e) => setDate(e.target.value)}
                disabled={schedule.isPending}
                {...errorProps("pts-date-error", errors.date)}
              />
            </div>
          )}
          {chosen.length > 1 && (
            <Label htmlFor="pts-same" className="flex items-center gap-2 pb-2 font-normal">
              <Checkbox id="pts-same" checked={sameDate} onCheckedChange={(v) => setSameDate(v === true)} />
              Same date for all
            </Label>
          )}
        </div>
        <FieldError id="pts-date-error" message={errors.date} />
        <p className="text-muted-foreground text-xs">
          Record the date the DMT gave. The system never books with the DMT.
        </p>
      </div>

      <details className="rounded-md border p-3">
        <summary className="cursor-pointer text-sm font-medium">Optional details{single ? " and vehicle" : ""}</summary>
        <div className="mt-3 grid gap-4">
          <DetailsFields idPrefix="pts" value={details} onChange={setDetails} errors={errors} disabled={schedule.isPending} />
          {chosen.length > 1 && <p className="text-muted-foreground text-xs">These details apply to every class chosen.</p>}
          {single && (
            <VehicleFields
              idPrefix="pts"
              value={vehicle}
              onChange={setVehicle}
              error={errors.vehicle}
              disabled={schedule.isPending}
              vehicleClassCode={single.vehicleClassCode}
              allowNone
            />
          )}
        </div>
      </details>

      <FormErrorAlert error={alertError} />
      <DialogFooter>
        <Button variant="outline" onClick={onDone} disabled={schedule.isPending}>
          Cancel
        </Button>
        <Button onClick={submit} disabled={schedule.isPending || anyBlocked}>
          {schedule.isPending && <Loader2Icon className="animate-spin" />}
          Schedule
        </Button>
      </DialogFooter>
      <TrainingWarningsDialog state={warnings} pending={schedule.isPending} confirmLabel="Schedule anyway" onConfirm={send} />
    </div>
  );
};

/** Schedule (or reattempt) one or more classes; only ACTIVE applications. */
export const ScheduleTestDialog = ({
  applicationId,
  classes,
  initialClassId = null,
  open,
  onOpenChange,
}: {
  applicationId: string;
  /** Classes that can be scheduled (no open appointment, not passed). */
  classes: PracticalTestClassRow[];
  initialClassId?: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
      <DialogHeader>
        <DialogTitle>Schedule practical test</DialogTitle>
        <DialogDescription>
          One dated appointment per class. Readiness is checked for the date; it never says &ldquo;eligible&rdquo;.
        </DialogDescription>
      </DialogHeader>
      {open && <ScheduleForm applicationId={applicationId} classes={classes} initialClassId={initialClassId} onDone={() => onOpenChange(false)} />}
    </DialogContent>
  </Dialog>
);

// ── Reschedule ─────────────────────────────────────────────────────────────

const RescheduleForm = ({
  applicationId,
  attempt,
  onDone,
}: {
  applicationId: string;
  attempt: PracticalTestAttempt;
  onDone: () => void;
}) => {
  const today = todayInColombo();
  const reschedule = useReschedulePracticalTest(applicationId);
  const requestIdFor = useRequestId();
  const warnings = useTrainingWarnings();
  const [date, setDate] = useState(attempt.scheduledDate >= today ? attempt.scheduledDate : today);
  const [reason, setReason] = useState("");
  const [details, setDetails] = useState<DetailsForm>(() => detailsOf(attempt));
  const [changeVehicle, setChangeVehicle] = useState(false);
  const [vehicle, setVehicle] = useState<VehicleForm>(() => vehicleFormOf(attempt.vehicle));
  const [errors, setErrors] = useState<{ date?: string; reason?: string; vehicle?: string } & Partial<Record<keyof DetailsForm, string>>>({});
  const readiness = usePracticalTestReadinessOn(applicationId, [date]);

  const body = () => ({
    reason: reason.trim(),
    scheduledDate: date,
    ...detailsInput(details),
    ...(changeVehicle ? { vehicle: vehicleInput(vehicle) ?? null } : {}),
  });

  const send = (answer?: WarningAcknowledgement) => {
    const b = body();
    reschedule.mutate(
      { attemptId: attempt.id, requestId: requestIdFor(b), ...b, ...(answer ? { acknowledgement: answer } : {}) },
      {
        onSuccess: () => {
          warnings.clear();
          toast.success(`Class ${attempt.vehicleClassCode} rescheduled to ${formatCalendarDate(date)}`);
          onDone();
        },
        onError: (e) => {
          if (warnings.capture(e)) return;
          if (isGloballyHandledError(e)) return onDone();
          if (DATE_CODES.has(getApiErrorCode(e) ?? "")) setErrors({ date: getApiErrorMessage(e) ?? undefined });
        },
      },
    );
  };

  const submit = () => {
    const next: typeof errors = { ...detailsIssues(details) };
    if (!isValidCalendarDate(date) || date < today) next.date = "Choose a date from today";
    if (!reason.trim()) next.reason = "Give a reason";
    if (changeVehicle) {
      const v = vehicleIssue(vehicle, false);
      if (v) next.vehicle = v;
    }
    setErrors(next);
    if (!Object.values(next).some(Boolean)) send();
  };

  return (
    <div className="grid gap-4">
      <div className="grid gap-1.5">
        <Label htmlFor="ptr-date">New date</Label>
        <Input
          id="ptr-date"
          type="date"
          className="w-44"
          min={today}
          value={date}
          onChange={(e) => setDate(e.target.value)}
          disabled={reschedule.isPending}
          {...errorProps("ptr-date-error", errors.date)}
        />
        <FieldError id="ptr-date-error" message={errors.date} />
        <ReadinessLine query={readiness.get(date)} classId={attempt.applicationVehicleClassId} date={date} />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="ptr-reason">Reason</Label>
        <Textarea
          id="ptr-reason"
          rows={2}
          maxLength={LIMITS.reason}
          placeholder="e.g. The DMT moved the trial date"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          disabled={reschedule.isPending}
          {...errorProps("ptr-reason-error", errors.reason)}
        />
        <FieldError id="ptr-reason-error" message={errors.reason} />
      </div>
      <details className="rounded-md border p-3">
        <summary className="cursor-pointer text-sm font-medium">Details and vehicle</summary>
        <div className="mt-3 grid gap-4">
          <DetailsFields idPrefix="ptr" value={details} onChange={setDetails} errors={errors} disabled={reschedule.isPending} />
          <Label htmlFor="ptr-change-vehicle" className="flex items-center gap-2 font-normal">
            <Checkbox id="ptr-change-vehicle" checked={changeVehicle} onCheckedChange={(v) => setChangeVehicle(v === true)} />
            Change the vehicle (otherwise it&apos;s carried over)
          </Label>
          {changeVehicle && (
            <VehicleFields
              idPrefix="ptr"
              value={vehicle}
              onChange={setVehicle}
              error={errors.vehicle}
              disabled={reschedule.isPending}
              vehicleClassCode={attempt.vehicleClassCode}
              allowNone
            />
          )}
        </div>
      </details>
      <FormErrorAlert
        error={
          reschedule.error && !isAcknowledgementError(reschedule.error) && !DATE_CODES.has(getApiErrorCode(reschedule.error) ?? "")
            ? reschedule.error
            : null
        }
      />
      <DialogFooter>
        <Button variant="outline" onClick={onDone} disabled={reschedule.isPending}>
          Cancel
        </Button>
        <Button onClick={submit} disabled={reschedule.isPending}>
          {reschedule.isPending && <Loader2Icon className="animate-spin" />}
          Reschedule
        </Button>
      </DialogFooter>
      <TrainingWarningsDialog state={warnings} pending={reschedule.isPending} confirmLabel="Reschedule anyway" onConfirm={send} />
    </div>
  );
};

/** Cancels this appointment and creates a linked new one. */
export const RescheduleTestDialog = ({
  applicationId,
  attempt,
  onOpenChange,
}: {
  applicationId: string;
  attempt: PracticalTestAttempt | null;
  onOpenChange: (open: boolean) => void;
}) => (
  <Dialog open={Boolean(attempt)} onOpenChange={onOpenChange}>
    <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>Reschedule class {attempt?.vehicleClassCode} practical test</DialogTitle>
        <DialogDescription>
          This appointment is cancelled and a linked new one is created. History is kept.
        </DialogDescription>
      </DialogHeader>
      {attempt && <RescheduleForm key={attempt.id} applicationId={applicationId} attempt={attempt} onDone={() => onOpenChange(false)} />}
    </DialogContent>
  </Dialog>
);
