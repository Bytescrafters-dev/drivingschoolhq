"use client";

import { useState, type ReactNode } from "react";
import { ChevronDownIcon, FileTextIcon, HistoryIcon, MoreHorizontalIcon, PlusIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AttachCopyDialog,
  ContinuityDialog,
  PermitFeeDialog,
  ReconfirmDialog,
  type EntitlementTarget,
} from "@/components/learner-permits/entitlement-dialogs";
import { CorrectPermitSheet, StatusChangeDialog, VoidPermitDialog } from "@/components/learner-permits/manager-dialogs";
import { PermitCopyDialog } from "@/components/learner-permits/permit-copy-dialog";
import { RecordPermitSheet, type RecordTarget } from "@/components/learner-permits/record-permit-sheet";
import { useLearnerPermits } from "@/hooks/learner-permits/useLearnerPermits";
import { formatCalendarDate, formatDateTime, isValidCalendarDate, todayInColombo } from "@/lib/dates";
import { eventChanges } from "@/lib/history";
import { isOpenStatus } from "@/lib/licence-applications";
import {
  attentionChips,
  issuanceTypeFor,
  orderPermits,
  permitActions,
  permitNeedsAttention,
  permitSummaryText,
  recordableClasses,
} from "@/lib/learner-permits";
import { cn, formatLKR } from "@/lib/utils";
import {
  CONDITION_LABELS,
  CONTINUITY_LABELS,
  COVERAGE_LABELS,
  ISSUANCE_TYPE_LABELS,
  PERMIT_EVENT_LABELS,
  PERMIT_FIELD_LABELS,
  PERMIT_STATUS_LABELS,
  READINESS_STATUS_LABELS,
  VALIDITY_LABELS,
} from "@/shared/constants/learner-permits";
import type {
  CheckOutcome,
  ClassReadiness,
  LearnerPermit,
  PermitEvent,
  PermitOverview,
  PermitSummary,
  ReadinessVerdict,
} from "@/types/learner-permit";

export type PermitAccess = {
  applicationId: string;
  /** LEARNER_PERMIT_VIEW: the expanded details. */
  canView: boolean;
  /** canWrite(LEARNER_PERMIT_MANAGE). */
  canManage: boolean;
  /** canWrite(LEARNER_PERMIT_CORRECT). */
  canCorrect: boolean;
  /** canWrite(APPLICATION_PRICE_REVISE) and APPLICATION_FINANCE_VIEW. */
  canAddFee: boolean;
};

const AMBER = "border-transparent bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200";
const GREEN = "border-transparent bg-emerald-100 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-200";
const RED = "border-transparent bg-red-100 text-red-900 dark:bg-red-500/20 dark:text-red-200";

// ── Collapsed line ─────────────────────────────────────────────────────────

export const PermitHeaderLine = ({ summary }: { summary: PermitSummary }) => (
  <span className="flex flex-wrap items-center gap-2 text-xs font-normal">
    <span
      className={cn(
        summary.summaryCode === "NOT_REQUIRED"
          ? "text-muted-foreground"
          : permitNeedsAttention(summary)
            ? "text-amber-700 dark:text-amber-400"
            : "text-foreground",
      )}
    >
      {permitSummaryText(summary)}
    </span>
    {attentionChips(summary.attention).map((c) => (
      <Badge key={c.code} variant="outline" className={AMBER}>
        {c.label}
      </Badge>
    ))}
  </span>
);

// ── Per class ──────────────────────────────────────────────────────────────

const validityStyle = (v: ClassReadiness["permitValidity"]) =>
  v === "VALID" ? GREEN : v === "EXPIRED" || v === "INVALIDATED" ? RED : v === "MISSING" ? "" : AMBER;

const verdictStyle = (s: ReadinessVerdict["status"]) =>
  s === "NO_RECORDED_BLOCKERS" ? GREEN : s === "BLOCKED" ? RED : AMBER;

const CHECK_TEXT: Record<CheckOutcome, string> = {
  MET: "No recorded concern",
  NOT_MET: "Not met",
  UNKNOWN: "Not cleared yet",
  NOT_APPLICABLE: "Not applicable",
};

const waitingText = (t: ClassReadiness["timing"]) => {
  switch (t.waitingPeriod) {
    case "MET":
      return t.waitingPeriodEndsOn ? `Over (${formatCalendarDate(t.waitingPeriodEndsOn)})` : "Over";
    case "NOT_MET":
      return t.waitingPeriodEndsOn ? `Ends ${formatCalendarDate(t.waitingPeriodEndsOn)}` : "Not over";
    case "NOT_CONFIGURED":
      return "No guideline";
    default:
      return "Unknown";
  }
};

const ageText = (t: ClassReadiness["timing"]) => {
  switch (t.minimumAge) {
    case "MET":
      return t.minimumAgeReachedOn ? `Reached ${formatCalendarDate(t.minimumAgeReachedOn)}` : "Reached";
    case "NOT_MET":
      return t.minimumAgeReachedOn ? `Reached on ${formatCalendarDate(t.minimumAgeReachedOn)}` : "Not reached";
    case "NOT_CONFIGURED":
      return "No guideline";
    default:
      return "Unknown";
  }
};

const Verdict = ({ label, verdict }: { label: string; verdict: ReadinessVerdict }) => (
  <div className="grid gap-1">
    <span className="flex flex-wrap items-center gap-1.5 text-xs">
      <span className="text-muted-foreground">{label}</span>
      <Badge variant="outline" className={verdictStyle(verdict.status)}>
        {READINESS_STATUS_LABELS[verdict.status] ?? verdict.status}
      </Badge>
    </span>
    {verdict.conditions.length > 0 && (
      <ul className="flex flex-wrap gap-1">
        {verdict.conditions.map((c) => (
          <li key={c.code}>
            <Badge variant="outline" className={cn("font-normal", c.severity === "BLOCKER" ? RED : AMBER)}>
              {CONDITION_LABELS[c.code] ?? c.code}
            </Badge>
          </li>
        ))}
      </ul>
    )}
  </div>
);

const Detail = ({ term, children }: { term: string; children: ReactNode }) => (
  <div className="grid gap-0.5">
    <dt className="text-muted-foreground text-xs">{term}</dt>
    <dd className="text-sm">{children}</dd>
  </div>
);

const ClassCard = ({
  c,
  canAct,
  onConfirm,
  onReconfirm,
}: {
  c: ClassReadiness;
  canAct: boolean;
  onConfirm: (t: EntitlementTarget) => void;
  onReconfirm: (t: EntitlementTarget) => void;
}) => {
  const target = c.entitlementId
    ? { entitlementId: c.entitlementId, classCode: c.vehicleClassCode, issuedDate: c.entitlementIssuedDate }
    : null;
  const notRequired = c.permitRequirement === "NOT_REQUIRED" || c.permitRequirement === "NO_STAGE";
  return (
    <li className="grid gap-3 rounded-lg border p-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold">Class {c.vehicleClassCode}</span>
        {c.coverage && c.coverage !== "COVERED" && (
          <Badge variant="outline" className={c.coverage === "CLASS_COMPLETED" ? "" : AMBER}>
            {COVERAGE_LABELS[c.coverage]}
          </Badge>
        )}
        {!notRequired && (
          <Badge variant="outline" className={validityStyle(c.permitValidity)}>
            {VALIDITY_LABELS[c.permitValidity] ?? c.permitValidity}
          </Badge>
        )}
        {canAct && target && c.coverage === "REVIEW_REQUIRED" && (
          <Button size="sm" variant="outline" className="ml-auto" onClick={() => onReconfirm(target)}>
            Reconfirm
          </Button>
        )}
      </div>
      <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Detail term="Valid">
          {c.effectiveFrom || c.effectiveExpiryDate
            ? `${formatCalendarDate(c.effectiveFrom) || "?"} → ${formatCalendarDate(c.effectiveExpiryDate) || "?"}`
            : "—"}
        </Detail>
        <Detail term="Learner period">
          {c.continuity ? (
            <span className="flex flex-wrap items-center gap-2">
              {c.continuity === "UNCONFIRMED" ? (
                <Badge variant="outline" className={AMBER}>
                  Unconfirmed
                </Badge>
              ) : (
                <>
                  {CONTINUITY_LABELS[c.continuity]}
                  {c.recognisedLearnerSinceDate && ` since ${formatCalendarDate(c.recognisedLearnerSinceDate)}`}
                </>
              )}
              {canAct && target && c.continuity === "UNCONFIRMED" && (
                <Button size="sm" variant="link" className="h-auto p-0" onClick={() => onConfirm(target)}>
                  Confirm
                </Button>
              )}
            </span>
          ) : (
            "—"
          )}
        </Detail>
        <Detail term="Waiting period">{waitingText(c.timing)}</Detail>
        <Detail term="Minimum age">{ageText(c.timing)}</Detail>
        <Detail term="Earliest practical test*">
          {c.timing.earliestPracticalTestDate ? formatCalendarDate(c.timing.earliestPracticalTestDate) : "Unknown"}
        </Detail>
        <Detail term="Medical">{CHECK_TEXT[c.checks.medical] ?? c.checks.medical}</Detail>
        {c.officialRestrictions && <Detail term="Permit restrictions">{c.officialRestrictions}</Detail>}
      </dl>
      <div className="grid gap-2 sm:grid-cols-2">
        <Verdict label="Practical training" verdict={c.practicalTraining} />
        <Verdict label="Practical test" verdict={c.practicalTest} />
      </div>
    </li>
  );
};

// ── Permits ────────────────────────────────────────────────────────────────

const statusStyle = (p: LearnerPermit) =>
  p.status === "RECORDED" ? GREEN : p.status === "CANCELLED" || p.status === "REVOKED" ? RED : "text-muted-foreground";

const fieldValue = (field: string, value: unknown): string => {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  const s = String(value);
  if (/Date$/.test(field) && isValidCalendarDate(s.slice(0, 10))) return formatCalendarDate(s.slice(0, 10));
  if (field === "continuity") return CONTINUITY_LABELS[s as keyof typeof CONTINUITY_LABELS] ?? s;
  if (field === "status") return PERMIT_STATUS_LABELS[s as keyof typeof PERMIT_STATUS_LABELS] ?? s;
  if (field === "scope") return s === "SELECTED_CLASSES" ? "Selected classes" : "Whole permit";
  return s;
};

/** Kinds whose before/after are worth listing (recording events list every field). */
const SHOW_CHANGES = new Set(["CORRECTED", "STATUS_RECORDED", "CONTINUITY_CONFIRMED"]);

const eventLabel = (e: PermitEvent) =>
  e.kind === "SUPERSEDED" && e.next?.scope === "SELECTED_CLASSES"
    ? "Classes moved to a later permit"
    : (PERMIT_EVENT_LABELS[e.kind] ?? e.kind);

const History = ({ permit }: { permit: LearnerPermit }) => {
  if (permit.history.length === 0) return null;
  const classOf = (id: string | null) => permit.entitlements.find((x) => x.id === id)?.vehicleClassCode;
  return (
    <Collapsible>
      <CollapsibleTrigger className="text-muted-foreground hover:text-foreground group flex items-center gap-1 text-xs">
        <HistoryIcon className="size-3" aria-hidden />
        History ({permit.history.length})
        <ChevronDownIcon className="size-3 transition-transform group-data-[state=open]:rotate-180" aria-hidden />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <ul className="mt-2 grid gap-2 border-l pl-3">
          {permit.history.map((e) => {
            const changes = SHOW_CHANGES.has(e.kind) ? eventChanges(e.previous, e.next) : [];
            const code = classOf(e.entitlementId);
            return (
              <li key={e.id} className="text-xs">
                <span className="font-medium">
                  {code && `Class ${code}: `}
                  {eventLabel(e)}
                </span>
                <span className="text-muted-foreground">
                  {" "}
                  · {formatDateTime(e.createdAt)} · {e.actor.fullName}
                  {e.withCopy && " · with copy"}
                </span>
                {changes.length > 0 && (
                  <ul className="mt-0.5 grid gap-0.5">
                    {changes.map((c) => (
                      <li key={c.field}>
                        {PERMIT_FIELD_LABELS[c.field] ?? c.field}: {fieldValue(c.field, c.before)} →{" "}
                        {fieldValue(c.field, c.after)}
                      </li>
                    ))}
                  </ul>
                )}
                {e.notes && <div className="text-muted-foreground whitespace-pre-line">{e.notes}</div>}
              </li>
            );
          })}
        </ul>
      </CollapsibleContent>
    </Collapsible>
  );
};

type PermitDialog =
  | { kind: "addClass" | "subsequent" | "attach" | "fee" | "correct" | "status" | "void" | "copy"; permit: LearnerPermit }
  | { kind: "continuity" | "reconfirm"; target: EntitlementTarget };

const PermitCard = ({
  permit: p,
  permits,
  actions,
  onAction,
}: {
  permit: LearnerPermit;
  permits: LearnerPermit[];
  actions: ReturnType<typeof permitActions>;
  onAction: (d: PermitDialog) => void;
}) => {
  const previous = p.previousPermitId ? permits.find((x) => x.id === p.previousPermitId) : undefined;
  const official = p.status === "CANCELLED" || p.status === "REVOKED";
  const manage = actions.addClass || actions.subsequent || actions.attachCopy || actions.addFee;
  const correct = actions.correct || actions.statusChange || actions.void;
  return (
    <li className={cn("grid gap-2 rounded-lg border p-3", p.status === "VOIDED" && "text-muted-foreground border-dashed")}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium">{ISSUANCE_TYPE_LABELS[p.issuanceType]}</span>
        <Badge variant="outline" className={statusStyle(p)}>
          {PERMIT_STATUS_LABELS[p.status]}
        </Badge>
        {p.permitNumber && <span className="font-mono text-sm">{p.permitNumber}</span>}
        <span className="ml-auto flex items-center gap-1">
          {actions.viewCopy && (
            <Button size="sm" variant="outline" onClick={() => onAction({ kind: "copy", permit: p })}>
              <FileTextIcon />
              View copy
            </Button>
          )}
          {!actions.viewCopy && p.hasCopy && <span className="text-muted-foreground text-xs">Copy on file</span>}
          {(manage || correct) && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="icon" variant="ghost" className="size-8" aria-label="More for this permit">
                  <MoreHorizontalIcon />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {actions.addClass && (
                  <DropdownMenuItem onSelect={() => onAction({ kind: "addClass", permit: p })}>
                    Add class to this permit
                  </DropdownMenuItem>
                )}
                {actions.subsequent && (
                  <DropdownMenuItem onSelect={() => onAction({ kind: "subsequent", permit: p })}>
                    Replace / extend / reissue
                  </DropdownMenuItem>
                )}
                {actions.attachCopy && (
                  <DropdownMenuItem onSelect={() => onAction({ kind: "attach", permit: p })}>Attach copy</DropdownMenuItem>
                )}
                {actions.addFee && (
                  <DropdownMenuItem onSelect={() => onAction({ kind: "fee", permit: p })}>Add permit fee</DropdownMenuItem>
                )}
                {manage && correct && <DropdownMenuSeparator />}
                {actions.correct && (
                  <DropdownMenuItem onSelect={() => onAction({ kind: "correct", permit: p })}>Correct</DropdownMenuItem>
                )}
                {actions.statusChange && (
                  <DropdownMenuItem onSelect={() => onAction({ kind: "status", permit: p })}>
                    Record official cancellation
                  </DropdownMenuItem>
                )}
                {actions.void && (
                  <DropdownMenuItem className="text-destructive" onSelect={() => onAction({ kind: "void", permit: p })}>
                    Void (entered in error)
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </span>
      </div>
      <p className="text-sm">
        Issued {formatCalendarDate(p.issuedDate)} · valid through {formatCalendarDate(p.expiryDate)}
        {p.issuingOffice && ` · ${p.issuingOffice}`}
      </p>
      {previous && (
        <p className="text-muted-foreground text-xs">
          Follows the {ISSUANCE_TYPE_LABELS[previous.issuanceType].toLowerCase()} issued{" "}
          {formatCalendarDate(previous.issuedDate)}
        </p>
      )}
      {(official || p.status === "VOIDED") && (
        <p className="text-xs">
          {PERMIT_STATUS_LABELS[p.status]}
          {official && ` · effective ${p.statusEffectiveDate ? formatCalendarDate(p.statusEffectiveDate) : "date unknown"}`}
          {p.statusReference && ` · ref ${p.statusReference}`}
          {p.statusReason && `: ${p.statusReason}`}
          {p.statusRecordedBy && ` (recorded by ${p.statusRecordedBy.fullName})`}
        </p>
      )}
      {p.prerequisiteReconciliationReason && (
        <p className="text-xs">
          <span className="text-muted-foreground">Recorded without a prior written test pass: </span>
          {p.prerequisiteReconciliationReason}
        </p>
      )}
      {p.notes && <p className="text-muted-foreground text-xs whitespace-pre-line">{p.notes}</p>}
      <ul className="grid gap-1 text-sm">
        {p.entitlements.map((e) => (
          <li key={e.id} className={cn("flex flex-wrap gap-x-2", !e.isCurrent && "text-muted-foreground")}>
            <span className="font-medium">{e.vehicleClassCode}</span>
            <span>
              issued {formatCalendarDate(e.entitlementIssuedDate)}
              {e.entitlementExpiryDate && `, expires ${formatCalendarDate(e.entitlementExpiryDate)}`}
            </span>
            <span className="text-muted-foreground">
              · {CONTINUITY_LABELS[e.continuity]}
              {e.continuity === "CONTINUED" && e.recognisedLearnerSinceDate && ` since ${formatCalendarDate(e.recognisedLearnerSinceDate)}`}
            </span>
            {e.status !== "RECORDED" && <span>· {PERMIT_STATUS_LABELS[e.status]}</span>}
            {e.status === "RECORDED" && !e.isCurrent && <span>· replaced</span>}
            {e.officialRestrictions && <span className="text-muted-foreground">· {e.officialRestrictions}</span>}
          </li>
        ))}
      </ul>
      {p.fee && (
        <p className="text-xs">
          Permit fee: price {p.fee.previousAmount ? formatLKR(p.fee.previousAmount) : "—"} → {formatLKR(p.fee.agreedAmount)} ·{" "}
          {formatDateTime(p.fee.agreedAt)} · {p.fee.agreedBy.fullName}
        </p>
      )}
      <p className="text-muted-foreground text-xs">
        Recorded {formatDateTime(p.recordedAt)} by {p.recordedBy.fullName}
      </p>
      <History permit={p} />
    </li>
  );
};

// ── Expanded ───────────────────────────────────────────────────────────────

const Details = ({ access }: { access: PermitAccess }) => {
  const today = todayInColombo();
  const [date, setDate] = useState(today);
  const query = useLearnerPermits(access.applicationId, date, true);
  const [record, setRecord] = useState<RecordTarget | null>(null);
  const [dialog, setDialog] = useState<PermitDialog | null>(null);

  if (query.isPending) {
    return (
      <div className="grid gap-2" aria-busy="true">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-32 w-full" />
        <span className="sr-only">Loading learner permits</span>
      </div>
    );
  }
  if (query.isError) {
    return (
      <div className="flex items-center gap-3 rounded-md border border-dashed p-4 text-sm">
        Couldn&apos;t load the learner permits.
        <Button variant="outline" size="sm" onClick={() => query.refetch()} disabled={query.isFetching}>
          Retry
        </Button>
      </div>
    );
  }

  const o: PermitOverview = query.data;
  const caps = o.capabilities;
  const canRecord = access.canManage && caps.canRecord && recordableClasses(o.classes).length > 0;
  const canAct = access.canManage && caps.canRecord;
  const permits = orderPermits(o.permits);
  const close = (open: boolean) => !open && setDialog(null);
  const permitOf = (kind: PermitDialog["kind"]) => (dialog && dialog.kind === kind && "permit" in dialog ? dialog.permit : null);
  const targetOf = (kind: PermitDialog["kind"]) => (dialog && dialog.kind === kind && "target" in dialog ? dialog.target : null);
  const onAction = (d: PermitDialog) =>
    d.kind === "addClass" || d.kind === "subsequent" ? setRecord({ mode: d.kind, permit: d.permit }) : setDialog(d);
  const copyPermit = permitOf("copy");

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="grid gap-1.5">
          <Label htmlFor="lp-date" className="text-xs">
            Check for date
          </Label>
          <div className="flex items-center gap-2">
            <Input
              id="lp-date"
              type="date"
              className="w-auto"
              value={date}
              onChange={(e) => e.target.value && setDate(e.target.value)}
              aria-busy={query.isFetching}
            />
            {date !== today && (
              <Button size="sm" variant="link" className="px-0" onClick={() => setDate(today)}>
                Back to today
              </Button>
            )}
          </div>
        </div>
        {canRecord && (
          <Button size="sm" onClick={() => setRecord({ mode: "record" })}>
            <PlusIcon />
            {issuanceTypeFor(o.permits) === "INITIAL" ? "Record permit" : "Record another permit document"}
          </Button>
        )}
      </div>
      {date !== today && (
        <p className="text-sm text-amber-700 dark:text-amber-400">Showing validity and timing for {formatCalendarDate(date)}.</p>
      )}

      {o.classes.length > 0 && (
        <section className="grid gap-2" aria-label="Classes">
          <ul className={cn("grid gap-2", query.isFetching && "opacity-70")}>
            {o.classes.map((c) => (
              <ClassCard
                key={c.applicationVehicleClassId}
                c={c}
                canAct={canAct}
                onConfirm={(target) => setDialog({ kind: "continuity", target })}
                onReconfirm={(target) => setDialog({ kind: "reconfirm", target })}
              />
            ))}
          </ul>
          <p className="text-muted-foreground text-xs">
            *Earliest by age and waiting period only; not a booking and not a guarantee. The DMT decides.
          </p>
        </section>
      )}

      {o.guidelines.length > 0 && (
        <section className="grid gap-1" aria-label="Guidelines">
          <h4 className="text-sm font-medium">Guidelines applied</h4>
          <ul className="text-muted-foreground grid gap-0.5 text-xs">
            {o.guidelines.map((g) => (
              <li key={`${g.ruleId}-${g.scopeKey ?? ""}`}>
                {g.title} · {g.outcome.toLowerCase().replaceAll("_", " ")}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="grid gap-2" aria-label="Permits">
        <h4 className="text-sm font-medium">Permits ({permits.length})</h4>
        {permits.length === 0 ? (
          <p className="text-muted-foreground text-sm">No permit recorded yet.</p>
        ) : (
          <ul className="grid gap-2">
            {permits.map((p) => (
              <PermitCard
                key={p.id}
                permit={p}
                permits={o.permits}
                actions={permitActions(p, caps, access)}
                onAction={onAction}
              />
            ))}
          </ul>
        )}
      </section>

      <RecordPermitSheet
        applicationId={access.applicationId}
        overview={o}
        target={record}
        canAddFee={access.canAddFee && caps.canAddFee}
        onOpenChange={(open) => !open && setRecord(null)}
      />
      <ContinuityDialog applicationId={access.applicationId} target={targetOf("continuity")} onOpenChange={close} />
      <ReconfirmDialog applicationId={access.applicationId} target={targetOf("reconfirm")} onOpenChange={close} />
      <AttachCopyDialog applicationId={access.applicationId} permit={permitOf("attach")} onOpenChange={close} />
      <PermitFeeDialog applicationId={access.applicationId} permit={permitOf("fee")} onOpenChange={close} />
      <CorrectPermitSheet
        applicationId={access.applicationId}
        permit={permitOf("correct")}
        applicationClosed={!isOpenStatus(o.applicationStatus)}
        onOpenChange={close}
      />
      <StatusChangeDialog applicationId={access.applicationId} permit={permitOf("status")} onOpenChange={close} />
      <VoidPermitDialog applicationId={access.applicationId} permit={permitOf("void")} onOpenChange={close} />
      <PermitCopyDialog
        permitId={copyPermit?.id ?? null}
        title={
          copyPermit
            ? `${ISSUANCE_TYPE_LABELS[copyPermit.issuanceType]} · issued ${formatCalendarDate(copyPermit.issuedDate)}`
            : ""
        }
        open={Boolean(copyPermit)}
        onOpenChange={close}
      />
    </div>
  );
};

/** The LEARNER_PERMIT stage body. */
export const LearnerPermitStage = ({
  summary,
  access,
}: {
  summary: PermitSummary | null | undefined;
  access: PermitAccess;
}) => {
  if (!summary) {
    return <p className="text-muted-foreground text-sm">Learner permit tracking isn&apos;t available for this application.</p>;
  }
  const note =
    summary.summaryCode === "NOT_REQUIRED" ? (
      <p className="text-muted-foreground text-sm">Not needed for this application.</p>
    ) : summary.summaryCode === "PENDING_CONFIRMATION" ? (
      <p className="text-muted-foreground text-sm">
        Confirm with the DMT whether a permit is needed (below) before recording one.
      </p>
    ) : null;
  if (!access.canView) {
    return (
      <div className="grid gap-2 text-sm">
        {note}
        <PermitHeaderLine summary={summary} />
      </div>
    );
  }
  return (
    <div className="grid gap-3">
      {note}
      {summary.missingClassCodes.length > 0 && summary.summaryCode === "PARTIALLY_COVERED" && (
        <p className="text-sm text-amber-700 dark:text-amber-400">Not covered yet: {summary.missingClassCodes.join(", ")}</p>
      )}
      <Details access={access} />
    </div>
  );
};
