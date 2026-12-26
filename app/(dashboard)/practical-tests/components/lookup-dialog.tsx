"use client";

import { useCallback, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeftIcon, CameraIcon, CameraOffIcon, Loader2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { CameraScanner } from "@/components/common/qr-camera-scanner";
import { useActiveBranch } from "@/components/branches/active-branch-provider";
import { usePracticalTestLookup } from "@/hooks/practical-tests/usePracticalTestMutations";
import { ApiError } from "@/lib/api/client";
import { getApiErrorCode, getApiErrorMessage, isGloballyHandledError } from "@/lib/api/error-messages";
import { formatCalendarDate } from "@/lib/dates";
import { scanErrorMessage, scanLookupInput } from "@/lib/licence-applications";
import { queryKeys } from "@/shared/constants/query-keys";
import { TrialDayCard } from "./candidate-card";

/** Finds the applicant (Student ID or application number); read-only. */
const LookupForm = ({ date, onFound }: { date: string; onFound: (applicationId: string) => void }) => {
  const lookup = usePracticalTestLookup();
  const queryClient = useQueryClient();
  const { branch } = useActiveBranch();
  // The camera can report several reads before a re-render: one lookup at a time.
  const busy = useRef(false);
  const [text, setText] = useState("");
  const [camera, setCamera] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const find = useCallback(
    (raw: string) => {
      const input = scanLookupInput(raw);
      if (!input) return setError("Scan the card or type the application number.");
      if (busy.current) return;
      busy.current = true;
      setError(null);
      setCamera(false);
      lookup.mutate(
        { ...input, date },
        {
          onSuccess: (card) => {
            // Shown straight away; commands refresh it from the trial-day endpoint.
            queryClient.setQueryData(queryKeys.practicalTests.trialDay(card.application.id, card.date), card);
            onFound(card.application.id);
          },
          onError: (e) => {
            if (isGloballyHandledError(e)) return;
            const status = e instanceof ApiError ? e.status : undefined;
            setError(
              status === 404
                ? "No application with this card or number in this branch. Working in another branch? Switch branch and try again."
                : (scanErrorMessage(getApiErrorCode(e), status) ?? getApiErrorMessage(e)),
            );
          },
          onSettled: () => {
            busy.current = false;
          },
        },
      );
    },
    [date, lookup, onFound, queryClient],
  );

  const onCameraCode = useCallback((code: string) => find(code), [find]);

  return (
    <div className="grid gap-4">
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          find(text);
        }}
      >
        <Input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Scan, or type the application number (LA-…)"
          aria-label="Student Training ID or application number"
          autoComplete="off"
          autoFocus
          maxLength={100}
          className="min-w-56 flex-1"
          disabled={lookup.isPending}
        />
        <Button type="submit" disabled={lookup.isPending}>
          {lookup.isPending && <Loader2Icon className="animate-spin" />}
          Find
        </Button>
        <Button type="button" variant="outline" onClick={() => setCamera((c) => !c)}>
          {camera ? <CameraOffIcon /> : <CameraIcon />}
          {camera ? "Stop camera" : "Use camera"}
        </Button>
      </form>
      {camera && <CameraScanner onCode={onCameraCode} />}
      <div aria-live="polite">
        {error && (
          <p role="alert" className="text-destructive text-sm">
            {error}
          </p>
        )}
      </div>
      <p className="text-muted-foreground text-xs">
        Only {branch?.name ?? "this branch"}&apos;s applications are found. Finding someone records nothing.
      </p>
    </div>
  );
};

/** Scan or type a number, then record on the trial-day card for `date`. */
export const LookupDialog = ({
  date,
  open,
  onOpenChange,
}: {
  date: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) => {
  const [found, setFound] = useState<string | null>(null);
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) setFound(null);
        onOpenChange(o);
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{found ? "Trial day" : "Scan / enter number"}</DialogTitle>
          <DialogDescription>Practical tests on {formatCalendarDate(date)}.</DialogDescription>
        </DialogHeader>
        {open &&
          (found ? (
            <div className="grid gap-4">
              <Button variant="ghost" size="sm" className="-ml-2 w-fit" onClick={() => setFound(null)}>
                <ArrowLeftIcon />
                Find another applicant
              </Button>
              <TrialDayCard applicationId={found} date={date} />
            </div>
          ) : (
            <LookupForm date={date} onFound={setFound} />
          ))}
      </DialogContent>
    </Dialog>
  );
};

/** The card opened from a list row. */
export const TrialDayDialog = ({
  target,
  onOpenChange,
}: {
  target: { applicationId: string; date: string; name: string } | null;
  onOpenChange: (open: boolean) => void;
}) => (
  <Dialog open={Boolean(target)} onOpenChange={onOpenChange}>
    <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
      <DialogHeader>
        <DialogTitle>Trial day</DialogTitle>
        <DialogDescription>{target ? `${target.name} · ${formatCalendarDate(target.date)}` : ""}</DialogDescription>
      </DialogHeader>
      {target && <TrialDayCard key={`${target.applicationId}-${target.date}`} applicationId={target.applicationId} date={target.date} />}
    </DialogContent>
  </Dialog>
);
