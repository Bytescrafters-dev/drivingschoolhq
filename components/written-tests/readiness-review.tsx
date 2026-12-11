"use client";

import { useState } from "react";
import { AlertTriangleIcon, BanIcon, CheckCircle2Icon, InfoIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { useExamReadiness } from "@/hooks/written-tests/useWrittenTests";
import { formatCalendarDate } from "@/lib/dates";
import { allAcknowledged, readinessView, warningDetail, type ReadinessView } from "@/lib/written-tests";
import type { ExamReadiness } from "@/types/written-test";

/**
 * Readiness for the chosen date: loaded fresh, or replaced by the copy a 409
 * returned (then everything must be reviewed again).
 */
export const useReadinessReview = (
  applicationId: string,
  date: string,
  { enabled, replacingAppointment }: { enabled: boolean; replacingAppointment: boolean },
) => {
  const query = useExamReadiness(applicationId, date, enabled);
  // A newer readiness from an error, for this date.
  const [override, setOverride] = useState<{ date: string; readiness: ExamReadiness } | null>(null);
  // Ticks belong to one reviewed fingerprint.
  const [ticks, setTicks] = useState<{ fingerprint: string; keys: Set<string> }>({ fingerprint: "", keys: new Set() });

  const readiness = override?.date === date ? override.readiness : query.data;
  const view: ReadinessView | null = enabled && readiness ? readinessView(readiness, replacingAppointment) : null;
  const ticked = view && ticks.fingerprint === view.fingerprint ? ticks.keys : new Set<string>();

  return {
    query,
    view,
    ticked,
    toggle: (key: string, on: boolean) => {
      if (!view) return;
      const keys = new Set(ticked);
      if (on) keys.add(key);
      else keys.delete(key);
      setTicks({ fingerprint: view.fingerprint, keys });
    },
    /** Use the readiness a 409 returned; ticks are cleared. */
    replace: (next: ExamReadiness) => {
      setOverride({ date, readiness: next });
      setTicks({ fingerprint: "", keys: new Set() });
    },
    /** Ready to send: loaded, nothing blocks, every required warning ticked. */
    ready: Boolean(view && view.clear && allAcknowledged(view, ticked)),
    /** The body fields to send with it. */
    reviewFields: () => ({
      acknowledgedWarningCodes: view ? view.toAcknowledge.filter((w) => ticked.has(w.key)).map((w) => w.key) : [],
      expectedReadinessFingerprint: view?.fingerprint ?? "",
    }),
  };
};

export type ReadinessReviewState = ReturnType<typeof useReadinessReview>;

/** Blockers, warnings to tick, and information. Never says "eligible". */
export const ReadinessPanel = ({
  review,
  disabled,
  error,
}: {
  review: ReadinessReviewState;
  disabled?: boolean;
  /** e.g. "Tick each warning to continue". */
  error?: string;
}) => {
  const { query, view, ticked, toggle } = review;
  if (!view) {
    if (query.isError) {
      return (
        <div className="flex items-center gap-3 rounded-md border border-dashed p-3 text-sm">
          Couldn&apos;t check readiness for this date.
          <Button variant="outline" size="sm" onClick={() => query.refetch()} disabled={query.isFetching}>
            Retry
          </Button>
        </div>
      );
    }
    if (query.isFetching) {
      return (
        <div className="grid gap-2" aria-busy="true">
          <Skeleton className="h-10 w-full" />
          <span className="sr-only">Checking readiness</span>
        </div>
      );
    }
    return <p className="text-muted-foreground text-sm">Choose a date to check for blockers and warnings.</p>;
  }

  return (
    <section className="grid gap-3 rounded-md border p-3" aria-label="Readiness review" aria-busy={query.isFetching}>
      {view.blockers.length > 0 ? (
        <ul className="grid gap-2">
          {view.blockers.map((b) => (
            <li key={b.code} className="text-destructive flex items-start gap-2 text-sm">
              <BanIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
              {b.message}
            </li>
          ))}
        </ul>
      ) : (
        <p className="flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-400">
          <CheckCircle2Icon className="size-4" aria-hidden />
          No recorded blockers
        </p>
      )}

      {view.toAcknowledge.length > 0 && (
        <div className="grid gap-2">
          <p className="text-sm font-medium">Review these before scheduling</p>
          {view.toAcknowledge.map((w) => {
            const detail = warningDetail(w, formatCalendarDate);
            const id = `ack-${w.key}`;
            return (
              <div key={w.key} className="flex items-start gap-2">
                <Checkbox
                  id={id}
                  checked={ticked.has(w.key)}
                  onCheckedChange={(on) => toggle(w.key, on === true)}
                  disabled={disabled || view.blockers.length > 0}
                  className="mt-0.5"
                />
                <Label htmlFor={id} className="grid gap-0.5 font-normal">
                  <span className="flex items-start gap-1.5">
                    <AlertTriangleIcon className="mt-0.5 size-3.5 shrink-0 text-amber-600" aria-hidden />
                    {w.message}
                  </span>
                  {detail && <span className="text-muted-foreground text-xs">{detail}</span>}
                </Label>
              </div>
            );
          })}
          <p className="text-muted-foreground text-xs">
            Ticking records that you reviewed it. It isn&apos;t official clearance.
          </p>
        </div>
      )}

      {view.information.length > 0 && (
        <ul className="grid gap-1.5">
          {view.information.map((w) => (
            <li key={w.code} className="text-muted-foreground flex items-start gap-2 text-sm">
              <InfoIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
              {w.message}
            </li>
          ))}
        </ul>
      )}
      {error && (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      )}
    </section>
  );
};
