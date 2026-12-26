"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AttemptBadge } from "@/components/practical-tests/practical-test-badges";
import { usePermissions } from "@/hooks/auth/usePermissions";
import { FOLLOW_UP_PAGE_SIZE, usePracticalTestFollowUps } from "@/hooks/practical-tests/usePracticalTests";
import { formatCalendarDate } from "@/lib/dates";
import { attemptWhen } from "@/lib/practical-tests";
import { applicationPracticalTests } from "@/shared/constants/pageUrls";
import { TenantPermission } from "@/shared/constants/permissions";
import { FOLLOW_UP_HINTS, FOLLOW_UP_LABELS, FOLLOW_UP_MODES } from "@/shared/constants/practical-tests";
import type { FollowUpMode, WorkspaceApplication } from "@/types/practical-test";

const Applicant = ({ app, canOpen }: { app: WorkspaceApplication; canOpen: boolean }) => (
  <div className="grid gap-0.5">
    {canOpen ? (
      <Link href={applicationPracticalTests(app.id)} className="font-medium underline-offset-4 hover:underline">
        {app.nameWithInitials}
      </Link>
    ) : (
      <span className="font-medium">{app.nameWithInitials}</span>
    )}
    <span className="text-muted-foreground font-mono text-xs">{app.applicationNumber}</span>
  </div>
);

/** Overdue, awaiting result and not-yet-scheduled classes of the working branch. */
export const PracticalTestFollowUps = ({
  mode,
  onModeChange,
  onOpenTrialDay,
}: {
  mode: FollowUpMode;
  onModeChange: (mode: FollowUpMode) => void;
  onOpenTrialDay: (target: { applicationId: string; date: string; name: string }) => void;
}) => {
  const { hasPermission } = usePermissions();
  const canOpen = hasPermission(TenantPermission.APPLICATIONS_VIEW);
  const [page, setPage] = useState(1);
  const list = usePracticalTestFollowUps(mode, page);
  const pages = list.data ? Math.max(1, Math.ceil(list.data.total / FOLLOW_UP_PAGE_SIZE)) : 1;

  return (
    <div className="grid gap-4">
      <Tabs
        value={mode}
        onValueChange={(v) => {
          setPage(1);
          onModeChange(v as FollowUpMode);
        }}
      >
        <TabsList className="h-auto flex-wrap">
          {FOLLOW_UP_MODES.map((m) => (
            <TabsTrigger key={m} value={m}>
              {FOLLOW_UP_LABELS[m]}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      <p className="text-muted-foreground text-sm">{FOLLOW_UP_HINTS[mode]}</p>
      {list.isPending ? (
        <Skeleton className="h-48 w-full" />
      ) : list.isError ? (
        <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed p-10 text-center">
          <p className="font-medium">Couldn&apos;t load follow-ups</p>
          <Button variant="outline" onClick={() => list.refetch()} disabled={list.isFetching}>
            Retry
          </Button>
        </div>
      ) : (mode === "NOT_SCHEDULED" ? list.data.classes.length : list.data.attempts.length) === 0 ? (
        <p className="text-muted-foreground rounded-lg border border-dashed p-10 text-center text-sm">Nothing to follow up.</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Applicant</TableHead>
                <TableHead>Class</TableHead>
                <TableHead>{mode === "NOT_SCHEDULED" ? "Last outcome" : "Appointment"}</TableHead>
                <TableHead className="text-right">
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {mode === "NOT_SCHEDULED"
                ? list.data.classes.map((c) => (
                    <TableRow key={c.applicationVehicleClassId}>
                      <TableCell>
                        <Applicant app={c.application} canOpen={canOpen} />
                      </TableCell>
                      <TableCell>{c.vehicleClassCode}</TableCell>
                      <TableCell className="text-sm">
                        {c.lastOutcome ? (
                          <span className="flex flex-wrap items-center gap-2">
                            {formatCalendarDate(c.lastOutcome.scheduledDate)}
                            <AttemptBadge attempt={c.lastOutcome} />
                          </span>
                        ) : (
                          <span className="text-muted-foreground">First test</span>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        {canOpen && (
                          <Button asChild size="sm" variant="outline">
                            <Link href={applicationPracticalTests(c.application.id)}>Schedule</Link>
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))
                : list.data.attempts.map((a) => (
                    <TableRow key={a.id}>
                      <TableCell>
                        <Applicant app={a.application} canOpen={canOpen} />
                      </TableCell>
                      <TableCell>{a.vehicleClassCode}</TableCell>
                      <TableCell className="text-sm">
                        <span className="flex flex-wrap items-center gap-2">
                          {attemptWhen(a)}
                          <AttemptBadge attempt={a} />
                        </span>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            onOpenTrialDay({ applicationId: a.application.id, date: a.scheduledDate, name: a.application.nameWithInitials })
                          }
                        >
                          {mode === "AWAITING_RESULT" ? "Record result" : "Record"}
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
            </TableBody>
          </Table>
        </div>
      )}
      {list.data?.truncated && <p className="text-muted-foreground text-xs">Only the first results are shown.</p>}
      {pages > 1 && (
        <div className="flex items-center gap-2 text-sm">
          <Button size="sm" variant="outline" disabled={page <= 1 || list.isFetching} onClick={() => setPage((p) => p - 1)}>
            Previous
          </Button>
          <span>
            Page {page} of {pages}
          </span>
          <Button size="sm" variant="outline" disabled={page >= pages || list.isFetching} onClick={() => setPage((p) => p + 1)}>
            Next
          </Button>
        </div>
      )}
    </div>
  );
};
