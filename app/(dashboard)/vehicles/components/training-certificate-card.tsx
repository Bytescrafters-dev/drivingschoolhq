"use client";

import { useState } from "react";
import { ChevronDownIcon, HistoryIcon, PencilLineIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Skeleton } from "@/components/ui/skeleton";
import { TRAINING_CERTIFICATE_PAGE_SIZE, useTrainingCertificates } from "@/hooks/vehicles/useVehicles";
import { formatCalendarDate, formatDateTime } from "@/lib/dates";
import { cn } from "@/lib/utils";
import type { TrainingCertificate, Vehicle } from "@/types/vehicle";
import { CorrectCertificateDialog, RecordCertificateDialog, VoidCertificateDialog } from "./training-certificate-dialogs";
import { CertificateBadge } from "./vehicle-badges";

const Field = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="grid gap-0.5">
    <dt className="text-muted-foreground text-xs">{label}</dt>
    <dd className="text-sm">{children}</dd>
  </div>
);

const HistoryRow = ({
  c,
  currentId,
  canCorrect,
  canVoid,
  onCorrect,
  onVoid,
}: {
  c: TrainingCertificate;
  currentId: string | null;
  canCorrect: boolean;
  canVoid: boolean;
  onCorrect: () => void;
  onVoid: () => void;
}) => {
  const voided = c.recordStatus === "VOIDED";
  return (
    <li className="grid gap-1.5 rounded-md border p-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className={cn("font-medium", voided && "text-muted-foreground line-through")}>
          {formatCalendarDate(c.issuedDate)} → {formatCalendarDate(c.expiryDate)}
        </span>
        {c.certificateNumber && <span className={cn("font-mono text-xs", voided && "line-through")}>{c.certificateNumber}</span>}
        {c.id === currentId && <Badge variant="outline">Current</Badge>}
        {voided && <Badge variant="secondary">Voided</Badge>}
        {!voided && (canCorrect || canVoid) && (
          <span className="ml-auto flex gap-1">
            {canCorrect && (
              <Button size="sm" variant="ghost" onClick={onCorrect}>
                <PencilLineIcon />
                Correct
              </Button>
            )}
            {canVoid && (
              <Button size="sm" variant="ghost" className="text-destructive" onClick={onVoid}>
                <Trash2Icon />
                Void
              </Button>
            )}
          </span>
        )}
      </div>
      <span className="text-muted-foreground text-xs">
        {c.inspectionDate ? `Inspected ${formatCalendarDate(c.inspectionDate)} · ` : ""}Recorded {formatDateTime(c.recordedAt)} by{" "}
        {c.recordedBy.fullName}
      </span>
      {c.notes && <span className="text-xs wrap-break-word">{c.notes}</span>}
      {voided && (
        <span className="text-xs text-red-700 dark:text-red-400">
          Voided{c.voidedAt ? ` ${formatDateTime(c.voidedAt)}` : ""}
          {c.voidedBy ? ` by ${c.voidedBy.fullName}` : ""}
          {c.voidReason ? `: ${c.voidReason}` : ""}
        </span>
      )}
    </li>
  );
};

/**
 * The DMT Training Vehicle Certificate of a school vehicle: records only (no warnings anywhere,
 * no copies). Hidden for outside vehicles. Actions follow the vehicle's certificate flags.
 */
export const TrainingCertificateCard = ({ vehicle }: { vehicle: Vehicle }) => {
  const summary = vehicle.trainingVehicleCertificate;
  const [page, setPage] = useState(1);
  const history = useTrainingCertificates(vehicle.id, page, summary !== null);
  const [recording, setRecording] = useState(false);
  const [correcting, setCorrecting] = useState<TrainingCertificate | null>(null);
  const [voiding, setVoiding] = useState<TrainingCertificate | null>(null);
  if (!summary) return null;

  const canRecord = vehicle.canRecordTrainingCertificate;
  const canVoid = vehicle.canVoidTrainingCertificate;
  const current = summary.currentCertificate;
  const hasHistory = summary.status !== "NOT_RECORDED" || (history.data?.total ?? 0) > 0;
  const pages = history.data ? Math.max(1, Math.ceil(history.data.total / TRAINING_CERTIFICATE_PAGE_SIZE)) : 1;

  return (
    <Card>
      <CardHeader>
        <CardTitle>DMT Training Vehicle Certificate</CardTitle>
        <CardDescription>Recorded from the paper certificate. For the school&apos;s records only.</CardDescription>
        {canRecord && (
          <CardAction>
            <Button variant="ghost" size="sm" onClick={() => setRecording(true)}>
              <PlusIcon />
              {hasHistory ? "Record renewal" : "Record certificate"}
            </Button>
          </CardAction>
        )}
      </CardHeader>
      <CardContent className="grid gap-4">
        <dl className="grid gap-4 sm:grid-cols-2">
          <Field label="Status">
            <CertificateBadge summary={summary} />
          </Field>
          {current ? (
            <>
              <Field label="Certificate number">{current.certificateNumber ?? "—"}</Field>
              <Field label="Issued">{formatCalendarDate(current.issuedDate)}</Field>
              <Field label="Expires (last valid day)">{formatCalendarDate(current.expiryDate)}</Field>
            </>
          ) : (
            summary.lastExpiredOn && <Field label="Last expired">{formatCalendarDate(summary.lastExpiredOn)}</Field>
          )}
        </dl>

        {history.isPending ? (
          <Skeleton className="h-10 w-full" />
        ) : history.isError ? (
          <div className="flex items-center gap-3 text-sm">
            Couldn&apos;t load the history.
            <Button size="sm" variant="outline" onClick={() => history.refetch()} disabled={history.isFetching}>
              Retry
            </Button>
          </div>
        ) : history.data.total === 0 ? (
          <p className="text-muted-foreground text-sm">No certificate recorded yet.</p>
        ) : (
          <Collapsible defaultOpen={history.data.total <= 3}>
            <CollapsibleTrigger className="text-muted-foreground hover:text-foreground group flex items-center gap-1 text-xs">
              <HistoryIcon className="size-3" aria-hidden />
              History ({history.data.total})
              <ChevronDownIcon className="size-3 transition-transform group-data-[state=open]:rotate-180" aria-hidden />
            </CollapsibleTrigger>
            <CollapsibleContent className="grid gap-2 pt-2">
              <ul className="grid gap-2">
                {history.data.items.map((c) => (
                  <HistoryRow
                    key={c.id}
                    c={c}
                    currentId={current?.id ?? null}
                    canCorrect={canRecord}
                    canVoid={canVoid}
                    onCorrect={() => setCorrecting(c)}
                    onVoid={() => setVoiding(c)}
                  />
                ))}
              </ul>
              {pages > 1 && (
                <div className="flex items-center gap-2 text-xs">
                  <Button size="sm" variant="outline" disabled={page <= 1 || history.isFetching} onClick={() => setPage((p) => p - 1)}>
                    Newer
                  </Button>
                  <span>
                    Page {page} of {pages}
                  </span>
                  <Button size="sm" variant="outline" disabled={page >= pages || history.isFetching} onClick={() => setPage((p) => p + 1)}>
                    Older
                  </Button>
                </div>
              )}
            </CollapsibleContent>
          </Collapsible>
        )}
      </CardContent>

      <RecordCertificateDialog vehicleId={vehicle.id} renewal={hasHistory} open={recording} onOpenChange={setRecording} />
      <CorrectCertificateDialog vehicleId={vehicle.id} certificate={correcting} onOpenChange={(o) => !o && setCorrecting(null)} />
      <VoidCertificateDialog vehicleId={vehicle.id} certificate={voiding} onOpenChange={(o) => !o && setVoiding(null)} />
    </Card>
  );
};
