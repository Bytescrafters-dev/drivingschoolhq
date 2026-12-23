"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { AlertTriangleIcon, CarIcon, CheckCircle2Icon, GlassesIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { SignedPhotoAvatar } from "@/components/common/signed-photo-avatar";
import { ApplicationStatusBadge } from "@/components/licence-applications/application-badges";
import { useApplicantPhotoLink } from "@/hooks/licence-applications/useLicenceApplications";
import { formatCalendarDate, formatDateTime } from "@/lib/dates";
import {
  blockingConditions,
  conditionLabel,
  elapsedSeconds,
  formatClock,
  formatDuration,
  onExistingLicence,
  restrictionLabel,
} from "@/lib/practical-training";
import { cn } from "@/lib/utils";
import { applicationDetail } from "@/shared/constants/pageUrls";
import type { DrivingReadiness, PracticalParticipant } from "@/types/practical-training";
import { PracticalAttendanceBadge, PracticalOutcomeBadge } from "./session-badges";

/** The current time, ticking every second while `active`. */
export const useNow = (active: boolean) => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    // The first tick corrects a value from before the turn started (shown as 0:00, never negative).
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [active]);
  return now;
};

const Photo = ({ participant }: { participant: PracticalParticipant }) => {
  const { application } = participant;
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

/**
 * What stands in the way of driving today, plus the restrictions the
 * instructor must apply (lenses, official restrictions). Never "eligible".
 */
export const ReadinessSummary = ({ readiness, compact }: { readiness: DrivingReadiness; compact?: boolean }) => {
  const blocking = blockingConditions(readiness.conditions);
  const existing = onExistingLicence(readiness.conditions);
  const restrictions = [
    ...readiness.medicalRestrictions.map(restrictionLabel),
    ...(readiness.officialRestrictions ? [readiness.officialRestrictions] : []),
  ];
  return (
    <div className={cn("grid gap-1 text-xs", !compact && "rounded-md border p-2")}>
      {blocking.length > 0 ? (
        <span className="flex flex-wrap items-center gap-1 text-red-800 dark:text-red-300">
          <AlertTriangleIcon className="size-3.5 shrink-0" aria-hidden />
          <span className="font-medium">Can&apos;t drive today:</span>
          {blocking.map(conditionLabel).join(", ")}
        </span>
      ) : existing ? (
        <span className="flex items-center gap-1 text-amber-800 dark:text-amber-300">
          <AlertTriangleIcon className="size-3.5 shrink-0" aria-hidden />
          No learner permit needed: check their existing licence before driving.
        </span>
      ) : (
        <span className="flex items-center gap-1 text-emerald-800 dark:text-emerald-300">
          <CheckCircle2Icon className="size-3.5 shrink-0" aria-hidden />
          No recorded conditions
          {readiness.permitValidUntil ? ` · permit valid until ${formatCalendarDate(readiness.permitValidUntil)}` : ""}
        </span>
      )}
      {restrictions.length > 0 && (
        <span className="flex flex-wrap items-center gap-1 font-medium text-sky-900 dark:text-sky-200">
          <GlassesIcon className="size-3.5 shrink-0" aria-hidden />
          Apply: {restrictions.join(" · ")}
        </span>
      )}
    </div>
  );
};

/** One booked applicant: attendance, driving turns, driving time and assessment. */
export const PracticalParticipantRow = ({
  participant: p,
  readiness,
  now,
  canOpenApplication,
  leading,
  actions,
  highlighted,
}: {
  participant: PracticalParticipant;
  /** undefined: not loaded (or not visible to this user). */
  readiness?: DrivingReadiness | null;
  now: number;
  canOpenApplication: boolean;
  leading?: ReactNode;
  actions?: ReactNode;
  highlighted?: boolean;
}) => {
  const cancelled = p.attendanceStatus === "CANCELLED";
  const finished = p.turns.filter((t) => t.endedAt);
  return (
    <li
      className={cn(
        "flex flex-wrap items-start gap-3 border-b py-3 last:border-b-0",
        cancelled && "opacity-60",
        p.activeTurn && "-mx-2 rounded-md bg-sky-50 px-2 dark:bg-sky-500/10",
        highlighted && "-mx-2 rounded-md bg-amber-50 px-2 ring-2 ring-amber-300 dark:bg-amber-500/10 dark:ring-amber-500/40",
      )}
    >
      {leading}
      <Photo participant={p} />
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
          <PracticalAttendanceBadge status={p.attendanceStatus} />
          {p.attendanceSource && (
            <span className="text-muted-foreground">{p.attendanceSource === "QR" ? "QR check-in" : "Marked by hand"}</span>
          )}
          {p.walkIn && <Badge variant="secondary">Walk-in</Badge>}
          {p.conditional && <Badge variant="outline">Booked with open conditions</Badge>}
          {p.cycle > 1 && <span className="text-muted-foreground">Cycle {p.cycle}</span>}
        </span>
        {p.activeTurn && (
          <span className="flex items-center gap-1.5 text-sm font-medium text-sky-900 dark:text-sky-200" role="timer">
            <CarIcon className="size-4" aria-hidden />
            Driving · {formatClock(elapsedSeconds(p.activeTurn.startedAt, now))}
          </span>
        )}
        {finished.length > 0 && (
          <span className="text-muted-foreground text-xs">
            Drove {finished.length} time{finished.length === 1 ? "" : "s"} · {formatDuration(p.drivingSeconds)}
            {p.turns.some((t) => t.authorization === "EXISTING_LICENCE_CONFIRMED") && " · on an existing licence"}
          </span>
        )}
        {p.noDrivingReason && <span className="text-muted-foreground text-xs">Didn&apos;t drive: {p.noDrivingReason}</span>}
        {p.absenceNotes && <span className="text-muted-foreground text-xs">Absence: {p.absenceNotes}</span>}
        {p.outcome && (
          <span className="flex flex-wrap items-center gap-1.5 text-xs">
            <PracticalOutcomeBadge outcome={p.outcome} />
            {p.feedback && <span className="wrap-break-word">{p.feedback}</span>}
            {p.outcomeRecordedBy && <span className="text-muted-foreground">· {p.outcomeRecordedBy.fullName}</span>}
          </span>
        )}
        {p.feedbackDue && (
          <span className="text-xs text-amber-700 dark:text-amber-400">
            {p.outcome ? "Drove again since the assessment: assess again" : "Needs an assessment"}
          </span>
        )}
        {readiness && !cancelled && p.attendanceStatus !== "ABSENT" && <ReadinessSummary readiness={readiness} />}
        {p.cancellation && (
          <span className="text-muted-foreground text-xs">
            Cancelled {formatDateTime(p.cancellation.at)}
            {p.cancellation.by ? ` by ${p.cancellation.by.fullName}` : ""}
            {p.cancellation.reason ? `: ${p.cancellation.reason}` : ""}
          </span>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-1">{actions}</div>}
    </li>
  );
};
