"use client";

import { useState } from "react";
import {
  AlertTriangleIcon,
  CalendarClockIcon,
  CalendarPlusIcon,
  CheckCircle2Icon,
  ChevronDownIcon,
  ClipboardPenIcon,
  EyeIcon,
  HistoryIcon,
  PencilIcon,
  PencilLineIcon,
  UserCheckIcon,
  XCircleIcon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useApplicationDocuments,
  useMedicalAssessments,
} from "@/hooks/licence-applications/useLicenceApplications";
import { formatCalendarDate, formatDateTime } from "@/lib/dates";
import {
  findMedicalCertificateItem,
  groupOutcomes,
  isFullFile,
  medicalReasonText,
  medicalSummaryText,
  medicalWarningText,
} from "@/lib/licence-applications";
import { cn } from "@/lib/utils";
import {
  MEDICAL_HISTORY_LABELS,
  MEDICAL_OUTCOME_LABELS,
  MEDICAL_STATUS_LABELS,
  RESTRICTION_TYPE_LABELS,
} from "@/shared/constants/licence-applications";
import type {
  ApplicationDocument,
  MedicalAssessment,
  MedicalOutcome,
  MedicalRestriction,
  MedicalStageSummary,
} from "@/types/licence-application";
import { ScanViewerDialog } from "./document-scans";
import {
  AppointmentDialog,
  CancelMedicalDialog,
  MarkAttendedDialog,
} from "./medical-appointment-dialogs";
import { MedicalResultSheet, type ResultTarget } from "./medical-result-sheet";

// ── Small pieces ───────────────────────────────────────────────────────────

const OUTCOME_STYLES: Record<MedicalOutcome, string> = {
  FIT: "bg-emerald-100 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-200",
  FIT_WITH_RESTRICTIONS: "bg-sky-100 text-sky-900 dark:bg-sky-500/20 dark:text-sky-200",
  NOT_FIT: "bg-red-100 text-red-900 dark:bg-red-500/20 dark:text-red-200",
  FURTHER_ASSESSMENT_REQUIRED: "bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200",
  UNKNOWN: "bg-muted text-muted-foreground",
};

export const OutcomeBadge = ({ outcome }: { outcome: MedicalOutcome | null }) =>
  outcome ? (
    <Badge className={cn("border-transparent", OUTCOME_STYLES[outcome])}>{MEDICAL_OUTCOME_LABELS[outcome]}</Badge>
  ) : (
    <Badge variant="outline" className="text-muted-foreground">
      Not covered
    </Badge>
  );

const RestrictionChips = ({ restrictions }: { restrictions: MedicalRestriction[] }) =>
  restrictions.length === 0 ? null : (
    <ul className="grid gap-1">
      {restrictions.map((r) => (
        <li key={r.id} className="text-xs">
          <Badge variant="outline">{RESTRICTION_TYPE_LABELS[r.restrictionType] ?? r.restrictionType}</Badge>
          {r.instructions && <span className="ml-1.5 wrap-break-word">{r.instructions}</span>}
          {r.authorityReference && <span className="text-muted-foreground"> · Ref {r.authorityReference}</span>}
        </li>
      ))}
    </ul>
  );

/** The stage header's second line: short status, restrictions, warnings. */
export const MedicalHeaderLine = ({ medical }: { medical: MedicalStageSummary }) => {
  const muted = medical.summaryCode === "NOT_REQUIRED";
  const attention = medical.summaryCode === "ACTION_REQUIRED";
  const warnings = "warnings" in medical ? medical.warnings : [];
  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-normal">
      <span
        className={cn(
          muted ? "text-muted-foreground" : attention ? "text-amber-700 dark:text-amber-400" : "text-foreground",
        )}
      >
        {medicalSummaryText(medical, formatDateTime)}
      </span>
      {medical.hasEffectiveRestrictions && (
        <Badge className="border-transparent bg-sky-100 text-sky-900 dark:bg-sky-500/20 dark:text-sky-200">
          With restrictions
        </Badge>
      )}
      {warnings.map((w) => (
        <span key={w} className="flex items-center gap-1 text-amber-700 dark:text-amber-400">
          <AlertTriangleIcon className="size-3" aria-hidden />
          {medicalWarningText(w)}
        </span>
      ))}
    </span>
  );
};

// ── Reduced view (instructors, accountants) ────────────────────────────────

const ReducedSummary = ({ medical }: { medical: MedicalStageSummary }) => (
  <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
    <div>
      <dt className="text-muted-foreground text-xs">Classes covered</dt>
      <dd>
        {medical.coveredClassCount} of {medical.requiredClassCount}
      </dd>
    </div>
    {medical.uncoveredClassCodes.length > 0 && (
      <div>
        <dt className="text-muted-foreground text-xs">Not covered yet</dt>
        <dd className="font-mono">{medical.uncoveredClassCodes.join(", ")}</dd>
      </div>
    )}
    <div>
      <dt className="text-muted-foreground text-xs">Restrictions apply</dt>
      <dd>{medical.hasEffectiveRestrictions ? "Yes" : "No"}</dd>
    </div>
    {medical.nextAppointmentAt && (
      <div>
        <dt className="text-muted-foreground text-xs">Next appointment</dt>
        <dd>{formatDateTime(medical.nextAppointmentAt)}</dd>
      </div>
    )}
    <p className="text-muted-foreground text-xs sm:col-span-2">
      Medical details are visible to front desk and managers.
    </p>
  </dl>
);

// ── One assessment ─────────────────────────────────────────────────────────

type Actions = {
  onRecord: (a: MedicalAssessment) => void;
  onAttend: (a: MedicalAssessment) => void;
  onEdit: (a: MedicalAssessment) => void;
  onCancel: (a: MedicalAssessment) => void;
  onCorrect: (a: MedicalAssessment) => void;
  onViewScan: () => void;
};

const AssessmentCard = ({
  assessment: a,
  all,
  canManage,
  scanViewable,
  actions,
}: {
  assessment: MedicalAssessment;
  all: MedicalAssessment[];
  canManage: boolean;
  /** This record's scan is the checklist's current copy (and the user may open scans). */
  scanViewable: boolean;
  actions: Actions;
}) => {
  const supersededBy = a.supersededByAssessmentId
    ? all.find((x) => x.id === a.supersededByAssessmentId)
    : undefined;
  const corrects = a.correction ? all.find((x) => x.id === a.correction?.supersedesAssessmentId) : undefined;
  const superseded = Boolean(a.supersededByAssessmentId);
  const cancelled = a.status === "CANCELLED";
  const restrictionsByClass = (classId: string) =>
    a.restrictions.filter((r) => r.applicationVehicleClassId === classId);
  const allClassRestrictions = a.restrictions.filter((r) => r.applicationVehicleClassId === null);

  return (
    <li className={cn("grid gap-3 rounded-lg border p-4", (superseded || cancelled) && "bg-muted/40")}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="grid gap-1">
          <span className="flex flex-wrap items-center gap-2">
            <Badge variant={a.status === "RESULT_RECORDED" ? "default" : "outline"} className={cn(superseded && "opacity-60")}>
              {MEDICAL_STATUS_LABELS[a.status]}
            </Badge>
            {superseded && <Badge variant="secondary">Superseded</Badge>}
            {a.correction && <Badge variant="outline">Correction</Badge>}
            <span className={cn("text-sm font-medium", superseded && "text-muted-foreground line-through")}>
              {a.assessmentDate
                ? `Assessed ${formatCalendarDate(a.assessmentDate)}`
                : a.appointment
                  ? formatDateTime(a.appointment.scheduledAt)
                  : ""}
            </span>
          </span>
          <span className="text-muted-foreground text-xs">
            {[
              a.appointment && a.assessmentDate && `Appointment ${formatDateTime(a.appointment.scheduledAt)}`,
              a.appointment?.appointmentReference && `Ref ${a.appointment.appointmentReference}`,
              a.provider,
              a.location,
            ]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </div>
        {canManage && !superseded && (
          <div className="flex flex-wrap gap-1">
            {(a.status === "SCHEDULED" || a.status === "PENDING_RESULT") && (
              <Button size="sm" onClick={() => actions.onRecord(a)}>
                <ClipboardPenIcon />
                Record result
              </Button>
            )}
            {a.status === "SCHEDULED" && (
              <Button size="sm" variant="outline" onClick={() => actions.onAttend(a)}>
                <UserCheckIcon />
                Mark attended
              </Button>
            )}
            {(a.status === "SCHEDULED" || a.status === "PENDING_RESULT") && (
              <>
                <Button size="sm" variant="ghost" onClick={() => actions.onEdit(a)}>
                  <PencilIcon />
                  {a.status === "SCHEDULED" ? "Reschedule" : "Edit"}
                </Button>
                <Button size="sm" variant="ghost" className="text-destructive" onClick={() => actions.onCancel(a)}>
                  <XCircleIcon />
                  Cancel
                </Button>
              </>
            )}
            {a.status === "RESULT_RECORDED" && (
              <Button size="sm" variant="ghost" onClick={() => actions.onCorrect(a)}>
                <PencilLineIcon />
                Correct
              </Button>
            )}
          </div>
        )}
      </div>

      {superseded && supersededBy?.correction && (
        <p className="text-xs">
          Corrected on {formatDateTime(supersededBy.createdAt)}: {supersededBy.correction.reason}
        </p>
      )}
      {a.correction && (
        <p className="text-muted-foreground text-xs">
          Corrects the result
          {corrects?.assessmentDate ? ` of ${formatCalendarDate(corrects.assessmentDate)}` : ""}: {a.correction.reason}
        </p>
      )}
      {a.cancellation && (
        <p className="text-muted-foreground text-xs">
          Cancelled {formatDateTime(a.cancellation.at)} by {a.cancellation.by.fullName}: {a.cancellation.reason}
        </p>
      )}

      {a.classResults.length > 0 && (
        <ul className={cn("grid gap-2", superseded && "opacity-70")}>
          {a.classResults.map((r) => (
            <li key={r.applicationVehicleClassId} className="grid gap-1">
              <span className="flex flex-wrap items-center gap-2 text-sm">
                <span className={cn("font-mono font-medium", r.classStatus === "WITHDRAWN" && "line-through")}>
                  {r.code}
                </span>
                <OutcomeBadge outcome={r.outcome} />
                {r.classStatus === "WITHDRAWN" && <Badge variant="secondary">Withdrawn</Badge>}
              </span>
              {r.notes && <span className="text-muted-foreground text-xs wrap-break-word">{r.notes}</span>}
              <RestrictionChips restrictions={restrictionsByClass(r.applicationVehicleClassId)} />
            </li>
          ))}
        </ul>
      )}
      {allClassRestrictions.length > 0 && (
        <div className="grid gap-1">
          <span className="text-muted-foreground text-xs">All covered classes:</span>
          <RestrictionChips restrictions={allClassRestrictions} />
        </div>
      )}
      {a.restrictionDetailsPending && (
        <p className="text-xs text-amber-700 dark:text-amber-400">Restriction details to follow.</p>
      )}

      {(a.certificate.number || a.certificate.issuedDate || a.certificate.expiryDate || a.certificate.file) && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
          <span className="text-muted-foreground">Certificate</span>
          {a.certificate.number && <span>No. {a.certificate.number}</span>}
          {a.certificate.issuedDate && <span>Issued {formatCalendarDate(a.certificate.issuedDate)}</span>}
          {a.certificate.expiryDate && <span>Expires {formatCalendarDate(a.certificate.expiryDate)} (printed)</span>}
          {a.certificate.file &&
            (scanViewable ? (
              <Button size="sm" variant="outline" className="h-7" onClick={actions.onViewScan}>
                <EyeIcon />
                View scan
              </Button>
            ) : (
              <span className="text-muted-foreground">
                Scan {a.certificate.file.fileName}: replaced on the checklist since (see the document&apos;s history)
              </span>
            ))}
        </div>
      )}
      {a.notes && <p className="text-xs wrap-break-word">{a.notes}</p>}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-muted-foreground text-xs">
          {a.result
            ? `Result recorded ${formatDateTime(a.result.recordedAt)} by ${a.result.recordedBy.fullName}`
            : `Added ${formatDateTime(a.createdAt)} by ${a.createdBy.fullName}`}
        </span>
        {a.history.length > 0 && (
          <Collapsible>
            <CollapsibleTrigger className="text-muted-foreground hover:text-foreground group flex items-center gap-1 text-xs">
              <HistoryIcon className="size-3" aria-hidden />
              History ({a.history.length})
              <ChevronDownIcon className="size-3 transition-transform group-data-[state=open]:rotate-180" aria-hidden />
            </CollapsibleTrigger>
            <CollapsibleContent>
              <ol className="mt-2 grid gap-1.5 border-l pl-3">
                {[...a.history]
                  .sort((x, y) => y.createdAt.localeCompare(x.createdAt))
                  .map((h) => (
                    <li key={h.id} className="text-xs">
                      <span className="font-medium">{MEDICAL_HISTORY_LABELS[h.kind] ?? h.kind}</span>
                      {h.scheduledAt && ` · for ${formatDateTime(h.scheduledAt)}`}
                      <span className="text-muted-foreground">
                        {" "}
                        · {formatDateTime(h.createdAt)} · {h.actor.fullName}
                      </span>
                      {h.notes && <div className="text-muted-foreground wrap-break-word">{h.notes}</div>}
                    </li>
                  ))}
              </ol>
            </CollapsibleContent>
          </Collapsible>
        )}
      </div>
    </li>
  );
};

// ── Details ────────────────────────────────────────────────────────────────

const MedicalDetailsView = ({
  applicationId,
  canManage,
  canViewScans,
}: {
  applicationId: string;
  canManage: boolean;
  canViewScans: boolean;
}) => {
  const query = useMedicalAssessments(applicationId, true);
  const documents = useApplicationDocuments(applicationId);
  const [appointment, setAppointment] = useState<{ assessment: MedicalAssessment | null } | null>(null);
  const [attending, setAttending] = useState<MedicalAssessment | null>(null);
  const [cancelling, setCancelling] = useState<MedicalAssessment | null>(null);
  const [resultTarget, setResultTarget] = useState<ResultTarget | null>(null);
  const [viewingScan, setViewingScan] = useState(false);

  if (query.isPending) {
    return (
      <div className="grid gap-3" aria-busy="true">
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-32 w-full" />
        <span className="sr-only">Loading the medical details</span>
      </div>
    );
  }
  if (query.isError) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed p-6 text-center">
        <p className="text-sm">Couldn&apos;t load the medical details.</p>
        <Button variant="outline" size="sm" onClick={() => query.refetch()} disabled={query.isFetching}>
          Retry
        </Button>
      </div>
    );
  }

  const { summary, assessments } = query.data;
  const certificateItem: ApplicationDocument | null = findMedicalCertificateItem(documents.data);
  const currentScan = certificateItem && isFullFile(certificateItem.file) ? certificateItem.file : null;
  const showStart = canManage && summary.summaryCode !== "NOT_REQUIRED";
  const timing = summary.certificateTiming;
  const showReasons = summary.summaryCode !== "COMPLETED" && summary.reasons.length > 0;

  return (
    <div className="grid gap-5">
      {showStart && (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => setAppointment({ assessment: null })}>
            <CalendarPlusIcon />
            Schedule appointment
          </Button>
          <Button size="sm" variant="outline" onClick={() => setResultTarget({ mode: "past" })}>
            <ClipboardPenIcon />
            Record past assessment
          </Button>
        </div>
      )}

      {summary.classes.length > 0 && (
        <section className="grid gap-2" aria-label="Current result per class">
          <p className="text-sm">
            {groupOutcomes(summary.classes)
              .map((g) => `${g.label}: ${g.codes.join(", ")}`)
              .join(" · ")}
          </p>
          <ul className="grid gap-2 sm:grid-cols-2">
            {summary.classes.map((c) => (
              <li key={c.applicationVehicleClassId} className="grid gap-1.5 rounded-md border p-3">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="font-mono font-medium">{c.code}</span>
                  <OutcomeBadge outcome={c.current?.outcome ?? null} />
                </span>
                {c.current ? (
                  <span className="text-muted-foreground text-xs">
                    Assessed {formatCalendarDate(c.current.assessmentDate)}
                    {c.current.certificateIssuedDate &&
                      ` · Certificate ${formatCalendarDate(c.current.certificateIssuedDate)}`}
                    {c.current.certificateExpiryDate &&
                      ` · Expires ${formatCalendarDate(c.current.certificateExpiryDate)}`}
                  </span>
                ) : (
                  <span className="text-muted-foreground text-xs">No result recorded for this class.</span>
                )}
                {c.current && <RestrictionChips restrictions={c.current.restrictions} />}
                {c.current?.restrictionDetailsPending && (
                  <span className="text-xs text-amber-700 dark:text-amber-400">Restriction details to follow</span>
                )}
                {c.conflict && (
                  <span className="flex items-center gap-1 text-xs text-amber-700 dark:text-amber-400">
                    <AlertTriangleIcon className="size-3" aria-hidden />
                    Two different results on the same date: correct one of them.
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {(showReasons || summary.warnings.length > 0) && (
        <ul className="grid gap-1 text-sm">
          {showReasons &&
            summary.reasons.map((r) => (
              <li key={`${r.code}-${r.classCodes.join()}`} className="flex items-center gap-2">
                <AlertTriangleIcon className="size-4 text-amber-600" aria-hidden />
                {medicalReasonText(r)}
              </li>
            ))}
          {summary.warnings.map((w) => (
            <li key={w} className="flex items-center gap-2">
              <AlertTriangleIcon className="size-4 text-amber-600" aria-hidden />
              {medicalWarningText(w)}
            </li>
          ))}
        </ul>
      )}
      {summary.summaryCode === "COMPLETED" && (
        <p className="flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-400">
          <CheckCircle2Icon className="size-4" aria-hidden />
          Medical complete for every current class.
        </p>
      )}

      {(summary.nextAppointmentAt || timing?.indicativeLatestSubmissionDate || timing?.recordedExpiryDate) && (
        <ul className="grid gap-1 text-sm">
          {summary.nextAppointmentAt && (
            <li className="flex items-center gap-2">
              <CalendarClockIcon className="text-muted-foreground size-4" aria-hidden />
              Next appointment {formatDateTime(summary.nextAppointmentAt)}
            </li>
          )}
          {timing?.indicativeLatestSubmissionDate && (
            <li className="text-muted-foreground text-xs">
              Guide: submit to the DMT by {formatCalendarDate(timing.indicativeLatestSubmissionDate)}
              {timing.issuedDate && ` (certificate issued ${formatCalendarDate(timing.issuedDate)})`}. The
              Guidelines tab has the full check.
            </li>
          )}
          {timing?.recordedExpiryDate && (
            <li className="text-muted-foreground text-xs">
              Expiry printed on the certificate: {formatCalendarDate(timing.recordedExpiryDate)}
            </li>
          )}
        </ul>
      )}

      <section className="grid gap-2" aria-label="Medical records">
        <h4 className="text-sm font-semibold">Records</h4>
        {assessments.length === 0 ? (
          <p className="text-muted-foreground rounded-md border border-dashed p-4 text-center text-sm">
            No appointments or results yet.
          </p>
        ) : (
          <ul className="grid gap-3">
            {assessments.map((a) => (
              <AssessmentCard
                key={a.id}
                assessment={a}
                all={assessments}
                canManage={canManage}
                scanViewable={
                  canViewScans && Boolean(currentScan && a.certificate.file?.fileId === currentScan.fileId)
                }
                actions={{
                  onRecord: (x) => setResultTarget({ mode: "record", assessment: x }),
                  onAttend: setAttending,
                  onEdit: (x) => setAppointment({ assessment: x }),
                  onCancel: setCancelling,
                  onCorrect: (x) => setResultTarget({ mode: "correct", assessment: x }),
                  onViewScan: () => setViewingScan(true),
                }}
              />
            ))}
          </ul>
        )}
      </section>

      <AppointmentDialog
        applicationId={applicationId}
        open={canManage && Boolean(appointment)}
        assessment={appointment?.assessment ?? null}
        onOpenChange={(o) => !o && setAppointment(null)}
      />
      <MarkAttendedDialog
        applicationId={applicationId}
        assessment={canManage ? attending : null}
        onOpenChange={(o) => !o && setAttending(null)}
      />
      <CancelMedicalDialog
        applicationId={applicationId}
        assessment={canManage ? cancelling : null}
        onOpenChange={(o) => !o && setCancelling(null)}
      />
      <MedicalResultSheet
        applicationId={applicationId}
        target={canManage ? resultTarget : null}
        classes={summary.classes}
        certificateItem={certificateItem}
        onOpenChange={(o) => !o && setResultTarget(null)}
      />
      {certificateItem && currentScan && (
        <ScanViewerDialog
          applicationId={applicationId}
          document={certificateItem}
          file={currentScan}
          open={canViewScans && viewingScan}
          onOpenChange={setViewingScan}
        />
      )}
    </div>
  );
};

/** The medical stage's expanded content. */
export const MedicalStage = ({
  applicationId,
  medical,
  canView,
  canManage,
  canViewScans,
}: {
  applicationId: string;
  medical: MedicalStageSummary | null | undefined;
  /** MEDICAL_ASSESSMENTS_VIEW. */
  canView: boolean;
  /** canWrite(MEDICAL_ASSESSMENTS_MANAGE) and the application is open. */
  canManage: boolean;
  /** APPLICATIONS_MANAGE: open certificate scans. */
  canViewScans: boolean;
}) => {
  if (!medical) {
    return <p className="text-muted-foreground text-sm">Medical tracking isn&apos;t available for this application.</p>;
  }
  if (!canView || medical.detailsHidden) return <ReducedSummary medical={medical} />;
  return <MedicalDetailsView applicationId={applicationId} canManage={canManage} canViewScans={canViewScans} />;
};
