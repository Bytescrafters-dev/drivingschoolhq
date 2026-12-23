"use client";

import { useRef, useState } from "react";
import { useDebounce } from "use-debounce";
import { Loader2Icon, SearchIcon, UserPlusIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { TrainingWarningsDialog, useTrainingWarnings } from "@/components/common/training-warnings-dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { ApplicationStatusBadge } from "@/components/licence-applications/application-badges";
import { useEligibleApplications } from "@/hooks/theory-training/useTheoryTraining";
import {
  useEnrolParticipant,
  useEnrolParticipants,
} from "@/hooks/theory-training/useTheoryMutations";
import {
  getApiErrorCode,
  getApiErrorMessage,
  isGloballyHandledError,
  messageForCode,
} from "@/lib/api/error-messages";
import { bookedLabel, bulkErrors, capacityWarning, theoryAckFields, type TheoryAck } from "@/lib/theory-training";
import type { EligibleApplication, TheorySessionDetail } from "@/types/theory-training";
import { AcknowledgeDialog } from "./confirm-dialog";

const MAX_BULK = 50;

const AddApplicantsForm = ({
  session,
  onDone,
  onBusyChange,
}: {
  session: TheorySessionDetail;
  onDone: () => void;
  onBusyChange: (busy: boolean) => void;
}) => {
  const [search, setSearch] = useState("");
  const [debounced] = useDebounce(search, 300);
  const results = useEligibleApplications(session.id, debounced, true);
  // Selected applications, kept while the search changes.
  const [selected, setSelected] = useState<Map<string, EligibleApplication>>(new Map());
  const [rowErrors, setRowErrors] = useState<Map<string, string>>(new Map());
  const [alert, setAlert] = useState<string | null>(null);
  const [ack, setAck] = useState<string | null>(null);
  // Agreed so far (capacity, training warnings): a resend keeps both.
  const sent = useRef<TheoryAck>({});
  const warnings = useTrainingWarnings();
  const one = useEnrolParticipant(session.id);
  const many = useEnrolParticipants(session.id);
  const pending = one.isPending || many.isPending;

  const toggle = (app: EligibleApplication, on: boolean) => {
    setSelected((prev) => {
      const next = new Map(prev);
      if (on) next.set(app.id, app);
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

  const done = () => {
    onBusyChange(false);
    onDone();
  };

  const onError = (e: unknown, acknowledged: boolean, count: number) => {
    const code = getApiErrorCode(e);
    if (warnings.capture(e)) {
      setAck(null);
      return;
    }
    if (code === "SESSION_CAPACITY_EXCEEDED" && !acknowledged) {
      setAck(capacityWarning((e as { details?: unknown }).details, count));
      return;
    }
    setAck(null);
    if (isGloballyHandledError(e)) {
      done();
      return;
    }
    if (code === "BULK_ENROLMENT_FAILED") {
      setRowErrors(bulkErrors((e as { details?: unknown }).details, messageForCode));
      setAlert(getApiErrorMessage(e));
      return;
    }
    if (code === "SESSION_NOT_SCHEDULED" || code === "SESSION_OVERDUE" || code === "THEORY_SESSION_NOT_FOUND") {
      toast.error(getApiErrorMessage(e));
      done();
      return;
    }
    // A single booking: show the reason on its row too.
    const only = selected.size === 1 ? [...selected.keys()][0] : null;
    if (only) setRowErrors(new Map([[only, getApiErrorMessage(e) ?? "Can't be booked"]]));
    setAlert(getApiErrorMessage(e));
  };

  const send = (opts: TheoryAck) => {
    sent.current = opts;
    const acknowledged = Boolean(opts.capacity);
    const ids = [...selected.keys()];
    if (ids.length === 0) return;
    setAlert(null);
    setRowErrors(new Map());
    onBusyChange(true);
    const ackFlag = theoryAckFields(opts);
    const onSuccess = () => {
      setAck(null);
      warnings.clear();
      toast.success(ids.length === 1 ? "Applicant booked" : `${ids.length} applicants booked`);
      done();
    };
    const settle = { onSettled: () => onBusyChange(false) };
    if (ids.length === 1) {
      one.mutate(
        // A fresh id per attempt (the acknowledged resend is a new action).
        { requestId: crypto.randomUUID(), applicationId: ids[0], ...ackFlag },
        { onSuccess, onError: (e) => onError(e, acknowledged, 1), ...settle },
      );
    } else {
      many.mutate(
        { applicationIds: ids, ...ackFlag },
        { onSuccess, onError: (e) => onError(e, acknowledged, ids.length), ...settle },
      );
    }
  };

  const items = results.data ?? [];
  // Selected people not in the current results still show (so they can be removed).
  const hidden = [...selected.values()].filter((a) => !items.some((i) => i.id === a.id));
  const row = (app: EligibleApplication) => {
    const error = rowErrors.get(app.id);
    const checked = selected.has(app.id);
    return (
      <li key={app.id} className="grid gap-1 border-b py-2.5 last:border-b-0">
        <div className="flex items-start gap-3">
          <Checkbox
            id={`enrol-${app.id}`}
            checked={checked}
            onCheckedChange={(on) => toggle(app, on === true)}
            disabled={pending || (!checked && selected.size >= MAX_BULK)}
            className="mt-0.5"
            aria-invalid={error ? true : undefined}
          />
          <Label htmlFor={`enrol-${app.id}`} className="grid flex-1 gap-0.5 font-normal">
            <span className="flex flex-wrap items-center gap-2">
              <span className="font-medium">{app.nameWithInitials}</span>
              <span className="font-mono text-xs">{app.applicationNumber}</span>
              <ApplicationStatusBadge status={app.status} />
            </span>
            {app.applicationType?.name && (
              <span className="text-muted-foreground text-xs">{app.applicationType.name}</span>
            )}
          </Label>
        </div>
        {error && (
          <p role="alert" className="text-destructive pl-7 text-xs">
            {error}
          </p>
        )}
      </li>
    );
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="grid gap-3 px-4 pb-2">
        <div className="relative">
          <SearchIcon className="text-muted-foreground absolute top-2.5 left-2.5 size-4" aria-hidden />
          <Input
            type="search"
            placeholder="Search by application number or name"
            aria-label="Search applications"
            className="pl-8"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            autoFocus
          />
        </div>
        <p className="text-muted-foreground text-xs">
          Booked {bookedLabel(session)}. Drafts and applications on hold can be booked; no payment or documents
          are needed.
        </p>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-4">
        {results.isPending ? (
          <div className="grid gap-2 py-2" aria-busy="true">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
            <span className="sr-only">Loading applications</span>
          </div>
        ) : results.isError ? (
          <div className="flex items-center gap-3 rounded-md border border-dashed p-4 text-sm">
            Couldn&apos;t load the applications.
            <Button variant="outline" size="sm" onClick={() => results.refetch()} disabled={results.isFetching}>
              Retry
            </Button>
          </div>
        ) : (
          <ul aria-busy={results.isFetching}>
            {hidden.map(row)}
            {items.map(row)}
            {items.length === 0 && hidden.length === 0 && (
              <li className="text-muted-foreground py-8 text-center text-sm">
                {debounced.trim() ? "No open applications match." : "No open applications to book."}
              </li>
            )}
          </ul>
        )}
      </div>

      {alert && (
        <p role="alert" className="text-destructive mx-4 mt-2 rounded-md border border-destructive/40 p-3 text-sm">
          {alert}
        </p>
      )}
      <SheetFooter className="border-t sm:flex-row sm:items-center sm:justify-between">
        <span className="text-muted-foreground text-sm">
          {selected.size} selected{selected.size >= MAX_BULK ? ` (up to ${MAX_BULK} at once)` : ""}
        </span>
        <div className="flex gap-2">
          <Button variant="outline" onClick={done} disabled={pending}>
            Cancel
          </Button>
          <Button onClick={() => send({})} disabled={pending || selected.size === 0}>
            {pending ? <Loader2Icon className="animate-spin" /> : <UserPlusIcon />}
            {selected.size > 1 ? `Book ${selected.size}` : "Book"}
          </Button>
        </div>
      </SheetFooter>

      <AcknowledgeDialog
        open={Boolean(ack)}
        title="This session is full"
        description={ack ?? ""}
        confirmLabel="Book anyway"
        pending={pending}
        onConfirm={() => send({ ...sent.current, capacity: true })}
        onCancel={() => setAck(null)}
      />
      <TrainingWarningsDialog
        state={warnings}
        pending={pending}
        confirmLabel="Book anyway"
        onConfirm={(answer) => send({ ...sent.current, answer })}
      />
    </div>
  );
};

/** Book one or several open applications into the session. */
export const AddApplicantsSheet = ({
  session,
  open,
  onOpenChange,
}: {
  session: TheorySessionDetail;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) => {
  // Don't close mid-booking.
  const [busy, setBusy] = useState(false);
  return (
    <Sheet open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <SheetContent className="flex w-full flex-col gap-0 sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>Add applicants</SheetTitle>
          <SheetDescription>
            Several at once are booked together: if one can&apos;t join, nobody is booked and the reason shows next
            to them.
          </SheetDescription>
        </SheetHeader>
        {open && (
          <AddApplicantsForm session={session} onDone={() => onOpenChange(false)} onBusyChange={setBusy} />
        )}
      </SheetContent>
    </Sheet>
  );
};
