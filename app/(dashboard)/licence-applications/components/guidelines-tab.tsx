"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCheckIcon, HistoryIcon, InfoIcon } from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { FormErrorAlert } from "@/components/common/form-feedback";
import { useAcknowledgeGuidelines } from "@/hooks/licence-applications/useApplicationMutations";
import {
  useAcknowledgementHistory,
  useEligibility,
} from "@/hooks/licence-applications/useLicenceApplications";
import { ApiError } from "@/lib/api/client";
import { getApiErrorCode, isGloballyHandledError } from "@/lib/api/error-messages";
import { formatCalendarDate, formatDateTime } from "@/lib/dates";
import {
  acknowledgementItems,
  describeObserved,
  describeRule,
  guidelineKey,
  missingInformation,
  needsReview,
  staleKeys,
} from "@/lib/licence-applications";
import { cn } from "@/lib/utils";
import { GUIDELINE_OUTCOME_LABELS } from "@/shared/constants/licence-applications";
import { customerDetail } from "@/shared/constants/pageUrls";
import type { Guideline, GuidelineOutcome } from "@/types/licence-application";

export const OutcomeBadge = ({ outcome }: { outcome: GuidelineOutcome }) => {
  const label = GUIDELINE_OUTCOME_LABELS[outcome] ?? outcome;
  if (outcome === "MET") {
    return (
      <Badge className="border-transparent bg-emerald-100 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-200">
        {label}
      </Badge>
    );
  }
  if (outcome === "NOT_MET") {
    return (
      <Badge className="border-transparent bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200">
        {label}
      </Badge>
    );
  }
  return <Badge variant="secondary">{label}</Badge>;
};

const AckState = ({ g }: { g: Guideline }) => {
  const latest = g.acknowledgement.latest;
  if (g.acknowledgement.status === "CURRENT" && latest) {
    return <span className="text-muted-foreground text-xs">Reviewed {formatDateTime(latest.acknowledgedAt)}</span>;
  }
  if (g.acknowledgement.status === "STALE") {
    return (
      <span className="text-xs font-medium text-amber-700 dark:text-amber-300">
        Changed since reviewed{latest ? ` (${formatDateTime(latest.acknowledgedAt)})` : ""}
      </span>
    );
  }
  return g.requiresAcknowledgement ? (
    <span className="text-muted-foreground text-xs">Not reviewed yet</span>
  ) : null;
};

const GuidelineRow = ({
  g,
  customerId,
  selectable,
  checked,
  highlighted,
  required,
  onCheckedChange,
  onShowOverview,
}: {
  g: Guideline;
  customerId: string;
  selectable: boolean;
  checked: boolean;
  highlighted: boolean;
  /** Named by a refused activation and still unreviewed. */
  required: boolean;
  onCheckedChange: (checked: boolean) => void;
  onShowOverview: () => void;
}) => {
  const key = guidelineKey(g);
  const id = `guideline-${key.replace(/[^a-zA-Z0-9-]/g, "-")}`;
  const evidence = describeObserved(g.observed, formatCalendarDate);
  const expected = describeRule(g.rule);
  const missing = missingInformation(g);

  return (
    <li
      className={cn(
        "flex gap-3 rounded-lg border p-3",
        (highlighted || required) &&
          "border-amber-400 bg-amber-50 dark:border-amber-500/60 dark:bg-amber-500/10",
      )}
    >
      <div className="w-4 shrink-0 pt-0.5">
        {selectable && (
          <Checkbox
            id={id}
            checked={checked}
            onCheckedChange={(v) => onCheckedChange(v === true)}
            aria-label={`Reviewed: ${g.rule.title}`}
          />
        )}
      </div>
      <div className="grid min-w-0 flex-1 gap-1 text-sm">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <Label htmlFor={selectable ? id : undefined} className="flex flex-wrap items-center gap-2 font-medium">
            {g.rule.title}
            {g.scope.vehicleClass && (
              <Badge variant="outline" className="font-mono">
                {g.scope.vehicleClass.code}
              </Badge>
            )}
          </Label>
          <OutcomeBadge outcome={g.outcome} />
        </div>
        {expected && <p className="text-muted-foreground text-xs">Guideline: {expected}</p>}
        {evidence.length > 0 && <p className="text-xs">{evidence.join(" · ")}</p>}
        {g.referenceDate && (
          <p className="text-muted-foreground text-xs">Checked against {formatCalendarDate(g.referenceDate)}</p>
        )}
        {g.earliestDate && (
          <p className="text-muted-foreground text-xs">
            Earliest: {formatCalendarDate(g.earliestDate)} (preview)
          </p>
        )}
        {missing && (
          <p className="text-xs">
            {missing.text}{" "}
            {missing.fix === "customer" ? (
              <Link href={customerDetail(customerId)} className="underline underline-offset-4">
                Open customer
              </Link>
            ) : missing.fix ? (
              <button type="button" className="underline underline-offset-4" onClick={onShowOverview}>
                Go to overview
              </button>
            ) : null}
          </p>
        )}
        {g.rule.description && <p className="text-muted-foreground text-xs">{g.rule.description}</p>}
        <div className="flex flex-wrap items-center gap-x-3">
          <AckState g={g} />
          {highlighted ? (
            <span className="text-xs font-medium text-amber-700 dark:text-amber-300">
              Changed — review again
            </span>
          ) : (
            required && (
              <span className="text-xs font-medium text-amber-700 dark:text-amber-300">
                Needed before activation
              </span>
            )
          )}
        </div>
      </div>
    </li>
  );
};

const HistorySheet = ({
  applicationId,
  open,
  onOpenChange,
}: {
  applicationId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) => {
  const history = useAcknowledgementHistory(applicationId, open);
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>Review history</SheetTitle>
          <SheetDescription>Every acknowledgement, newest first, with the evidence reviewed.</SheetDescription>
        </SheetHeader>
        <div className="grid gap-3 px-4 pb-6">
          {history.isPending ? (
            <>
              <Skeleton className="h-20 w-full" />
              <Skeleton className="h-20 w-full" />
            </>
          ) : history.isError ? (
            <div className="flex items-center gap-3 text-sm">
              <span className="text-muted-foreground">Couldn&apos;t load the history.</span>
              <Button size="sm" variant="outline" onClick={() => history.refetch()}>
                Retry
              </Button>
            </div>
          ) : history.data.length === 0 ? (
            <p className="text-muted-foreground text-sm">Nothing reviewed yet.</p>
          ) : (
            <ul className="grid gap-3">
              {history.data.map((r) => {
                const evidence = describeObserved(r.evidence?.observed ?? null, formatCalendarDate);
                return (
                  <li key={r.id} className="grid gap-1 rounded-lg border p-3 text-sm">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <span className="font-medium">
                        {r.rule.title}
                        {r.evidence?.vehicleClassCode && (
                          <span className="text-muted-foreground font-mono"> · {r.evidence.vehicleClassCode}</span>
                        )}
                      </span>
                      <OutcomeBadge outcome={r.outcome} />
                    </div>
                    {evidence.length > 0 && <p className="text-xs">{evidence.join(" · ")}</p>}
                    {(r.evidence?.referenceDate ?? r.evaluatedForDate) && (
                      <p className="text-muted-foreground text-xs">
                        Checked against {formatCalendarDate(r.evidence?.referenceDate ?? r.evaluatedForDate)}
                      </p>
                    )}
                    {r.notes && <p className="text-xs">{r.notes}</p>}
                    <p className="text-muted-foreground text-xs">
                      {formatDateTime(r.acknowledgedAt)} · {r.acknowledgedBy.fullName}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
};

/** Advisory guideline results and acknowledgements (managers and front desk). */
export const GuidelinesTab = ({
  applicationId,
  customerId,
  canAcknowledge,
  requiredKeys,
  onShowOverview,
}: {
  applicationId: string;
  customerId: string;
  /** From a refused activation (`details.missing`). */
  requiredKeys?: ReadonlySet<string>;
  /** canWrite(APPLICATIONS_MANAGE) and the application is open. */
  canAcknowledge: boolean;
  onShowOverview: () => void;
}) => {
  const review = useEligibility(applicationId, true);
  const acknowledge = useAcknowledgeGuidelines(applicationId);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [highlighted, setHighlighted] = useState<Set<string>>(new Set());
  const [notes, setNotes] = useState("");
  const [historyOpen, setHistoryOpen] = useState(false);

  if (review.isPending) {
    return (
      <div className="grid gap-3" aria-busy="true">
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-48 w-full" />
        <span className="sr-only">Loading guidelines</span>
      </div>
    );
  }
  if (review.isError) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed p-10 text-center">
        <p className="font-medium">Couldn&apos;t load the guidelines</p>
        <Button variant="outline" onClick={() => review.refetch()} disabled={review.isFetching}>
          Retry
        </Button>
      </div>
    );
  }

  const { items, acknowledgementsMissing } = review.data;
  const reviewable = canAcknowledge ? items.filter(needsReview) : [];
  const reviewableKeys = new Set(reviewable.map(guidelineKey));
  // Only what's still reviewable counts (results may have changed meanwhile).
  const chosen = new Set([...selected].filter((k) => reviewableKeys.has(k)));
  const allChosen = reviewable.length > 0 && chosen.size === reviewable.length;

  const toggle = (key: string, on: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (on) next.add(key);
      else next.delete(key);
      return next;
    });

  const submit = () => {
    const payload = acknowledgementItems(items, chosen);
    if (payload.length === 0) return;
    const trimmed = notes.trim();
    acknowledge.mutate(
      { items: payload, ...(trimmed ? { notes: trimmed } : {}) },
      {
        onSuccess: () => {
          toast.success(`${payload.length} guideline${payload.length === 1 ? "" : "s"} acknowledged`);
          setSelected(new Set());
          setHighlighted(new Set());
          setNotes("");
        },
        onError: (e) => {
          if (getApiErrorCode(e) === "ELIGIBILITY_REVIEW_STALE") {
            // Nothing was recorded. Untick the changed ones so they're reviewed again.
            const stale = staleKeys(e instanceof ApiError ? e.details : null);
            setHighlighted(stale);
            setSelected((prev) => new Set([...prev].filter((k) => !stale.has(k))));
          } else if (isGloballyHandledError(e)) {
            setSelected(new Set());
          }
        },
      },
    );
  };

  return (
    <div className="grid gap-6">
      <Alert>
        <InfoIcon />
        <AlertTitle>Advisory — the DMT decides eligibility</AlertTitle>
        <AlertDescription>
          These checks help you review the applicant with them. Results below the guideline never
          block registration, and they aren&apos;t DMT decisions.
        </AlertDescription>
      </Alert>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-medium">
          {acknowledgementsMissing > 0
            ? `${acknowledgementsMissing} guideline${acknowledgementsMissing === 1 ? "" : "s"} to review before activation`
            : "All guidelines reviewed"}
        </p>
        <Button variant="outline" size="sm" onClick={() => setHistoryOpen(true)}>
          <HistoryIcon />
          Review history
        </Button>
      </div>

      {items.length === 0 ? (
        <p className="text-muted-foreground rounded-lg border border-dashed p-8 text-center text-sm">
          No guidelines apply to this application.
        </p>
      ) : (
        <Card>
          <CardContent className="grid gap-4">
            {reviewable.length > 0 && (
              <div className="flex items-center gap-3">
                <Checkbox
                  id="guidelines-all"
                  checked={allChosen ? true : chosen.size > 0 ? "indeterminate" : false}
                  onCheckedChange={(v) => setSelected(v === true ? new Set(reviewableKeys) : new Set())}
                />
                <Label htmlFor="guidelines-all" className="font-normal">
                  Select all needing review ({reviewable.length})
                </Label>
              </div>
            )}
            <ul className="grid gap-2">
              {items.map((g) => {
                const key = guidelineKey(g);
                return (
                  <GuidelineRow
                    key={key}
                    g={g}
                    customerId={customerId}
                    selectable={reviewableKeys.has(key)}
                    checked={chosen.has(key)}
                    highlighted={highlighted.has(key)}
                    required={Boolean(requiredKeys?.has(key)) && needsReview(g)}
                    onCheckedChange={(on) => toggle(key, on)}
                    onShowOverview={onShowOverview}
                  />
                );
              })}
            </ul>

            {reviewable.length > 0 && (
              <div className="grid gap-3 border-t pt-4">
                <div className="grid gap-2">
                  <Label htmlFor="guidelines-notes">Notes (optional)</Label>
                  <Textarea
                    id="guidelines-notes"
                    rows={2}
                    maxLength={1000}
                    placeholder="e.g. Explained the age guidelines to the applicant"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    disabled={acknowledge.isPending}
                  />
                </div>
                <FormErrorAlert error={acknowledge.error} />
                <div className="flex justify-end">
                  <Button onClick={submit} disabled={acknowledge.isPending || chosen.size === 0 || review.isFetching}>
                    <CheckCheckIcon />
                    Acknowledge reviewed{chosen.size > 0 ? ` (${chosen.size})` : ""}
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <HistorySheet applicationId={applicationId} open={historyOpen} onOpenChange={setHistoryOpen} />
    </div>
  );
};
