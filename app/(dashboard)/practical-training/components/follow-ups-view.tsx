"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ApplicationStatusBadge } from "@/components/licence-applications/application-badges";
import { usePermissions } from "@/hooks/auth/usePermissions";
import type { usePracticalFollowUps } from "@/hooks/practical-training/usePracticalTraining";
import { formatDuration, QUEUE_LIMIT } from "@/lib/practical-training";
import { formatSessionTime } from "@/lib/theory-training";
import { applicationStage, practicalSessionDetail } from "@/shared/constants/pageUrls";
import { TenantPermission } from "@/shared/constants/permissions";
import { blockerText, PRACTICAL_TRAINING_STAGE } from "@/shared/constants/practical-training";
import type { PracticalFollowUpClass, PracticalSession } from "@/types/practical-training";
import { SessionLabelBadge } from "./session-badges";

const Section = ({
  title,
  description,
  count,
  children,
}: {
  title: string;
  description: string;
  count: number;
  children: ReactNode;
}) => (
  <Card className="gap-4">
    <CardHeader>
      <CardTitle className="text-base">{title}</CardTitle>
      <CardDescription>{description}</CardDescription>
      <CardAction>
        <Badge variant={count > 0 ? "default" : "secondary"} aria-label={`${count} items`}>
          {count}
        </Badge>
      </CardAction>
    </CardHeader>
    <CardContent>{children}</CardContent>
  </Card>
);

const Empty = ({ children }: { children: ReactNode }) => <p className="text-muted-foreground text-sm">{children}</p>;

/** Application queues stop at 200 rows; the count is the full number. */
const Capped = ({ shown, total }: { shown: number; total: number }) =>
  total > shown ? (
    <p className="text-muted-foreground pt-2 text-xs">
      Showing the first {Math.min(shown, QUEUE_LIMIT)} of {total}.
    </p>
  ) : null;

const ClassList = ({
  items,
  total,
  canOpen,
  empty,
}: {
  items: PracticalFollowUpClass[];
  total: number;
  canOpen: boolean;
  empty: string;
}) =>
  items.length === 0 ? (
    <Empty>{empty}</Empty>
  ) : (
    <>
      <ul className="divide-y">
        {items.map((row) => (
          <li
            key={row.applicationVehicleClassId}
            className="flex flex-wrap items-center justify-between gap-2 py-2"
          >
            <span className="grid gap-0.5">
              <span className="flex flex-wrap items-center gap-2">
                <span className="font-medium">{row.application.nameWithInitials}</span>
                <span className="font-mono text-xs">{row.application.applicationNumber}</span>
                <Badge variant="outline">Class {row.vehicleClassCode}</Badge>
                <ApplicationStatusBadge status={row.application.status} />
              </span>
              <span className="text-muted-foreground text-xs">
                {row.metrics.attended} attended · {row.metrics.drivingTurns} driving turn
                {row.metrics.drivingTurns === 1 ? "" : "s"} ({formatDuration(row.metrics.drivingSeconds)})
                {row.metrics.absent > 0 ? ` · ${row.metrics.absent} absent` : ""}
              </span>
            </span>
            {canOpen && (
              <Button asChild size="sm" variant="outline">
                <Link href={applicationStage(row.application.id, PRACTICAL_TRAINING_STAGE)}>Open</Link>
              </Button>
            )}
          </li>
        ))}
      </ul>
      <Capped shown={items.length} total={total} />
    </>
  );

const SessionList = ({ items, empty }: { items: PracticalSession[]; empty: string }) =>
  items.length === 0 ? (
    <Empty>{empty}</Empty>
  ) : (
    <ul className="divide-y">
      {items.map((s) => (
        <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
          <span className="grid gap-0.5">
            <Link href={practicalSessionDetail(s.id)} className="font-medium underline-offset-4 hover:underline">
              Class {s.vehicleClass.code} · {formatSessionTime(s.scheduledStartAt, s.scheduledEndAt)}
            </Link>
            <span className="text-muted-foreground text-xs">
              {[s.vehicle?.registrationNumber ?? "No vehicle", s.assignment?.instructor.fullName ?? "No instructor"].join(
                " · ",
              )}
              {s.bookingBlocker && s.label === "NEEDS_REVIEW" ? ` · ${blockerText(s.bookingBlocker)}` : ""}
            </span>
          </span>
          <SessionLabelBadge label={s.label} />
        </li>
      ))}
    </ul>
  );

/** What needs attention in the working branch. */
export const PracticalFollowUpsView = ({ query }: { query: ReturnType<typeof usePracticalFollowUps> }) => {
  const { hasPermission } = usePermissions();
  const canOpen = hasPermission(TenantPermission.APPLICATIONS_VIEW);

  if (query.isPending) {
    return (
      <div className="grid gap-4" aria-busy="true">
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-32 w-full" />
        <span className="sr-only">Loading follow-ups</span>
      </div>
    );
  }
  if (query.isError) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed p-10 text-center">
        <p className="font-medium">Couldn&apos;t load the follow-ups</p>
        <Button variant="outline" onClick={() => query.refetch()} disabled={query.isFetching}>
          Retry
        </Button>
      </div>
    );
  }
  const { counts, furtherTraining, needsRescheduling, pendingFeedback, overdueSessions, unreadySessions } =
    query.data;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Section
        title="Sessions not ready"
        description="No vehicle, no accepted instructor, or one that can't be used any more."
        count={counts.UNREADY_SESSIONS}
      >
        <SessionList items={unreadySessions} empty="Every upcoming session is ready." />
      </Section>
      <Section
        title="Overdue sessions"
        description="Planned and past, or still running after their end."
        count={counts.OVERDUE_SESSIONS}
      >
        <SessionList items={overdueSessions} empty="Nothing overdue." />
      </Section>
      <Section
        title="Awaiting assessment"
        description="Drove, and the instructor hasn't assessed them since."
        count={counts.PENDING_FEEDBACK}
      >
        <ClassList items={pendingFeedback} total={counts.PENDING_FEEDBACK} canOpen={canOpen} empty="Nobody waiting." />
      </Section>
      <Section
        title="More training required"
        description="The latest assessment asked for more training: book another session."
        count={counts.FURTHER_TRAINING}
      >
        <ClassList items={furtherTraining} total={counts.FURTHER_TRAINING} canOpen={canOpen} empty="Nobody." />
      </Section>
      <Section
        title="Needs rebooking"
        description="Absent, or their session was cancelled, with nothing else booked."
        count={counts.NEEDS_RESCHEDULING}
      >
        <ClassList items={needsRescheduling} total={counts.NEEDS_RESCHEDULING} canOpen={canOpen} empty="Nobody." />
      </Section>
    </div>
  );
};
