"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCheckIcon, Loader2Icon } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { SignedPhotoAvatar } from "@/components/common/signed-photo-avatar";
import { ApplicationStatusBadge } from "@/components/licence-applications/application-badges";
import { AttemptActions } from "@/components/practical-tests/attempt-actions";
import { AttemptActionDialog, type AttemptAction } from "@/components/practical-tests/attempt-dialogs";
import { AttemptBadge, ClassSummaryBadge, RestrictionFlags, ReviewBadge } from "@/components/practical-tests/practical-test-badges";
import { RescheduleTestDialog } from "@/components/practical-tests/schedule-dialogs";
import { usePermissions } from "@/hooks/auth/usePermissions";
import { useCheckInPracticalTests } from "@/hooks/practical-tests/usePracticalTestMutations";
import { useTrialDay } from "@/hooks/practical-tests/usePracticalTests";
import { ApiError } from "@/lib/api/client";
import { getApiErrorMessage, isGloballyHandledError } from "@/lib/api/error-messages";
import { formatCalendarDate } from "@/lib/dates";
import { attemptWhen, vehicleLabel } from "@/lib/practical-tests";
import { applicationPracticalTests } from "@/shared/constants/pageUrls";
import { TenantPermission } from "@/shared/constants/permissions";
import { PRACTICAL_TEST_STATUS_LABELS, VEHICLE_SOURCE_LABELS } from "@/shared/constants/practical-tests";
import type { CandidateCard, PracticalTestAttempt } from "@/types/practical-test";

const CardBody = ({ card, onExpired }: { card: CandidateCard; onExpired: () => void }) => {
  const { hasPermission } = usePermissions();
  const app = card.application;
  const checkIn = useCheckInPracticalTests(app.id);
  const [action, setAction] = useState<AttemptAction | null>(null);
  const [rescheduling, setRescheduling] = useState<PracticalTestAttempt | null>(null);
  const toCheckIn = card.attempts.filter((a) => a.actions.canCheckIn).map((a) => a.id);
  const classOf = (id: string) => card.classes.find((c) => c.applicationVehicleClassId === id);
  const restrictionsOf = (a: PracticalTestAttempt | undefined) => (a ? classOf(a.applicationVehicleClassId)?.vehicleRestrictions : undefined);

  return (
    <div className="grid gap-4">
      <div className="flex items-start gap-4">
        <SignedPhotoAvatar
          url={card.photo?.url ?? null}
          hasPhoto={app.hasPhoto}
          loading={false}
          name={app.nameWithInitials}
          size="lg"
          onExpired={onExpired}
        />
        <div className="grid gap-1">
          <span className="text-lg font-semibold">{app.nameWithInitials}</span>
          <span className="text-muted-foreground text-sm">
            {app.applicationNumber} · {app.applicationType.name}
          </span>
          <span className="flex flex-wrap items-center gap-2">
            <ApplicationStatusBadge status={app.status} />
            {hasPermission(TenantPermission.APPLICATIONS_VIEW) && (
              <Link href={applicationPracticalTests(app.id)} className="text-sm underline-offset-4 hover:underline">
                Open application
              </Link>
            )}
          </span>
        </div>
      </div>

      {card.classes.some((c) => c.vehicleRestrictions.length > 0) && (
        <div className="grid gap-1.5 rounded-md border p-3">
          <span className="text-sm font-medium">Vehicle restrictions (the DMT examiner checks them)</span>
          {card.classes
            .filter((c) => c.vehicleRestrictions.length > 0)
            .map((c) => (
              <div key={c.applicationVehicleClassId} className="flex flex-wrap items-center gap-2 text-sm">
                <span className="w-16">Class {c.vehicleClassCode}</span>
                <RestrictionFlags restrictions={c.vehicleRestrictions} />
              </div>
            ))}
        </div>
      )}

      {!card.scheduledOnDate ? (
        <div className="grid gap-2 rounded-md border border-dashed p-4">
          <p className="font-medium">No practical test on {formatCalendarDate(card.date)}</p>
          {card.otherAppointments.length > 0 ? (
            <ul className="text-muted-foreground grid gap-0.5 text-sm">
              {card.otherAppointments.map((o) => (
                <li key={o.attemptId}>
                  Class {o.vehicleClassCode}: {formatCalendarDate(o.scheduledDate)} · {PRACTICAL_TEST_STATUS_LABELS[o.status]}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground text-sm">No other open appointments.</p>
          )}
        </div>
      ) : (
        <div className="grid gap-3">
          {toCheckIn.length > 1 && (
            <Button
              className="w-fit"
              variant="outline"
              disabled={checkIn.isPending}
              onClick={() =>
                checkIn.mutate(toCheckIn, {
                  onSuccess: () => toast.success(`${app.nameWithInitials}: checked in`),
                  onError: (e) => {
                    if (!isGloballyHandledError(e)) toast.error(getApiErrorMessage(e));
                  },
                })
              }
            >
              {checkIn.isPending ? <Loader2Icon className="animate-spin" /> : <CheckCheckIcon />}
              Check in all {toCheckIn.length} classes
            </Button>
          )}
          <ul className="grid gap-2">
            {card.attempts.map((a) => {
              const cls = classOf(a.applicationVehicleClassId);
              return (
                <li key={a.id} className="grid gap-2 rounded-md border p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">Class {a.vehicleClassCode}</span>
                    <AttemptBadge attempt={a} />
                    {a.status === "SCHEDULED" && a.attendance === "PRESENT" && <Badge variant="outline">Checked in</Badge>}
                    {a.review && <ReviewBadge reason={a.review.reason} />}
                    {cls && cls.summaryCode !== "SCHEDULED" && cls.summaryCode !== "OVERDUE" && <ClassSummaryBadge code={cls.summaryCode} />}
                  </div>
                  <span className="text-muted-foreground text-xs">
                    Appointment {a.appointmentNumber} · {attemptWhen(a)}
                    {a.examinerName ? ` · examiner ${a.examinerName}` : ""}
                    {a.vehicle ? ` · ${vehicleLabel(a.vehicle, VEHICLE_SOURCE_LABELS)}` : ""}
                  </span>
                  <AttemptActions
                    applicationId={app.id}
                    attempt={a}
                    onAction={setAction}
                    onReschedule={setRescheduling}
                    trialDay
                  />
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <AttemptActionDialog
        applicationId={app.id}
        action={action}
        restrictions={restrictionsOf(action?.attempt)}
        onClose={() => setAction(null)}
      />
      <RescheduleTestDialog applicationId={app.id} attempt={rescheduling} onOpenChange={(o) => !o && setRescheduling(null)} />
    </div>
  );
};

/**
 * The trial-day card for an application and date. Commands refresh it (it's
 * under the practical tests keys); the signed photo link is refetched when it
 * expires.
 */
export const TrialDayCard = ({ applicationId, date }: { applicationId: string; date: string }) => {
  const card = useTrialDay(applicationId, date);
  if (card.isPending) {
    return (
      <div className="grid gap-3" aria-busy="true">
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-24 w-full" />
        <span className="sr-only">Loading the applicant</span>
      </div>
    );
  }
  if (card.isError) {
    const notFound = card.error instanceof ApiError && card.error.status === 404;
    return (
      <div className="flex flex-col items-center gap-3 rounded-md border border-dashed p-6 text-center text-sm">
        {notFound ? "Not found in this branch." : "Couldn't load the applicant."}
        {!notFound && (
          <Button size="sm" variant="outline" onClick={() => card.refetch()}>
            Retry
          </Button>
        )}
      </div>
    );
  }
  return <CardBody card={card.data} onExpired={() => void card.refetch()} />;
};
