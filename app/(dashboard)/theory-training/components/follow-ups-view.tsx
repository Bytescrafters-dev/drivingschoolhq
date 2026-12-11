"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { CalendarPlusIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ApplicationStatusBadge } from "@/components/licence-applications/application-badges";
import { usePermissions } from "@/hooks/auth/usePermissions";
import type { useFollowUps } from "@/hooks/theory-training/useTheoryTraining";
import { formatDateTime } from "@/lib/dates";
import { formatSessionTime, sessionTitle } from "@/lib/theory-training";
import { applicationDetail, theorySessionDetail } from "@/shared/constants/pageUrls";
import { TenantPermission } from "@/shared/constants/permissions";
import type { FollowUpApplication, TheorySession } from "@/types/theory-training";
import { BookIntoSessionDialog } from "./booking-dialogs";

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

const Empty = ({ children }: { children: ReactNode }) => (
  <p className="text-muted-foreground text-sm">{children}</p>
);

/** "Showing 50 of 63" when the backend caps a section. */
const Capped = ({ shown, total }: { shown: number; total: number }) =>
  total > shown ? <p className="text-muted-foreground pt-2 text-xs">Showing {shown} of {total}.</p> : null;

const ApplicationName = ({ app, canOpen }: { app: FollowUpApplication; canOpen: boolean }) => (
  <span className="flex flex-wrap items-center gap-2">
    <span className="font-medium">{app.nameWithInitials}</span>
    {canOpen ? (
      <Link href={applicationDetail(app.id)} className="font-mono text-xs underline-offset-4 hover:underline">
        {app.applicationNumber}
      </Link>
    ) : (
      <span className="font-mono text-xs">{app.applicationNumber}</span>
    )}
    <ApplicationStatusBadge status={app.status} />
  </span>
);

const ApplicationList = ({
  items,
  total,
  canOpen,
  onBook,
  empty,
}: {
  items: FollowUpApplication[];
  total: number;
  canOpen: boolean;
  onBook?: (app: FollowUpApplication) => void;
  empty: string;
}) =>
  items.length === 0 ? (
    <Empty>{empty}</Empty>
  ) : (
    <>
      <ul className="divide-y">
        {items.map((app) => (
          <li key={app.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <ApplicationName app={app} canOpen={canOpen} />
            {onBook && (
              <Button size="sm" variant="outline" onClick={() => onBook(app)}>
                <CalendarPlusIcon />
                Book
              </Button>
            )}
          </li>
        ))}
      </ul>
      <Capped shown={items.length} total={total} />
    </>
  );

const SessionList = ({
  items,
  total,
  note,
  empty,
}: {
  items: TheorySession[];
  total: number;
  note: (s: TheorySession) => string;
  empty: string;
}) =>
  items.length === 0 ? (
    <Empty>{empty}</Empty>
  ) : (
    <>
      <ul className="divide-y">
        {items.map((s) => (
          <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span className="grid gap-0.5">
              <Link href={theorySessionDetail(s.id)} className="font-medium underline-offset-4 hover:underline">
                {sessionTitle(s)}
              </Link>
              <span className="text-muted-foreground text-xs">
                {formatSessionTime(s.scheduledStartAt, s.scheduledEndAt)}
                {s.trainer ? ` · ${s.trainer.fullName}` : ""}
              </span>
            </span>
            <span className="text-muted-foreground text-xs">{note(s)}</span>
          </li>
        ))}
      </ul>
      <Capped shown={items.length} total={total} />
    </>
  );

/** What needs attention in the working branch. */
export const FollowUpsView = ({ query }: { query: ReturnType<typeof useFollowUps> }) => {
  const { hasPermission, canWrite } = usePermissions();
  const canOpenApplication = hasPermission(TenantPermission.APPLICATIONS_VIEW);
  const canBook = canWrite(TenantPermission.THEORY_TRAINING_MANAGE);
  const [booking, setBooking] = useState<FollowUpApplication | null>(null);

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

  const f = query.data;
  const onBook = canBook ? setBooking : undefined;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Section
        title="Further training"
        description="More training was needed and there's no upcoming booking."
        count={f.counts.FURTHER_TRAINING}
      >
        <ApplicationList
          items={f.furtherTraining}
          total={f.counts.FURTHER_TRAINING}
          canOpen={canOpenApplication}
          onBook={onBook}
          empty="Nobody waiting for further training."
        />
      </Section>
      <Section
        title="Needs rescheduling"
        description="Absent from a class and there's no upcoming booking."
        count={f.counts.NEEDS_RESCHEDULING}
      >
        <ApplicationList
          items={f.needsRescheduling}
          total={f.counts.NEEDS_RESCHEDULING}
          canOpen={canOpenApplication}
          onBook={onBook}
          empty="Nobody needs rescheduling."
        />
      </Section>
      <Section
        title="Pending feedback"
        description="Attended, but no outcome recorded yet."
        count={f.counts.PENDING_FEEDBACK}
      >
        {f.pendingFeedback.length === 0 ? (
          <Empty>No feedback pending.</Empty>
        ) : (
          <>
            <ul className="divide-y">
              {f.pendingFeedback.map((p) => (
                <li key={p.participantId} className="grid gap-1 py-2">
                  <ApplicationName app={p.application} canOpen={canOpenApplication} />
                  <span className="text-muted-foreground text-xs">
                    <Link
                      href={theorySessionDetail(p.session.id)}
                      className="text-foreground underline-offset-4 hover:underline"
                    >
                      {sessionTitle(p.session)}
                    </Link>
                    {` · ${formatDateTime(p.session.scheduledStartAt)}`}
                    {p.session.trainer ? ` · ${p.session.trainer.fullName}` : ""}
                    {p.attendedAt ? ` · attended ${formatDateTime(p.attendedAt)}` : ""}
                  </span>
                </li>
              ))}
            </ul>
            <Capped shown={f.pendingFeedback.length} total={f.counts.PENDING_FEEDBACK} />
          </>
        )}
      </Section>
      <Section
        title="Overdue sessions"
        description="Their time has passed but they never started. Reschedule or cancel them."
        count={f.counts.OVERDUE_SESSIONS}
      >
        <SessionList
          items={f.overdueSessions}
          total={f.counts.OVERDUE_SESSIONS}
          note={(s) => `${s.counts.enrolled} booked`}
          empty="No overdue sessions."
        />
      </Section>
      <Section
        title="Upcoming without a trainer"
        description="Assign a trainer from the session page."
        count={f.counts.UNASSIGNED_UPCOMING}
      >
        <SessionList
          items={f.unassignedUpcoming}
          total={f.counts.UNASSIGNED_UPCOMING}
          note={(s) => `${s.counts.enrolled} booked`}
          empty="Every upcoming session has a trainer."
        />
      </Section>

      <BookIntoSessionDialog application={booking} onOpenChange={(o) => !o && setBooking(null)} />
    </div>
  );
};
