"use client";

import { useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import {
  ArrowLeftIcon,
  ArrowRightLeftIcon,
  CheckIcon,
  Loader2Icon,
  MessageSquarePlusIcon,
  MoreHorizontalIcon,
  PencilIcon,
  UserCogIcon,
  UserPlusIcon,
  UserXIcon,
  XCircleIcon,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardAction,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { NoPermissionState } from "@/components/common/no-permission-state";
import { SignedPhotoAvatar } from "@/components/common/signed-photo-avatar";
import { ApplicationStatusBadge } from "@/components/licence-applications/application-badges";
import { usePermissions } from "@/hooks/auth/usePermissions";
import { useApplicantPhotoLink } from "@/hooks/licence-applications/useLicenceApplications";
import { useTheorySession } from "@/hooks/theory-training/useTheoryTraining";
import { useRecordAttendance, useRecordBulkAttendance } from "@/hooks/theory-training/useTheoryMutations";
import { getApiErrorMessage, isGloballyHandledError } from "@/lib/api/error-messages";
import { ApiError } from "@/lib/api/client";
import { formatDateTime } from "@/lib/dates";
import { bookedLabel, formatSessionTime, sessionTitle } from "@/lib/theory-training";
import { cn } from "@/lib/utils";
import { THEORY_MY_SESSIONS, THEORY_TRAINING, applicationDetail } from "@/shared/constants/pageUrls";
import { TenantPermission } from "@/shared/constants/permissions";
import {
  ATTENDANCE_LABELS,
  THEORY_LANGUAGE_LABELS,
  THEORY_OUTCOME_LABELS,
} from "@/shared/constants/theory-training";
import type { AttendanceStatus, MarkedAttendance, Participant, TheorySessionDetail } from "@/types/theory-training";
import { AddApplicantsSheet } from "./add-applicants-sheet";
import { AttendanceActionDialog, type AttendanceAction } from "./attendance-dialogs";
import { CheckInPanel } from "./check-in-panel";
import { SessionRunControls } from "./session-run-controls";
import { WalkInSheet } from "./walk-in-sheet";
import { CancelBookingDialog, MoveBookingDialog } from "./booking-dialogs";
import { CancelSessionDialog, TrainerDialog } from "./session-action-dialogs";
import { SessionFlags, SessionStatusBadge } from "./session-badges";
import { SessionDialog } from "./session-dialog";

const ATTENDANCE_STYLES: Record<AttendanceStatus, string> = {
  PENDING: "",
  ATTENDED: "border-transparent bg-emerald-100 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-200",
  ABSENT: "border-transparent bg-red-100 text-red-900 dark:bg-red-500/20 dark:text-red-200",
  CANCELLED: "text-muted-foreground",
};

const ParticipantPhoto = ({ participant }: { participant: Participant }) => {
  const { application } = participant;
  // Keyed per roster view; the snapshot photo rarely changes.
  const link = useApplicantPhotoLink(application.id, application.hasPhoto ? "roster" : null);
  return (
    <SignedPhotoAvatar
      url={link.data?.url ?? null}
      hasPhoto={application.hasPhoto}
      loading={link.isPending}
      name={application.nameWithInitials}
      onExpired={() => void link.refetch()}
    />
  );
};

const ParticipantRow = ({
  participant: p,
  all,
  canOpenApplication,
  onMove,
  onCancel,
  leading,
  actions,
  highlighted,
}: {
  participant: Participant;
  all: Participant[];
  canOpenApplication: boolean;
  /** Pending bookings, with THEORY_TRAINING_MANAGE. */
  onMove?: (p: Participant) => void;
  onCancel?: (p: Participant) => void;
  /** e.g. the bulk-selection checkbox. */
  leading?: ReactNode;
  /** Attendance / outcome actions. */
  actions?: ReactNode;
  /** Pointed at by "Review" when completing. */
  highlighted?: boolean;
}) => {
  const cancelled = p.attendanceStatus === "CANCELLED";
  const movedFrom = p.rescheduledFromParticipantId
    ? all.some((x) => x.id === p.rescheduledFromParticipantId)
      ? "Moved within this session"
      : "Moved from another session"
    : null;
  return (
    <li
      className={cn(
        "flex flex-wrap items-start gap-3 border-b py-3 last:border-b-0",
        cancelled && "opacity-60",
        highlighted && "bg-amber-50 ring-2 ring-amber-300 dark:bg-amber-500/10 dark:ring-amber-500/40 -mx-2 rounded-md px-2",
      )}
    >
      {leading}
      <ParticipantPhoto participant={p} />
      <div className="grid min-w-0 flex-1 gap-1">
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-medium wrap-break-word">{p.application.nameWithInitials}</span>
          {canOpenApplication ? (
            <Link
              href={applicationDetail(p.application.id)}
              className="font-mono text-sm underline-offset-4 hover:underline"
            >
              {p.application.applicationNumber}
            </Link>
          ) : (
            <span className="font-mono text-sm">{p.application.applicationNumber}</span>
          )}
          <ApplicationStatusBadge status={p.application.status} />
        </span>
        <span className="flex flex-wrap items-center gap-2 text-xs">
          <Badge variant="outline" className={ATTENDANCE_STYLES[p.attendanceStatus]}>
            {ATTENDANCE_LABELS[p.attendanceStatus] ?? p.attendanceStatus}
          </Badge>
          {p.attendanceSource && (
            <span className="text-muted-foreground">{p.attendanceSource === "QR" ? "QR check-in" : "Marked by hand"}</span>
          )}
          {p.attendedAt && <span className="text-muted-foreground">{formatDateTime(p.attendedAt)}</span>}
          {p.walkIn && <Badge variant="secondary">Walk-in</Badge>}
          {movedFrom && <Badge variant="secondary">{movedFrom}</Badge>}
          {p.cycle > 1 && <span className="text-muted-foreground">Cycle {p.cycle}</span>}
        </span>
        {p.absenceNotes && <span className="text-muted-foreground text-xs">Absence: {p.absenceNotes}</span>}
        {p.outcome && (
          <span className="text-xs">
            <span className="font-medium">{THEORY_OUTCOME_LABELS[p.outcome] ?? p.outcome}</span>
            {p.feedback && <span className="wrap-break-word"> · {p.feedback}</span>}
            {p.outcomeRecordedBy && <span className="text-muted-foreground"> · {p.outcomeRecordedBy.fullName}</span>}
          </span>
        )}
        {p.attendanceStatus === "ATTENDED" && !p.outcome && (
          <span className="text-xs text-amber-700 dark:text-amber-400">Feedback pending</span>
        )}
        {p.cancellation && (
          <span className="text-muted-foreground text-xs">
            Cancelled {formatDateTime(p.cancellation.at)} by {p.cancellation.by.fullName}: {p.cancellation.reason}
          </span>
        )}
      </div>
      {(actions || (p.attendanceStatus === "PENDING" && (onMove || onCancel))) && (
        <div className="flex flex-wrap items-center gap-1">
          {actions}
          {p.attendanceStatus === "PENDING" && onMove && (
            <Button size="sm" variant="ghost" onClick={() => onMove(p)}>
              <ArrowRightLeftIcon />
              Move
            </Button>
          )}
          {p.attendanceStatus === "PENDING" && onCancel && (
            <Button
              size="sm"
              variant="ghost"
              className="text-destructive"
              onClick={() => onCancel(p)}
              aria-label={`Cancel ${p.application.nameWithInitials}'s booking`}
            >
              <XCircleIcon />
              Cancel
            </Button>
          )}
        </div>
      )}
    </li>
  );
};

/** Present / Absent while unmarked; outcome once present; corrections in a menu. */
const RowActions = ({
  participant: p,
  canRecordAttendance,
  canRecordOutcome,
  canCorrect,
  marking,
  onPresent,
  onAction,
}: {
  participant: Participant;
  canRecordAttendance: boolean;
  canRecordOutcome: boolean;
  canCorrect: boolean;
  marking: boolean;
  onPresent: (p: Participant) => void;
  onAction: (action: AttendanceAction) => void;
}) => {
  const name = p.application.nameWithInitials;
  const correctable = canCorrect && (p.attendanceStatus === "ATTENDED" || p.attendanceStatus === "ABSENT");
  return (
    <>
      {canRecordAttendance && p.attendanceStatus === "PENDING" && (
        <>
          <Button size="sm" variant="outline" onClick={() => onPresent(p)} disabled={marking} aria-label={`Mark ${name} present`}>
            {marking ? <Loader2Icon className="animate-spin" /> : <CheckIcon />}
            Present
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => onAction({ kind: "absent", participant: p })}
            disabled={marking}
            aria-label={`Mark ${name} absent`}
          >
            <UserXIcon />
            Absent
          </Button>
        </>
      )}
      {canRecordOutcome && p.attendanceStatus === "ATTENDED" && !p.outcome && (
        <Button size="sm" onClick={() => onAction({ kind: "outcome", participant: p })}>
          <MessageSquarePlusIcon />
          Outcome
        </Button>
      )}
      {correctable && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="icon" variant="ghost" className="size-8" aria-label={`Corrections for ${name}`}>
              <MoreHorizontalIcon />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => onAction({ kind: "correct-attendance", participant: p })}>
              {p.attendanceStatus === "ATTENDED" ? "Correct to absent" : "Correct to present"}
            </DropdownMenuItem>
            {p.outcome && (
              <DropdownMenuItem onSelect={() => onAction({ kind: "correct-outcome", participant: p })}>
                Correct outcome
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </>
  );
};

const Fact = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="grid gap-0.5">
    <dt className="text-muted-foreground text-xs">{label}</dt>
    <dd className="text-sm">{children}</dd>
  </div>
);

const SessionDetail = ({ session: s }: { session: TheorySessionDetail }) => {
  const { hasPermission, canWrite } = usePermissions();
  const canOpenApplication = hasPermission(TenantPermission.APPLICATIONS_VIEW);
  const canSeeList = hasPermission(TenantPermission.THEORY_TRAINING_VIEW);
  const canTrain = hasPermission(TenantPermission.THEORY_TRAINING_TRAIN);
  // Cancelling / moving pending bookings (the backend re-checks).
  const canManageBookings = canWrite(TenantPermission.THEORY_TRAINING_MANAGE);
  const canCorrect = canWrite(TenantPermission.THEORY_TRAINING_CORRECT);
  const [dialog, setDialog] = useState<"edit" | "trainer" | "cancel" | "add" | "walk-in" | null>(null);
  const [action, setAction] = useState<AttendanceAction | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [highlight, setHighlight] = useState<Set<string>>(new Set());
  const roster = useRef<HTMLDivElement>(null);
  const record = useRecordAttendance(s.id);
  const bulk = useRecordBulkAttendance(s.id);
  const [moving, setMoving] = useState<Participant | null>(null);
  const [cancellingBooking, setCancellingBooking] = useState<Participant | null>(null);
  const caps = s.capabilities;
  const active = s.participants.filter((p) => p.attendanceStatus !== "CANCELLED");
  const cancelled = s.participants.filter((p) => p.attendanceStatus === "CANCELLED");
  const trainerLocked = !caps.canAssignTrainer && (s.status === "IN_PROGRESS" || s.status === "COMPLETED");
  const canMark = caps.canRecordAttendance;
  // Only unmarked bookings can be selected; drop any that changed meanwhile.
  const pendingIds = new Set(active.filter((p) => p.attendanceStatus === "PENDING").map((p) => p.id));
  const chosen = [...selected].filter((id) => pendingIds.has(id));

  const markPresent = (p: Participant) =>
    record.mutate(
      { participantId: p.id, status: "ATTENDED" },
      {
        onSuccess: () => toast.success(`${p.application.nameWithInitials}: present`),
        onError: (e) => {
          if (!isGloballyHandledError(e)) toast.error(getApiErrorMessage(e));
        },
      },
    );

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

  return (
    <div className="grid gap-6">
      {(canSeeList || canTrain) && (
        <Link
          href={canSeeList ? THEORY_TRAINING : THEORY_MY_SESSIONS}
          className="text-muted-foreground hover:text-foreground flex w-fit items-center gap-1 text-sm"
        >
          <ArrowLeftIcon className="size-4" aria-hidden />
          {canSeeList ? "Written test training" : "My written test sessions"}
        </Link>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="grid gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xl font-semibold tracking-tight">{sessionTitle(s)}</h2>
            <SessionStatusBadge status={s.status} />
            <SessionFlags session={s} />
          </div>
          <p className="text-muted-foreground text-sm">
            {formatSessionTime(s.scheduledStartAt, s.scheduledEndAt)} · {s.branch.name}
          </p>
          {s.isOverdue && (
            <p className="text-sm text-amber-700 dark:text-amber-400">
              This session&apos;s time has passed and it wasn&apos;t started. Reschedule or cancel it.
            </p>
          )}
        </div>
        {(caps.canEdit || caps.canAssignTrainer || caps.canCancel || caps.canStart || caps.canComplete || s.status === "SCHEDULED") && (
          <div className="flex flex-wrap gap-2">
            <SessionRunControls session={s} onReview={review} />
            {caps.canEdit && (
              <Button variant="outline" onClick={() => setDialog("edit")}>
                <PencilIcon />
                {s.isOverdue ? "Reschedule" : "Edit"}
              </Button>
            )}
            {caps.canAssignTrainer && (
              <Button variant="outline" onClick={() => setDialog("trainer")}>
                <UserCogIcon />
                {s.trainer ? "Change trainer" : "Assign trainer"}
              </Button>
            )}
            {caps.canCancel && (
              <Button variant="outline" className="text-destructive" onClick={() => setDialog("cancel")}>
                <XCircleIcon />
                Cancel session
              </Button>
            )}
          </div>
        )}
      </div>

      <Card>
        <CardContent>
          <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Fact label="Trainer">
              {s.trainer ? s.trainer.fullName : <span className="text-amber-700 dark:text-amber-400">Not assigned</span>}
              {trainerLocked && (
                <span className="text-muted-foreground block text-xs">Locked once the session has started.</span>
              )}
            </Fact>
            <Fact label="Booked">
              {bookedLabel(s)}
              {s.capacity ? "" : " (no limit)"}
            </Fact>
            <Fact label="Language">{s.language ? THEORY_LANGUAGE_LABELS[s.language] : "—"}</Fact>
            <Fact label="Location">{s.location || "—"}</Fact>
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
            <Fact label="Attendance">
              {s.counts.attended} present · {s.counts.absent} absent · {s.counts.pending} not marked
            </Fact>
            <Fact label="Feedback pending">{s.counts.pendingFeedback}</Fact>
          </dl>
          {s.notes && <p className="mt-4 text-sm wrap-break-word">{s.notes}</p>}
          {s.cancellation && (
            <p className="text-muted-foreground mt-4 text-sm">
              Cancelled {formatDateTime(s.cancellation.at)} by {s.cancellation.by.fullName}: {s.cancellation.reason}
            </p>
          )}
          <p className="text-muted-foreground mt-4 text-xs">
            Created {formatDateTime(s.createdAt)}
            {s.createdBy && ` by ${s.createdBy.fullName}`}
          </p>
        </CardContent>
      </Card>

      {canMark && s.status === "IN_PROGRESS" && <CheckInPanel sessionId={s.id} />}

      <Card ref={roster} className="scroll-mt-4">
        <CardHeader>
          <CardTitle>Applicants ({active.length})</CardTitle>
          <CardDescription>
            Attendance and outcome are separate. The stage completes only on a &ldquo;Sufficient&rdquo; outcome.
          </CardDescription>
          {(caps.canEnrol || caps.canEnrolWalkIn) && (
            <CardAction className="flex flex-wrap gap-2">
              {caps.canEnrol && (
                <Button size="sm" onClick={() => setDialog("add")}>
                  <UserPlusIcon />
                  Add applicants
                </Button>
              )}
              {caps.canEnrolWalkIn && (
                <Button size="sm" variant="outline" onClick={() => setDialog("walk-in")}>
                  <UserPlusIcon />
                  Add walk-in
                </Button>
              )}
            </CardAction>
          )}
        </CardHeader>
        <CardContent>
          {canMark && chosen.length > 0 && (
            <div className="bg-muted/60 mb-3 flex flex-wrap items-center gap-2 rounded-md p-2 text-sm" role="region" aria-label="Selected applicants">
              <span className="mr-auto font-medium">{chosen.length} selected</span>
              <Button size="sm" variant="outline" onClick={() => markBulk("ATTENDED")} disabled={bulk.isPending}>
                {bulk.isPending ? <Loader2Icon className="animate-spin" /> : <CheckIcon />}
                Mark present
              </Button>
              <Button size="sm" variant="outline" onClick={() => markBulk("ABSENT")} disabled={bulk.isPending}>
                <UserXIcon />
                Mark absent
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())} disabled={bulk.isPending}>
                Clear
              </Button>
            </div>
          )}
          {active.length === 0 ? (
            <p className="text-muted-foreground rounded-lg border border-dashed p-8 text-center text-sm">
              Nobody is booked into this session yet.
            </p>
          ) : (
            <ul>
              {active.map((p) => (
                <ParticipantRow
                  key={p.id}
                  participant={p}
                  all={s.participants}
                  canOpenApplication={canOpenApplication}
                  onMove={canManageBookings ? setMoving : undefined}
                  onCancel={canManageBookings ? setCancellingBooking : undefined}
                  highlighted={highlight.has(p.id) && p.attendanceStatus === "PENDING"}
                  leading={
                    canMark && p.attendanceStatus === "PENDING" ? (
                      <Checkbox
                        className="mt-3"
                        checked={selected.has(p.id)}
                        onCheckedChange={(on) =>
                          setSelected((prev) => {
                            const next = new Set(prev);
                            if (on === true) next.add(p.id);
                            else next.delete(p.id);
                            return next;
                          })
                        }
                        disabled={bulk.isPending}
                        aria-label={`Select ${p.application.nameWithInitials}`}
                      />
                    ) : undefined
                  }
                  actions={
                    <RowActions
                      participant={p}
                      canRecordAttendance={canMark}
                      canRecordOutcome={caps.canRecordOutcome}
                      canCorrect={canCorrect}
                      marking={record.isPending && record.variables?.participantId === p.id}
                      onPresent={markPresent}
                      onAction={setAction}
                    />
                  }
                />
              ))}
            </ul>
          )}
          {cancelled.length > 0 && (
            <details className="mt-4">
              <summary className="text-muted-foreground hover:text-foreground cursor-pointer text-sm">
                Cancelled bookings ({cancelled.length})
              </summary>
              <ul className="mt-2">
                {cancelled.map((p) => (
                  <ParticipantRow
                    key={p.id}
                    participant={p}
                    all={s.participants}
                    canOpenApplication={canOpenApplication}
                  />
                ))}
              </ul>
            </details>
          )}
        </CardContent>
      </Card>

      <SessionDialog
        open={caps.canEdit && dialog === "edit"}
        session={s}
        onOpenChange={(o) => !o && setDialog(null)}
      />
      <TrainerDialog
        session={s}
        open={caps.canAssignTrainer && dialog === "trainer"}
        onOpenChange={(o) => !o && setDialog(null)}
      />
      <CancelSessionDialog
        session={s}
        open={caps.canCancel && dialog === "cancel"}
        onOpenChange={(o) => !o && setDialog(null)}
      />
      <AddApplicantsSheet
        session={s}
        open={caps.canEnrol && dialog === "add"}
        onOpenChange={(o) => !o && setDialog(null)}
      />
      <MoveBookingDialog
        participant={canManageBookings ? moving : null}
        fromSession={s}
        onOpenChange={(o) => !o && setMoving(null)}
      />
      <CancelBookingDialog
        participant={canManageBookings ? cancellingBooking : null}
        onOpenChange={(o) => !o && setCancellingBooking(null)}
      />
      <WalkInSheet
        sessionId={s.id}
        open={caps.canEnrolWalkIn && dialog === "walk-in"}
        onOpenChange={(o) => !o && setDialog(null)}
      />
      <AttendanceActionDialog sessionId={s.id} action={action} onOpenChange={(o) => !o && setAction(null)} />
    </div>
  );
};

/** One written test training session (admins and its trainer). */
export const SessionDetailView = ({ sessionId }: { sessionId: string }) => {
  const { hasPermission } = usePermissions();
  const allowed =
    hasPermission(TenantPermission.THEORY_TRAINING_VIEW) || hasPermission(TenantPermission.THEORY_TRAINING_TRAIN);
  const query = useTheorySession(sessionId);

  if (!allowed) {
    return <NoPermissionState message="Ask your school owner or admin for access to written test training." />;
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
        <p className="text-muted-foreground text-sm">It may not exist, or it isn&apos;t one of your sessions.</p>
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
