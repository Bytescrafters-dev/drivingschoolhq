"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import {
  AwardIcon,
  BadgeCheckIcon,
  ChevronDownIcon,
  CircleCheckIcon,
  CircleDashedIcon,
  EyeIcon,
  HistoryIcon,
  PaperclipIcon,
  PencilLineIcon,
  Trash2Icon,
  WalletIcon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Skeleton } from "@/components/ui/skeleton";
import { CompleteApplicationDialog, type CompleteMode } from "@/components/licence-issuance/complete-dialog";
import { IssuanceCopyDialog } from "@/components/licence-issuance/issuance-copy-dialog";
import { CorrectIssuanceDialog, VoidIssuanceDialog } from "@/components/licence-issuance/manager-dialogs";
import { AttachIssuanceCopyDialog, RecordIssuanceDialog } from "@/components/licence-issuance/record-issuance-dialog";
import { useFinalizationReadiness, useLicenceIssuance } from "@/hooks/licence-issuance/useLicenceIssuance";
import { formatCalendarDate, formatDateTime } from "@/lib/dates";
import { issuanceEventChanges, issuanceHeaderText } from "@/lib/licence-issuance";
import { cn, formatLKR } from "@/lib/utils";
import {
  FINALIZATION_BLOCKER_TEXT,
  FINALIZATION_LABELS,
  ISSUANCE_EVENT_LABELS,
  ISSUANCE_FIELD_LABELS,
  OPEN_APPOINTMENT_LABELS,
} from "@/shared/constants/licence-issuance";
import { applicationPayments, applicationStage } from "@/shared/constants/pageUrls";
import type {
  FinalizationBlockerCode,
  FinalizationReadiness,
  IssuanceStageSummary,
  LicenceIssuance,
} from "@/types/licence-issuance";

export type IssuanceAccess = {
  applicationId: string;
  /** LICENCE_ISSUANCE_RECORD: open the copy (the link needs it, open or closed). */
  canViewCopy: boolean;
};

/** The collapsed line of the Licence issuance item. */
export const IssuanceHeaderLine = ({ summary }: { summary: IssuanceStageSummary }) => (
  <span className={cn("text-xs font-normal", summary.endorsementConfirmed ? "text-foreground" : "text-muted-foreground")}>
    {issuanceHeaderText(summary)}
    {summary.endorsementConfirmed && ` · issued ${formatCalendarDate(summary.issuedDate)}`}
  </span>
);

const Fact = ({ done, label }: { done: boolean; label: string }) => (
  <li className={cn("flex items-center gap-1.5 text-sm", done ? "text-emerald-700 dark:text-emerald-400" : "text-muted-foreground")}>
    {done ? <CircleCheckIcon className="size-4" aria-hidden /> : <CircleDashedIcon className="size-4" aria-hidden />}
    <span>
      {label}
      <span className="sr-only">{done ? ": yes" : ": not yet"}</span>
    </span>
  </li>
);

/** A blocker's text, with the amount and classes when known. */
const blockerText = (code: FinalizationBlockerCode, r: FinalizationReadiness) => {
  const money = r.financialSettlement;
  if (code === "APPLICATION_OUTSTANDING_BALANCE" && money.outstanding) {
    return `${formatLKR(money.outstanding)} still owed: collect it or waive it.`;
  }
  if (code === "APPLICATION_REFUNDABLE_CREDIT_UNRESOLVED" && money.credit) {
    return `${formatLKR(money.credit)} to refund to the customer first.`;
  }
  const classes = r.practicalTests.blockers.filter((b) => b.code === code && b.vehicleClassCode).map((b) => b.vehicleClassCode);
  return classes.length ? `${FINALIZATION_BLOCKER_TEXT[code]} (Class ${classes.join(", ")})` : FINALIZATION_BLOCKER_TEXT[code];
};

/** Where the final step stands: the three facts, what blocks, and the next action. */
const FinalStepPanel = ({
  applicationId,
  readiness: r,
  onRecord,
  onComplete,
}: {
  applicationId: string;
  readiness: FinalizationReadiness;
  onRecord: () => void;
  onComplete: (mode: CompleteMode) => void;
}) => {
  const label = FINALIZATION_LABELS[r.label];
  const caps = r.capabilities;
  const closed = ["COMPLETED", "ABANDONED", "CANCELLED", "REJECTED"].includes(r.label);
  const testsDone = r.practicalTests.prerequisiteMet;
  return (
    <section aria-labelledby="final-step-title" className="bg-muted/40 grid gap-3 rounded-lg border p-4">
      <div className="grid gap-1">
        <h4 id="final-step-title" className="flex items-center gap-2 text-sm font-semibold">
          <AwardIcon className="size-4" aria-hidden />
          {label.title}
        </h4>
        <p className="text-muted-foreground text-xs">{label.hint}</p>
      </div>
      <ul className="flex flex-wrap gap-x-5 gap-y-1">
        <Fact done={testsDone} label="Practical tests done" />
        <Fact done={r.issuance.endorsementConfirmed} label="Endorsement recorded" />
        <Fact done={r.applicationStatus === "COMPLETED"} label="Application completed" />
      </ul>
      {!closed && r.blockers.length > 0 && (
        <ul className="grid gap-1 text-sm">
          {r.blockers.map((code) => (
            <li key={code} className="flex gap-2">
              <span aria-hidden className="text-amber-600">•</span>
              <span>{blockerText(code, r)}</span>
            </li>
          ))}
        </ul>
      )}
      {!closed && r.openAppointments.length > 0 && (
        <ul className="grid gap-1 text-xs">
          {r.openAppointments.map((a) => (
            <li key={a.attemptId}>
              <Link
                href={applicationStage(applicationId, a.kind)}
                className="underline-offset-4 hover:underline"
              >
                {OPEN_APPOINTMENT_LABELS[a.kind]}
                {a.vehicleClassCode ? ` · Class ${a.vehicleClassCode}` : ""} · {formatCalendarDate(a.scheduledDate)} ·{" "}
                {a.status === "SCHEDULED" ? "scheduled" : "awaiting result"}
              </Link>
            </li>
          ))}
        </ul>
      )}
      {!closed && (
        <div className="flex flex-wrap gap-2">
          {caps.canRecordAndComplete && (
            <Button size="sm" onClick={() => onComplete("record")}>
              <BadgeCheckIcon />
              Mark licence issued &amp; complete
            </Button>
          )}
          {caps.canRecordIssuance && (
            <Button size="sm" variant={caps.canRecordAndComplete ? "outline" : "default"} onClick={onRecord}>
              <AwardIcon />
              Record DMT endorsement
            </Button>
          )}
          {caps.canComplete && (
            <Button size="sm" onClick={() => onComplete("confirm")}>
              <BadgeCheckIcon />
              Mark licence issued &amp; complete
            </Button>
          )}
          {caps.canCompleteWithWaiver && (
            <Button size="sm" variant="outline" onClick={() => onComplete("waive")}>
              Waive{r.financialSettlement.outstanding ? ` ${formatLKR(r.financialSettlement.outstanding)}` : ""} and complete
            </Button>
          )}
          {(caps.canRecordPayment || caps.canResolveCredit) && (
            <Button size="sm" variant="outline" asChild>
              <Link href={applicationPayments(applicationId)}>
                <WalletIcon />
                {caps.canResolveCredit ? "Refund in Payments" : "Record payment"}
              </Link>
            </Button>
          )}
        </div>
      )}
    </section>
  );
};

const Row = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="grid gap-0.5">
    <dt className="text-muted-foreground text-xs">{label}</dt>
    <dd className="text-sm">{children}</dd>
  </div>
);

const Events = ({ issuance }: { issuance: LicenceIssuance }) =>
  issuance.history.length === 0 ? null : (
    <Collapsible>
      <CollapsibleTrigger className="text-muted-foreground hover:text-foreground group flex items-center gap-1 text-xs">
        <HistoryIcon className="size-3" aria-hidden />
        History ({issuance.history.length})
        <ChevronDownIcon className="size-3 transition-transform group-data-[state=open]:rotate-180" aria-hidden />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <ul className="mt-2 grid gap-1.5 border-l pl-3">
          {issuance.history.map((e) => (
            <li key={e.id} className="text-xs">
              <span className="font-medium">{ISSUANCE_EVENT_LABELS[e.kind] ?? e.kind}</span>
              <span className="text-muted-foreground">
                {" "}
                · {formatDateTime(e.createdAt)} · {e.actor.fullName}
              </span>
              {issuanceEventChanges(e.previous, e.next, ISSUANCE_FIELD_LABELS).map((line) => (
                <div key={line} className="text-muted-foreground">
                  {line}
                </div>
              ))}
              {e.notes && <div className="text-muted-foreground wrap-break-word">{e.notes}</div>}
            </li>
          ))}
        </ul>
      </CollapsibleContent>
    </Collapsible>
  );

/** One endorsement record: official facts apart from who recorded it and when. */
const IssuanceCard = ({ issuance: i, actions }: { issuance: LicenceIssuance; actions?: ReactNode }) => (
  <div className={cn("grid gap-3 rounded-md border p-3", i.status === "VOIDED" && "opacity-80")}>
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-sm font-medium">Endorsed learner permit (temporary licence)</span>
      {i.status === "VOIDED" ? (
        <Badge variant="secondary">Voided</Badge>
      ) : (
        <Badge className="border-transparent bg-emerald-100 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-200">
          Recorded
        </Badge>
      )}
      {i.hasCopy && <Badge variant="outline">Copy on file</Badge>}
    </div>
    <dl className="grid gap-3 sm:grid-cols-2">
      <Row label="Issue date (official)">{formatCalendarDate(i.issuedDate)}</Row>
      <Row label="Expiry">{i.expiryDate ? formatCalendarDate(i.expiryDate) : "Not stated"}</Row>
      {i.officialReference && <Row label="DMT reference">{i.officialReference}</Row>}
      <Row label="Recorded">
        {formatDateTime(i.confirmed.at)} by {i.confirmed.by.fullName}
      </Row>
      {i.lastCorrected && (
        <Row label="Last corrected">
          {formatDateTime(i.lastCorrected.at)}
          {i.lastCorrected.by ? ` by ${i.lastCorrected.by.fullName}` : ""}
        </Row>
      )}
      {i.voided && (
        <Row label="Voided">
          {formatDateTime(i.voided.at)}
          {i.voided.by ? ` by ${i.voided.by.fullName}` : ""}
          {i.voided.reason ? `: ${i.voided.reason}` : ""}
        </Row>
      )}
    </dl>
    {i.notes && <p className="text-sm wrap-break-word">{i.notes}</p>}
    <ul className="grid gap-1.5">
      {i.classes.map((c) => (
        <li key={c.applicationVehicleClassId} className="rounded-md border px-3 py-2 text-xs">
          <span className="text-sm font-medium">Class {c.vehicleClassCode}</span>
          <span className="text-muted-foreground">
            {" "}
            · practical test passed {c.practicalTestPassDate ? formatCalendarDate(c.practicalTestPassDate) : "—"}
            {c.learnerPermit?.permitIssuedDate && ` · learner permit issued ${formatCalendarDate(c.learnerPermit.permitIssuedDate)}`}
            {c.endorsedDate && ` · endorsed ${formatCalendarDate(c.endorsedDate)}`}
          </span>
        </li>
      ))}
    </ul>
    {actions}
    <Events issuance={i} />
  </div>
);

/**
 * The Licence issuance item: the final-step panel (readiness), the recorded DMT endorsement
 * and its actions, and earlier voided records. Visible to everyone who sees the application.
 */
export const LicenceIssuanceStage = ({ access }: { access: IssuanceAccess }) => {
  const { applicationId, canViewCopy } = access;
  const overview = useLicenceIssuance(applicationId, true);
  const readiness = useFinalizationReadiness(applicationId, true);
  const [recording, setRecording] = useState(false);
  const [completeMode, setCompleteMode] = useState<CompleteMode | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);
  const [attaching, setAttaching] = useState(false);
  const [correcting, setCorrecting] = useState(false);
  const [voiding, setVoiding] = useState(false);

  if (overview.isPending || readiness.isPending) return <Skeleton className="h-40 w-full" />;
  if (overview.isError || readiness.isError) {
    return (
      <div className="flex items-center gap-3 text-sm">
        Couldn&apos;t load licence issuance.
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            void overview.refetch();
            void readiness.refetch();
          }}
          disabled={overview.isFetching || readiness.isFetching}
        >
          Retry
        </Button>
      </div>
    );
  }

  const { current, history, classes, capabilities: caps } = overview.data;
  const voided = history.filter((h) => h.status === "VOIDED");
  return (
    <div className="grid gap-4">
      <FinalStepPanel
        applicationId={applicationId}
        readiness={readiness.data}
        onRecord={() => setRecording(true)}
        onComplete={setCompleteMode}
      />

      {current ? (
        <IssuanceCard
          issuance={current}
          actions={
            ((current.hasCopy && canViewCopy) || caps.canAttachDocument || caps.canCorrect || caps.canVoid) && (
              <div className="flex flex-wrap gap-2">
                {current.hasCopy && canViewCopy && (
                  <Button size="sm" variant="outline" onClick={() => setViewing(current.id)}>
                    <EyeIcon />
                    View copy
                  </Button>
                )}
                {caps.canAttachDocument && (
                  <Button size="sm" variant="outline" onClick={() => setAttaching(true)}>
                    <PaperclipIcon />
                    {current.hasCopy ? "Replace copy" : "Attach copy"}
                  </Button>
                )}
                {caps.canCorrect && (
                  <Button size="sm" variant="outline" onClick={() => setCorrecting(true)}>
                    <PencilLineIcon />
                    Correct
                  </Button>
                )}
                {caps.canVoid && (
                  <Button size="sm" variant="ghost" className="text-destructive" onClick={() => setVoiding(true)}>
                    <Trash2Icon />
                    Void
                  </Button>
                )}
              </div>
            )
          }
        />
      ) : (
        <p className="text-muted-foreground text-sm">No DMT endorsement recorded yet.</p>
      )}

      {voided.length > 0 && (
        <Collapsible>
          <CollapsibleTrigger className="text-muted-foreground hover:text-foreground group flex items-center gap-1 text-xs">
            <HistoryIcon className="size-3" aria-hidden />
            Voided records ({voided.length})
            <ChevronDownIcon className="size-3 transition-transform group-data-[state=open]:rotate-180" aria-hidden />
          </CollapsibleTrigger>
          <CollapsibleContent className="grid gap-2 pt-2">
            {voided.map((v) => (
              <IssuanceCard key={v.id} issuance={v} />
            ))}
          </CollapsibleContent>
        </Collapsible>
      )}

      <RecordIssuanceDialog applicationId={applicationId} classes={classes} open={recording} onOpenChange={setRecording} />
      <CompleteApplicationDialog
        applicationId={applicationId}
        mode={completeMode}
        readiness={readiness.data}
        classes={classes}
        onOpenChange={(o) => !o && setCompleteMode(null)}
      />
      <IssuanceCopyDialog
        issuanceId={viewing}
        description={current ? `Endorsed ${formatCalendarDate(current.issuedDate)}` : ""}
        onOpenChange={(o) => !o && setViewing(null)}
      />
      {current && (
        <>
          <AttachIssuanceCopyDialog
            applicationId={applicationId}
            issuanceId={attaching ? current.id : null}
            replacing={current.hasCopy}
            onOpenChange={setAttaching}
          />
          <CorrectIssuanceDialog applicationId={applicationId} issuance={correcting ? current : null} onOpenChange={setCorrecting} />
          <VoidIssuanceDialog applicationId={applicationId} issuance={voiding ? current : null} onOpenChange={setVoiding} />
        </>
      )}
    </div>
  );
};
