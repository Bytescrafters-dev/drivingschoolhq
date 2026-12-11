"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Skeleton } from "@/components/ui/skeleton";
import { useTheorySessions } from "@/hooks/theory-training/useTheoryTraining";
import { todayInColombo } from "@/lib/dates";
import { bookableSessions, bookedLabel, formatSessionTime, sessionTitle } from "@/lib/theory-training";
import { THEORY_LANGUAGE_LABELS } from "@/shared/constants/theory-training";
import type { TheorySession, TheorySessionFilters } from "@/types/theory-training";

const upcomingFilters = (): TheorySessionFilters => ({
  from: todayInColombo(),
  to: null,
  status: "SCHEDULED",
  trainer: null,
  overdue: false,
  overCapacity: false,
  page: 1,
  pageSize: 100,
});

/**
 * Upcoming sessions of a branch to book into. Full sessions stay selectable
 * (the capacity warning comes after).
 */
export const SessionPicker = ({
  branchId,
  excludeSessionId,
  value,
  onChange,
  disabled,
  describedBy,
}: {
  /** The branch whose sessions to list (undefined = the working branch). */
  branchId?: string;
  excludeSessionId?: string;
  value: string | null;
  onChange: (session: TheorySession) => void;
  disabled?: boolean;
  describedBy?: string;
}) => {
  const list = useTheorySessions(upcomingFilters(), true, branchId);

  if (list.isPending) {
    return (
      <div className="grid gap-2" aria-busy="true">
        <Skeleton className="h-14 w-full" />
        <Skeleton className="h-14 w-full" />
        <span className="sr-only">Loading sessions</span>
      </div>
    );
  }
  if (list.isError) {
    return (
      <div className="flex items-center gap-3 rounded-md border border-dashed p-4 text-sm">
        Couldn&apos;t load the sessions.
        <Button variant="outline" size="sm" onClick={() => list.refetch()} disabled={list.isFetching}>
          Retry
        </Button>
      </div>
    );
  }
  const sessions = bookableSessions(list.data.items, excludeSessionId);
  if (sessions.length === 0) {
    return (
      <p className="text-muted-foreground rounded-md border border-dashed p-4 text-center text-sm">
        No upcoming sessions to book into. Create one first.
      </p>
    );
  }
  return (
    <SessionRadioList
      sessions={sessions}
      value={value}
      onChange={onChange}
      disabled={disabled}
      describedBy={describedBy}
    />
  );
};

/** Radio cards for choosing a session (time, title, trainer, language, booked). */
export const SessionRadioList = ({
  sessions,
  value,
  onChange,
  disabled,
  describedBy,
}: {
  sessions: TheorySession[];
  value: string | null;
  onChange: (session: TheorySession) => void;
  disabled?: boolean;
  describedBy?: string;
}) => {
  return (
    <RadioGroup
      value={value ?? ""}
      onValueChange={(id) => {
        const s = sessions.find((x) => x.id === id);
        if (s) onChange(s);
      }}
      disabled={disabled}
      aria-label="Session"
      aria-describedby={describedBy}
      className="max-h-80 gap-2 overflow-y-auto pr-1"
    >
      {sessions.map((s) => (
        <Label
          key={s.id}
          htmlFor={`pick-${s.id}`}
          className="hover:bg-muted/50 has-[[data-state=checked]]:border-primary flex cursor-pointer items-start gap-3 rounded-md border p-3 font-normal"
        >
          <RadioGroupItem id={`pick-${s.id}`} value={s.id} className="mt-0.5" />
          <span className="grid gap-0.5">
            <span className="text-sm font-medium">{formatSessionTime(s.scheduledStartAt, s.scheduledEndAt)}</span>
            <span className="text-muted-foreground text-xs">
              {[
                sessionTitle(s),
                s.trainer ? s.trainer.fullName : "No trainer yet",
                s.language && THEORY_LANGUAGE_LABELS[s.language],
                s.location,
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
            <span className="flex flex-wrap items-center gap-1 text-xs">
              Booked {bookedLabel(s)}
              {s.isOverCapacity ? (
                <Badge variant="secondary">Over capacity</Badge>
              ) : (
                s.isFull && <Badge variant="secondary">Full</Badge>
              )}
            </span>
          </span>
        </Label>
      ))}
    </RadioGroup>
  );
};
