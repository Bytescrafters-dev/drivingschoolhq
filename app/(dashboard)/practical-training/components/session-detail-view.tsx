"use client";

import { useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import {
  ArrowLeftIcon,
  CarIcon,
  ChevronDownIcon,
  PencilIcon,
  UserCogIcon,
  UserPlusIcon,
  XCircleIcon,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Skeleton } from "@/components/ui/skeleton";
import { NoPermissionState } from "@/components/common/no-permission-state";
import { usePermissions } from "@/hooks/auth/usePermissions";
import { useRecordPracticalAttendance } from "@/hooks/practical-training/usePracticalMutations";
import { usePracticalSession, useRosterReadiness } from "@/hooks/practical-training/usePracticalTraining";
import { ApiError } from "@/lib/api/client";
import { getApiErrorMessage, isGloballyHandledError } from "@/lib/api/error-messages";
import { formatDateTime } from "@/lib/dates";
import { isCurrentAcceptance, orderParticipants, practicalBookedLabel, vehicleText } from "@/lib/practical-training";
import { formatSessionTime } from "@/lib/theory-training";
import { PRACTICAL_MY_SESSIONS, PRACTICAL_TRAINING } from "@/shared/constants/pageUrls";
import { TenantPermission } from "@/shared/constants/permissions";
import { blockerText } from "@/shared/constants/practical-training";
import type { MarkedAttendance, PracticalParticipant, PracticalSessionDetail } from "@/types/practical-training";
import { AnswerControls } from "./answer-controls";
import { AddApplicantsSheet, CancelBookingDialog, MoveBookingDialog } from "./booking-dialogs";
import { PracticalCheckInPanel } from "./check-in-panel";
import { DrivingActionDialog, ParticipantActions, type DrivingAction } from "./driving-actions";
import { CancelSessionDialog, InstructorDialog, VehicleDialog } from "./resource-dialogs";
import { PracticalParticipantRow, useNow } from "./roster";
import { RunControls } from "./run-controls";
import { AssignmentBadge, SessionFlags, SessionLabelBadge } from "./session-badges";
import { PracticalSessionDialog } from "./session-dialog";

const Fact = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="grid gap-0.5">
    <dt className="text-muted-foreground text-xs">{label}</dt>
    <dd className="text-sm">{children}</dd>
  </div>
);

const Odometer = ({ session: s }: { session: PracticalSessionDetail }) => {
  const o = s.odometer;
  if (s.status === "SCHEDULED" || s.status === "CANCELLED") return null;
  const start = o.startKm !== null ? `${o.startKm.toLocaleString()} km` : o.startException ? `No reading (${o.startException})` : "—";
  const end = o.endKm !== null ? `${o.endKm.toLocaleString()} km` : o.endException ? `No reading (${o.endException})` : "—";
  return (
    <Fact label="Odometer">
      {start} → {s.status === "COMPLETED" ? end : "running"}
      {s.status === "COMPLETED" && (
        <span className="text-muted-foreground block text-xs">
          {o.distanceKm !== null
            ? `${o.distanceKm.toLocaleString()} km driven`
            : o.corrected
              ? "Distance unknown: the odometer was corrected during the session"
              : "Distance unknown"}
        </span>
      )}
    </Fact>
  );
};

/** Every offer and answer, newest first. */
const Offers = ({ session: s }: { session: PracticalSessionDetail }) => {
  if (s.assignments.length === 0) return null;
  return (
    <Collapsible>
      <CollapsibleTrigger asChild>
        <Button variant="ghost" size="sm" className="group -ml-2">
          <ChevronDownIcon className="transition-transform group-data-[state=open]:rotate-180" />
          Instructor offers ({s.assignments.length})
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent>
        <ul className="grid gap-2 pt-2">
          {s.assignments.map((a) => (
            <li key={a.id} className="grid gap-0.5 rounded-md border p-3 text-sm">
              <span className="flex flex-wrap items-center gap-2">
                <span className="font-medium">{a.instructor.fullName}</span>
                <AssignmentBadge status={a.status} />
                {a.supersededAt && <span className="text-muted-foreground text-xs">Replaced</span>}
              </span>
              <span className="text-muted-foreground text-xs">
                Offered {formatDateTime(a.assignedAt)} by {a.assignedBy.fullName}
                {a.respondedAt ? ` · answered ${formatDateTime(a.respondedAt)}` : ""}
              </span>
              {a.note && <span className="text-xs">Note: {a.note}</span>}
              {a.responseReason && <span className="text-xs">Reason: {a.responseReason}</span>}
              {a.supersededReason && (
                <span className="text-muted-foreground text-xs">
                  Replaced {a.supersededAt ? formatDateTime(a.supersededAt) : ""}: {a.supersededReason}
                </span>
              )}
            </li>
          ))}
        </ul>
      </CollapsibleContent>
    </Collapsible>
  );
};

const SessionDetail = ({ session: s }: { session: PracticalSessionDetail }) => {
  const { hasPermission, canWrite } = usePermissions();
  const canOpenApplication = hasPermission(TenantPermission.APPLICATIONS_VIEW);
  const canSeeList = hasPermission(TenantPermission.PRACTICAL_TRAINING_VIEW);
  const canTrain = hasPermission(TenantPermission.PRACTICAL_TRAINING_TRAIN);
  const caps = s.capabilities;
  // Booking changes: the office, or the accepted instructor (the backend re-checks).
  const canChangeBookings = canWrite(TenantPermission.PRACTICAL_TRAINING_MANAGE) || caps.canWithdrawAcceptance;
  const running = s.status === "IN_PROGRESS";
  const readiness = useRosterReadiness(s.id, (running || s.status === "SCHEDULED") && s.participants.length > 0);
  const now = useNow(s.participants.some((p) => p.activeTurn));
  const bulk = useRecordPracticalAttendance(s.id);
  const [dialog, setDialog] = useState<"edit" | "vehicle" | "instructor" | "cancel" | "add" | null>(null);
  const [action, setAction] = useState<DrivingAction | null>(null);
  const [moving, setMoving] = useState<PracticalParticipant | null>(null);
  const [cancelling, setCancelling] = useState<PracticalParticipant | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [highlight, setHighlight] = useState<Set<string>>(new Set());
  const roster = useRef<HTMLDivElement>(null);
  const live = orderParticipants(s.participants.filter((p) => p.attendanceStatus !== "CANCELLED"));
  const cancelled = s.participants.filter((p) => p.attendanceStatus === "CANCELLED");
  const pendingIds = new Set(live.filter((p) => p.attendanceStatus === "PENDING").map((p) => p.id));
  const chosen = [...selected].filter((id) => pendingIds.has(id));
  const canBulk = caps.canRecordAttendance && pendingIds.size > 1;

  const markBulk = (status: MarkedAttendance) =>
    bulk.mutate(
      { participantIds: chosen, status },
      {
        onSuccess: () => {
          toast.success(`${chosen.length} marked ${status === "ATTENDED" ? "present" : "absent"}`);
          setSelected(new Set());
        },
        onError: (e) => {
          // All-or-nothing: nothing was saved.
          if (!isGloballyHandledError(e)) toast.error(getApiErrorMessage(e));
        },
      },
    );

  const review = (ids: string[]) => {
    setHighlight(new Set(ids.length > 0 ? ids : pendingIds));
    roster.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const acceptedNow = isCurrentAcceptance(s);
  return (
    <div className="grid gap-6">
      {(canSeeList || canTrain) && (
        <Link
          href={canSeeList ? PRACTICAL_TRAINING : PRACTICAL_MY_SESSIONS}
          className="text-muted-foreground hover:text-foreground flex w-fit items-center gap-1 text-sm"
        >
          <ArrowLeftIcon className="size-4" aria-hidden />
          {canSeeList ? "Practical training" : "My practical sessions"}
        </Link>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="grid gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xl font-semibold tracking-tight">Class {s.vehicleClass.code} practical session</h2>
            <SessionLabelBadge label={s.label} />
            <SessionFlags session={s} />
          </div>
          <p className="text-muted-foreground text-sm">
            {formatSessionTime(s.scheduledStartAt, s.scheduledEndAt)} · {s.branch.name}
            {s.location ? ` · ${s.location}` : ""}
          </p>
          {s.label === "NEEDS_REVIEW" && s.bookingBlocker && (
            <p className="text-sm text-red-700 dark:text-red-400">
              {blockerText(s.bookingBlocker)}. Change the vehicle or instructor.
            </p>
          )}
          {s.isOverdue && (
            <p className="text-sm text-amber-700 dark:text-amber-400">
              This session&apos;s time has passed and it wasn&apos;t started. Reschedule or cancel it.
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-start gap-2">
          <RunControls session={s} onReview={review} />
          {caps.canEdit && (
            <Button variant="outline" onClick={() => setDialog("edit")}>
              <PencilIcon />
              {s.isOverdue ? "Reschedule" : "Edit"}
            </Button>
          )}
          {caps.canSetVehicle && (
            <Button variant="outline" onClick={() => setDialog("vehicle")}>
              <CarIcon />
              {s.vehicle ? "Change vehicle" : "Assign vehicle"}
            </Button>
          )}
          {caps.canSetInstructor && (
            <Button variant="outline" onClick={() => setDialog("instructor")}>
              <UserCogIcon />
              {s.assignment ? "Change instructor" : "Assign instructor"}
            </Button>
          )}
          {caps.canCancel && (
            <Button variant="outline" className="text-destructive" onClick={() => setDialog("cancel")}>
              <XCircleIcon />
              Cancel session
            </Button>
          )}
          <AnswerControls session={s} />
        </div>
      </div>

      <Card>
        <CardContent className="grid gap-4">
          <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Fact label="Vehicle">
              {s.vehicle ? (
                <>
                  {vehicleText(s.vehicle)}
                  {s.vehicle.hasDualControls && <span className="text-muted-foreground block text-xs">Dual controls</span>}
                </>
              ) : (
                <span className="text-amber-700 dark:text-amber-400">Not assigned</span>
              )}
            </Fact>
            <Fact label="Instructor">
              {s.assignment ? (
                <span className="flex flex-wrap items-center gap-2">
                  {s.assignment.instructor.fullName}
                  {s.status === "SCHEDULED" && (
                    <AssignmentBadge
                      status={s.assignment.status}
                      stale={s.assignment.status === "ACCEPTED" && !acceptedNow}
                    />
                  )}
                </span>
              ) : (
                <span className="text-amber-700 dark:text-amber-400">Not assigned</span>
              )}
            </Fact>
            <Fact label="Booked">
              {practicalBookedLabel(s)}
              {s.capacity ? "" : " (no limit)"}
            </Fact>
            <Fact label="Attendance">
              {s.counts.attended} present · {s.counts.absent} absent · {s.counts.pending} not marked
            </Fact>
            {s.actualStartAt && (
              <Fact label="Started">
                {formatDateTime(s.actualStartAt)}
                {s.startedBy && ` by ${s.startedBy.fullName}`}
              </Fact>
            )}
            {s.actualEndAt && (
              <Fact label="Completed">
                {formatDateTime(s.actualEndAt)}
                {s.completedBy && ` by ${s.completedBy.fullName}`}
              </Fact>
            )}
            <Odometer session={s} />
            {s.counts.pendingFeedback > 0 && <Fact label="To assess">{s.counts.pendingFeedback}</Fact>}
          </dl>
          {s.notes && <p className="text-sm wrap-break-word">{s.notes}</p>}
          {s.completionNotes && <p className="text-sm wrap-break-word">Completion notes: {s.completionNotes}</p>}
          {s.cancellation && (
            <p className="text-muted-foreground text-sm">
              Cancelled {formatDateTime(s.cancellation.at)}
              {s.cancellation.by ? ` by ${s.cancellation.by.fullName}` : ""}
              {s.cancellation.reason ? `: ${s.cancellation.reason}` : ""}
            </p>
          )}
          <Offers session={s} />
          <p className="text-muted-foreground text-xs">
            Created {formatDateTime(s.createdAt)} by {s.createdBy.fullName}
          </p>
        </CardContent>
      </Card>

      {caps.canRecordAttendance && running && (
        <PracticalCheckInPanel sessionId={s.id} canWalkIn={caps.canEnrolWalkIn} />
      )}

      <Card ref={roster} className="scroll-mt-4">
        <CardHeader>
          <CardTitle>Applicants ({live.length})</CardTitle>
          <CardDescription>
            Attendance and driving time never complete anything: only a &ldquo;Sufficient&rdquo; assessment does.
          </CardDescription>
          {caps.canEnrol && (
            <CardAction>
              <Button variant="outline" onClick={() => setDialog("add")}>
                <UserPlusIcon />
                Book applicants
              </Button>
            </CardAction>
          )}
        </CardHeader>
        <CardContent className="grid gap-3">
          {!caps.canEnrol && s.status === "SCHEDULED" && s.bookingBlocker && (
            <p className="text-muted-foreground text-sm">Not taking bookings: {blockerText(s.bookingBlocker)}.</p>
          )}
          {readiness.isError && (
            <p className="text-muted-foreground text-xs">
              Couldn&apos;t load today&apos;s driving conditions. They&apos;re still checked before each turn.
            </p>
          )}
          {canBulk && chosen.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 rounded-md border p-2 text-sm">
              <span>{chosen.length} selected</span>
              <Button size="sm" onClick={() => markBulk("ATTENDED")} disabled={bulk.isPending}>
                Mark present
              </Button>
              <Button size="sm" variant="outline" onClick={() => markBulk("ABSENT")} disabled={bulk.isPending}>
                Mark absent
              </Button>
            </div>
          )}
          {live.length === 0 ? (
            <p className="text-muted-foreground rounded-md border border-dashed p-6 text-center text-sm">
              Nobody booked yet.
            </p>
          ) : (
            <ul>
              {live.map((p) => (
                <PracticalParticipantRow
                  key={p.id}
                  participant={p}
                  readiness={readiness.data?.get(p.id)}
                  now={now}
                  canOpenApplication={canOpenApplication}
                  highlighted={highlight.has(p.id)}
                  leading={
                    canBulk && p.attendanceStatus === "PENDING" ? (
                      <Checkbox
                        className="mt-3"
                        aria-label={`Select ${p.application.nameWithInitials}`}
                        checked={selected.has(p.id)}
                        onCheckedChange={(on) =>
                          setSelected((prev) => {
                            const next = new Set(prev);
                            if (on === true) next.add(p.id);
                            else next.delete(p.id);
                            return next;
                          })
                        }
                      />
                    ) : undefined
                  }
                  actions={
                    <ParticipantActions
                      session={s}
                      participant={p}
                      onAction={setAction}
                      onMove={canChangeBookings ? () => setMoving(p) : undefined}
                      onCancel={canChangeBookings ? () => setCancelling(p) : undefined}
                    />
                  }
                />
              ))}
            </ul>
          )}
          {cancelled.length > 0 && (
            <Collapsible>
              <CollapsibleTrigger asChild>
                <Button variant="ghost" size="sm" className="group -ml-2 w-fit">
                  <ChevronDownIcon className="transition-transform group-data-[state=open]:rotate-180" />
                  Cancelled bookings ({cancelled.length})
                </Button>
              </CollapsibleTrigger>
              <CollapsibleContent>
                <ul>
                  {cancelled.map((p) => (
                    <PracticalParticipantRow key={p.id} participant={p} now={now} canOpenApplication={canOpenApplication} />
                  ))}
                </ul>
              </CollapsibleContent>
            </Collapsible>
          )}
        </CardContent>
      </Card>

      <PracticalSessionDialog open={dialog === "edit"} session={s} onOpenChange={(o) => !o && setDialog(null)} />
      <VehicleDialog session={s} open={dialog === "vehicle"} onOpenChange={(o) => !o && setDialog(null)} />
      <InstructorDialog session={s} open={dialog === "instructor"} onOpenChange={(o) => !o && setDialog(null)} />
      <CancelSessionDialog session={s} open={dialog === "cancel"} onOpenChange={(o) => !o && setDialog(null)} />
      <AddApplicantsSheet session={s} open={dialog === "add"} onOpenChange={(o) => !o && setDialog(null)} />
      <MoveBookingDialog session={s} participant={moving} onOpenChange={(o) => !o && setMoving(null)} />
      <CancelBookingDialog sessionId={s.id} participant={cancelling} onOpenChange={(o) => !o && setCancelling(null)} />
      <DrivingActionDialog session={s} action={action} readiness={readiness.data} onClose={() => setAction(null)} />
    </div>
  );
};

/** One practical session (office roles and its own instructor). */
export const PracticalSessionDetailView = ({ sessionId }: { sessionId: string }) => {
  const { hasPermission } = usePermissions();
  const allowed =
    hasPermission(TenantPermission.PRACTICAL_TRAINING_VIEW) || hasPermission(TenantPermission.PRACTICAL_TRAINING_TRAIN);
  const query = usePracticalSession(sessionId);

  if (!allowed) {
    return <NoPermissionState message="Ask your school owner or admin for access to practical training." />;
  }
  if (query.isPending) {
    return (
      <div className="grid gap-6" aria-busy="true">
        <Skeleton className="h-8 w-72" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-64 w-full" />
        <span className="sr-only">Loading the session</span>
      </div>
    );
  }
  if (query.error instanceof ApiError && query.error.status === 404) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed p-10 text-center">
        <p className="font-medium">Session not found</p>
        <p className="text-muted-foreground text-sm">
          It may not exist, or it isn&apos;t currently assigned to you.
        </p>
      </div>
    );
  }
  if (query.isError) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed p-10 text-center">
        <p className="font-medium">Couldn&apos;t load this session</p>
        <Button variant="outline" onClick={() => query.refetch()} disabled={query.isFetching}>
          Retry
        </Button>
      </div>
    );
  }
  return <SessionDetail session={query.data} />;
};
