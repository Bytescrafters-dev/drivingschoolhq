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
import { ApplicationStatusBadge } from "@/components/licence-applications/application-badges";
import { useEligibleApplications } from "@/hooks/theory-training/useTheoryTraining";
import { useWalkIn } from "@/hooks/theory-training/useTheoryMutations";
import { getApiErrorCode, getApiErrorMessage, isGloballyHandledError } from "@/lib/api/error-messages";
import { capacityWarning, theoryAckFields, type TheoryAck } from "@/lib/theory-training";
import type { EligibleApplication } from "@/types/theory-training";
import { AcknowledgeDialog } from "./confirm-dialog";

const WalkInForm = ({
  sessionId,
  onDone,
  onBusyChange,
}: {
  sessionId: string;
  onDone: () => void;
  onBusyChange: (busy: boolean) => void;
}) => {
  const [search, setSearch] = useState("");
  const [debounced] = useDebounce(search, 300);
  const results = useEligibleApplications(sessionId, debounced, true);
  const walkIn = useWalkIn(sessionId);
  const [selected, setSelected] = useState<EligibleApplication | null>(null);
  const [markAttended, setMarkAttended] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [ack, setAck] = useState<string | null>(null);
  // Agreed so far (capacity, training warnings): a resend keeps both.
  const sent = useRef<TheoryAck>({});
  const warnings = useTrainingWarnings();

  const done = () => {
    onBusyChange(false);
    onDone();
  };

  const send = (opts: TheoryAck) => {
    sent.current = opts;
    if (!selected) {
      setError("Choose an application");
      return;
    }
    setError(null);
    onBusyChange(true);
    walkIn.mutate(
      {
        // A fresh id per attempt (the acknowledged resend is a new action).
        requestId: crypto.randomUUID(),
        applicationId: selected.id,
        markAttended,
        ...theoryAckFields(opts),
      },
      {
        onSuccess: () => {
          setAck(null);
          warnings.clear();
          toast.success(
            `${selected.nameWithInitials} added as a walk-in${markAttended ? " and marked present" : ""}`,
          );
          done();
        },
        onError: (e) => {
          if (warnings.capture(e)) {
            setAck(null);
            return;
          }
          if (getApiErrorCode(e) === "SESSION_CAPACITY_EXCEEDED" && !opts.capacity) {
            setAck(capacityWarning((e as { details?: unknown }).details));
            return;
          }
          setAck(null);
          if (isGloballyHandledError(e)) done();
          else setError(getApiErrorMessage(e));
        },
        onSettled: () => onBusyChange(false),
      },
    );
  };

  const items = results.data ?? [];
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="px-4 pb-2">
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
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4">
        {results.isPending ? (
          <div className="grid gap-2 py-2" aria-busy="true">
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
        ) : items.length === 0 ? (
          <p className="text-muted-foreground py-8 text-center text-sm">
            {debounced.trim() ? "No open applications match." : "No open applications to add."}
          </p>
        ) : (
          <RadioGroup
            value={selected?.id ?? ""}
            onValueChange={(id) => {
              setSelected(items.find((a) => a.id === id) ?? null);
              setError(null);
            }}
            disabled={walkIn.isPending}
            aria-label="Application"
            className="gap-0"
            aria-busy={results.isFetching}
          >
            {items.map((app) => (
              <Label
                key={app.id}
                htmlFor={`walkin-${app.id}`}
                className="flex cursor-pointer items-start gap-3 border-b py-2.5 font-normal last:border-b-0"
              >
                <RadioGroupItem id={`walkin-${app.id}`} value={app.id} className="mt-0.5" />
                <span className="grid gap-0.5">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{app.nameWithInitials}</span>
                    <span className="font-mono text-xs">{app.applicationNumber}</span>
                    <ApplicationStatusBadge status={app.status} />
                  </span>
                  {app.applicationType?.name && (
                    <span className="text-muted-foreground text-xs">{app.applicationType.name}</span>
                  )}
                </span>
              </Label>
            ))}
          </RadioGroup>
        )}
      </div>
      <div className="grid gap-3 border-t p-4">
        <div className="flex items-center gap-2">
          <Checkbox
            id="walkin-attended"
            checked={markAttended}
            onCheckedChange={(v) => setMarkAttended(v === true)}
            disabled={walkIn.isPending}
          />
          <Label htmlFor="walkin-attended" className="font-normal">
            Mark present now
          </Label>
        </div>
        {error && (
          <p role="alert" className="text-destructive text-sm">
            {error}
          </p>
        )}
      </div>
      <SheetFooter className="border-t sm:flex-row sm:justify-end">
        <Button variant="outline" onClick={done} disabled={walkIn.isPending}>
          Cancel
        </Button>
        <Button onClick={() => send({})} disabled={walkIn.isPending}>
          {walkIn.isPending ? <Loader2Icon className="animate-spin" /> : <UserPlusIcon />}
          Add walk-in
        </Button>
      </SheetFooter>
      <AcknowledgeDialog
        open={Boolean(ack)}
        title="This session is full"
        description={ack ?? ""}
        confirmLabel="Add anyway"
        pending={walkIn.isPending}
        onConfirm={() => send({ ...sent.current, capacity: true })}
        onCancel={() => setAck(null)}
      />
      <TrainingWarningsDialog
        state={warnings}
        pending={walkIn.isPending}
        confirmLabel="Add anyway"
        onConfirm={(answer) => send({ ...sent.current, answer })}
      />
    </div>
  );
};

/** Add an applicant who arrived without a booking (or without their card). */
export const WalkInSheet = ({
  sessionId,
  open,
  onOpenChange,
}: {
  sessionId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) => {
  const [busy, setBusy] = useState(false);
  return (
    <Sheet open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <SheetContent className="flex w-full flex-col gap-0 sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>Add a walk-in</SheetTitle>
          <SheetDescription>
            The same rules as booking apply. Use this when the applicant doesn&apos;t have their card.
          </SheetDescription>
        </SheetHeader>
        {open && <WalkInForm sessionId={sessionId} onDone={() => onOpenChange(false)} onBusyChange={setBusy} />}
      </SheetContent>
    </Sheet>
  );
};
