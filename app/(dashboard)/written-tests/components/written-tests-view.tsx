"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useDebouncedCallback } from "use-debounce";
import { CalendarPlusIcon, ClipboardCheckIcon, ScanLineIcon, SearchIcon, XIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ListPagination } from "@/components/common/list-pagination";
import { NoPermissionState } from "@/components/common/no-permission-state";
import { PageSectionHeader } from "@/components/common/page-section-header";
import { SignedPhotoAvatar } from "@/components/common/signed-photo-avatar";
import { useActiveBranch } from "@/components/branches/active-branch-provider";
import { ApplicationStatusBadge } from "@/components/licence-applications/application-badges";
import { AppointmentDialog } from "@/components/written-tests/appointment-dialog";
import { OutcomeDialog } from "@/components/written-tests/outcome-dialogs";
import { AppointmentBadge, NeedsReviewBadge, OnHoldBadge } from "@/components/written-tests/written-test-badges";
import { usePermissions } from "@/hooks/auth/usePermissions";
import { useApplicantPhotoLink } from "@/hooks/licence-applications/useLicenceApplications";
import { useWrittenTestAttempt, useWrittenTests } from "@/hooks/written-tests/useWrittenTests";
import { formatCalendarDate, todayInColombo } from "@/lib/dates";
import { cn } from "@/lib/utils";
import {
  appointmentWhen,
  parseWrittenWorkspace,
  writtenRangeIssue,
  writtenTestNeedsAttention,
  writtenTestSummaryText,
} from "@/lib/written-tests";
import { applicationStage } from "@/shared/constants/pageUrls";
import { TenantPermission } from "@/shared/constants/permissions";
import {
  WRITTEN_DAY_STATUSES,
  WRITTEN_DAY_STATUS_LABELS,
  WRITTEN_FOLLOW_UP_LABELS,
  WRITTEN_FOLLOW_UP_MODES,
  WRITTEN_TEST_QUEUE_HINTS,
  WRITTEN_TEST_STAGE,
} from "@/shared/constants/written-tests";
import type { WrittenTestQueue, WrittenTestRow } from "@/types/written-test";
import { ScanToOpenDialog } from "./scan-to-open-dialog";

const ALL = "__all";

const useWorkspaceUrl = () => {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const today = todayInColombo();
  const workspace = parseWrittenWorkspace((k) => searchParams.get(k), today);

  /** Changing anything but the page resets to page 1. Old `?queue=` links are rewritten. */
  const update = useCallback(
    (changes: Record<string, string | null>) => {
      const params = new URLSearchParams(searchParams);
      // An old ?queue= link: keep the tab and choice it opened.
      if (params.has("queue")) {
        params.delete("queue");
        if (workspace.view === "follow-ups") {
          params.set("view", "follow-ups");
          params.set("mode", workspace.mode);
        } else if (workspace.status) params.set("status", workspace.status);
      }
      for (const [key, value] of Object.entries(changes)) {
        if (value) params.set(key, value);
        else params.delete(key);
      }
      if (Object.keys(changes).some((k) => k !== "page")) params.delete("page");
      const query = params.toString();
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    },
    [pathname, router, searchParams, workspace.view, workspace.mode, workspace.status],
  );
  const hasFilters = ["search", "status"].some((k) => searchParams.has(k));
  return { ...workspace, update, hasFilters, today };
};

type WorkspaceUrl = ReturnType<typeof useWorkspaceUrl>;

const RowPhoto = ({ row }: { row: WrittenTestRow }) => {
  const { application } = row;
  const link = useApplicantPhotoLink(application.id, application.hasPhoto ? "list" : null);
  return (
    <SignedPhotoAvatar
      url={link.data?.url ?? null}
      hasPhoto={application.hasPhoto}
      loading={link.isPending && application.hasPhoto}
      name={application.nameWithInitials}
      onExpired={() => void link.refetch()}
    />
  );
};

const SearchField = ({ value, onSearch }: { value: string; onSearch: (v: string | null) => void }) => {
  const [search, setSearch] = useState(value);
  // Follow the URL when it changes elsewhere (e.g. Clear).
  useEffect(() => setSearch(value), [value]);
  const push = useDebouncedCallback((v: string) => onSearch(v.trim() || null), 400);
  return (
    <div className="grid min-w-56 flex-1 gap-1.5">
      <Label htmlFor="wt-search" className="text-xs">
        Search
      </Label>
      <div className="relative">
        <SearchIcon className="text-muted-foreground absolute top-2.5 left-2.5 size-4" aria-hidden />
        <Input
          id="wt-search"
          type="search"
          className="pl-8"
          placeholder="Application or customer number, name, NIC/passport"
          value={search}
          maxLength={100}
          onChange={(e) => {
            setSearch(e.target.value);
            push(e.target.value);
          }}
        />
      </div>
    </div>
  );
};

/** One day (default today) or a range, the status, and search. */
const DayFilters = ({ date, from, to, status, filters, update, hasFilters, today }: WorkspaceUrl) => {
  const [range, setRange] = useState(Boolean(from));
  const [rangeFrom, setRangeFrom] = useState(from ?? date);
  const [rangeTo, setRangeTo] = useState(to ?? date);
  const issue = range ? writtenRangeIssue(rangeFrom, rangeTo) : null;
  return (
    <div className="flex flex-wrap items-end gap-3">
      {range ? (
        <>
          <div className="grid gap-1.5">
            <Label htmlFor="wt-from" className="text-xs">
              From
            </Label>
            <Input id="wt-from" type="date" className="w-40" value={rangeFrom} onChange={(e) => setRangeFrom(e.target.value)} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="wt-to" className="text-xs">
              To
            </Label>
            <Input id="wt-to" type="date" className="w-40" value={rangeTo} onChange={(e) => setRangeTo(e.target.value)} />
          </div>
          <Button variant="outline" disabled={Boolean(issue)} onClick={() => update({ from: rangeFrom, to: rangeTo, date: null })}>
            Show
          </Button>
        </>
      ) : (
        <div className="grid gap-1.5">
          <Label htmlFor="wt-date" className="text-xs">
            Date
          </Label>
          <div className="flex gap-1">
            <Input
              id="wt-date"
              type="date"
              className="w-40"
              value={date}
              onChange={(e) => update({ date: e.target.value && e.target.value !== today ? e.target.value : null })}
            />
            {date !== today && (
              <Button variant="ghost" onClick={() => update({ date: null })}>
                Today
              </Button>
            )}
          </div>
        </div>
      )}
      <Button
        variant="ghost"
        size="sm"
        className="mb-1"
        onClick={() => {
          if (range) update({ from: null, to: null });
          setRange((r) => !r);
        }}
      >
        {range ? "One day" : "Date range"}
      </Button>
      <div className="grid gap-1.5">
        <Label htmlFor="wt-status" className="text-xs">
          Status
        </Label>
        <Select value={status ?? ALL} onValueChange={(v) => update({ status: v === ALL ? null : v })}>
          <SelectTrigger id="wt-status" className="w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All</SelectItem>
            {WRITTEN_DAY_STATUSES.map((s) => (
              <SelectItem key={s} value={s}>
                {WRITTEN_DAY_STATUS_LABELS[s]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <SearchField value={filters.search} onSearch={(v) => update({ search: v })} />
      {hasFilters && (
        <Button variant="ghost" onClick={() => update({ status: null, search: null })}>
          <XIcon />
          Clear
        </Button>
      )}
      {issue && <p className="text-destructive w-full text-xs">{issue}</p>}
    </div>
  );
};

const METRICS: { queue: WrittenTestQueue; label: string }[] = [
  { queue: "ALL", label: "Applicants" },
  { queue: "UPCOMING", label: "Upcoming" },
  { queue: "AWAITING", label: "Awaiting result" },
  { queue: "FOLLOW_UP", label: "Failed or missed" },
  { queue: "PASSED", label: "Passed" },
];

/** The day's (or range's) figures: queue counts after the date and search filters. */
const Metrics = ({ counts }: { counts: Record<WrittenTestQueue, number> }) => (
  <dl className="grid grid-cols-2 gap-2 sm:grid-cols-5">
    {METRICS.map((m) => (
      <div key={m.queue} className="rounded-md border p-2">
        <dt className="text-muted-foreground text-xs">{m.label}</dt>
        <dd className="text-lg font-semibold tabular-nums">{counts[m.queue] ?? 0}</dd>
      </div>
    ))}
  </dl>
);

type Action = { kind: "schedule" | "outcome"; row: WrittenTestRow };

const RowsTable = ({
  items,
  showDate,
  canManage,
  onAction,
}: {
  items: WrittenTestRow[];
  showDate: boolean;
  canManage: boolean;
  onAction: (a: Action) => void;
}) => (
  <div className="overflow-x-auto rounded-lg border">
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Applicant</TableHead>
          <TableHead>Written test</TableHead>
          <TableHead className="text-right">
            <span className="sr-only">Actions</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.map((r) => {
          const appt = r.currentAppointment ?? r.lastOutcome;
          const stage = applicationStage(r.application.id, WRITTEN_TEST_STAGE);
          return (
            <TableRow key={r.application.id}>
              <TableCell className="align-top">
                <div className="flex items-start gap-3">
                  <RowPhoto row={r} />
                  <div className="grid gap-0.5">
                    <Link href={stage} className="font-medium underline-offset-4 hover:underline">
                      {r.application.nameWithInitials}
                    </Link>
                    <span className="flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="font-mono">{r.application.applicationNumber}</span>
                      {r.application.status !== "ACTIVE" && <ApplicationStatusBadge status={r.application.status} />}
                      {r.onHold && <OnHoldBadge />}
                    </span>
                    {showDate && r.relevantDate && (
                      <span className="text-muted-foreground text-xs">{formatCalendarDate(r.relevantDate)}</span>
                    )}
                  </div>
                </div>
              </TableCell>
              <TableCell className="align-top">
                <div className="grid gap-1 text-sm">
                  {appt ? (
                    <span className="flex flex-wrap items-center gap-1.5">
                      <span className="font-medium">Appointment {appt.appointmentNumber}</span>
                      <AppointmentBadge appointment={appt} />
                      {r.needsReview && <NeedsReviewBadge />}
                      {r.applicability === "CONDITIONAL" && <Badge variant="outline">Confirm with DMT</Badge>}
                    </span>
                  ) : (
                    <span className="flex flex-wrap items-center gap-1.5">
                      {r.applicability === "CONDITIONAL" && <Badge variant="outline">Confirm with DMT</Badge>}
                    </span>
                  )}
                  <span
                    className={cn(
                      "text-xs",
                      writtenTestNeedsAttention(r) ? "text-amber-700 dark:text-amber-400" : "text-muted-foreground",
                    )}
                  >
                    {[
                      appt && appointmentWhen(appt, formatCalendarDate),
                      writtenTestSummaryText({ ...r, effectivePass: null }, formatCalendarDate),
                      r.theory &&
                        (r.theory.progressStatus === "COMPLETED"
                          ? "theory training complete"
                          : r.theory.summaryCode === "NOT_REQUIRED"
                            ? "theory training not required"
                            : "theory training incomplete"),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </div>
              </TableCell>
              <TableCell className="text-right align-top">
                <div className="flex flex-wrap justify-end gap-1">
                  {canManage && r.actions.canRecordOutcome && r.currentAppointment && (
                    <Button size="sm" variant="outline" onClick={() => onAction({ kind: "outcome", row: r })}>
                      <ClipboardCheckIcon />
                      {r.currentAppointment.status === "AWAITING_RESULT" ? "Record result" : "Record outcome"}
                    </Button>
                  )}
                  {canManage && r.actions.canSchedule && (
                    <Button size="sm" variant="outline" onClick={() => onAction({ kind: "schedule", row: r })}>
                      <CalendarPlusIcon />
                      Schedule
                    </Button>
                  )}
                  <Button size="sm" asChild>
                    <Link href={stage}>Open</Link>
                  </Button>
                </div>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  </div>
);

/** The record-outcome dialog loads the appointment first. */
const OutcomeFromList = ({
  action,
  canAddFee,
  canReopenTheory,
  onClose,
}: {
  action: Action | null;
  canAddFee: boolean;
  canReopenTheory: boolean;
  onClose: () => void;
}) => {
  const attemptId = action?.kind === "outcome" ? (action.row.currentAppointment?.id ?? null) : null;
  const attempt = useWrittenTestAttempt(attemptId);
  return (
    <OutcomeDialog
      applicationId={action?.row.application.id ?? ""}
      attempt={attempt.data ?? null}
      loading={attempt.isPending}
      loadError={attempt.isError}
      onRetry={() => void attempt.refetch()}
      applicant={action ? `${action.row.application.nameWithInitials} (${action.row.application.applicationNumber})` : undefined}
      canAddFee={canAddFee}
      canReopenTheory={canReopenTheory}
      open={Boolean(attemptId)}
      onOpenChange={(o) => !o && onClose()}
    />
  );
};

/** The rows, with their loading / error / empty states and paging. */
const RowsSection = ({
  list,
  url,
  showDate,
  empty,
  canManage,
  onAction,
}: {
  list: ReturnType<typeof useWrittenTests>;
  url: WorkspaceUrl;
  showDate: boolean;
  empty: string;
  canManage: boolean;
  onAction: (a: Action) => void;
}) => {
  const { filters, update } = url;
  if (list.isPending) {
    return (
      <div className="grid gap-2" aria-busy="true">
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-48 w-full" />
        <span className="sr-only">Loading written tests</span>
      </div>
    );
  }
  if (list.isError) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed p-10 text-center">
        <p className="font-medium">Couldn&apos;t load written tests</p>
        <Button variant="outline" onClick={() => list.refetch()} disabled={list.isFetching}>
          Retry
        </Button>
      </div>
    );
  }
  if (list.data.items.length === 0) {
    return (
      <div className="text-muted-foreground rounded-lg border border-dashed p-10 text-center text-sm">
        <p>{empty}</p>
        <p className="mt-1 text-xs">Only open applications are listed. Exempt and closed ones keep their history on the application.</p>
      </div>
    );
  }
  return (
    <>
      <RowsTable items={list.data.items} showDate={showDate} canManage={canManage} onAction={onAction} />
      {list.data.truncated && (
        <p className="text-muted-foreground text-xs">
          This branch has more than 2,000 open applications, so the oldest aren&apos;t listed. Search to find one.
        </p>
      )}
      <ListPagination
        id="written-tests"
        page={filters.page}
        pageSize={filters.pageSize}
        total={list.data.total}
        disabled={list.isFetching}
        onPageChange={(page) => update({ page: page === 1 ? null : String(page) })}
        onPageSizeChange={(size) => update({ size: String(size) })}
      />
    </>
  );
};

/** The working branch's official written tests: the exam day, follow-ups and lookup. */
export const WrittenTestsView = () => {
  const { hasPermission, canWrite } = usePermissions();
  const canView = hasPermission(TenantPermission.WRITTEN_TEST_VIEW);
  const canManage = canWrite(TenantPermission.WRITTEN_TEST_MANAGE);
  const canScan = canWrite(TenantPermission.APPLICATIONS_SCAN);
  // The list has no per-application finance hints: the backend re-checks.
  const canAddFee =
    canWrite(TenantPermission.APPLICATION_PRICE_REVISE) && hasPermission(TenantPermission.APPLICATION_FINANCE_VIEW);
  const canReopenTheory = canWrite(TenantPermission.THEORY_TRAINING_CORRECT);
  const url = useWorkspaceUrl();
  const { view, mode, date, from, filters, update } = url;
  const list = useWrittenTests(filters, canView);
  const { branch } = useActiveBranch();
  const [action, setAction] = useState<Action | null>(null);
  const [scanning, setScanning] = useState(false);

  if (!canView) {
    return <NoPermissionState message="Ask your school owner or admin for access to written tests." />;
  }

  const counts = list.data?.counts;
  return (
    <div className="flex flex-col gap-6">
      <PageSectionHeader
        title="Written tests"
        description={`Official DMT written exams at ${branch?.name ?? "this branch"}. The school records appointments, attendance and the result the DMT reports.`}
      />
      <div className="flex flex-wrap items-center gap-3">
        <Tabs value={view} onValueChange={(v) => update({ view: v === "day" ? null : v, mode: null, status: null })}>
          <TabsList>
            <TabsTrigger value="day">Exam day</TabsTrigger>
            <TabsTrigger value="follow-ups">Follow-ups</TabsTrigger>
          </TabsList>
        </Tabs>
        {canScan && (
          <Button variant="outline" className="ml-auto" onClick={() => setScanning(true)}>
            <ScanLineIcon />
            Scan / enter number
          </Button>
        )}
      </div>

      {view === "follow-ups" ? (
        <div className="grid gap-4">
          <div className="flex flex-wrap items-end gap-3">
            <Tabs value={mode} onValueChange={(v) => update({ mode: v === "AWAITING" ? null : v })}>
              <TabsList className="h-auto flex-wrap">
                {WRITTEN_FOLLOW_UP_MODES.map((m) => (
                  <TabsTrigger key={m} value={m}>
                    {WRITTEN_FOLLOW_UP_LABELS[m]}
                    {counts && <span className="text-muted-foreground ml-1 tabular-nums">{counts[m] ?? 0}</span>}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          </div>
          <p className="text-muted-foreground -mt-2 text-sm">{WRITTEN_TEST_QUEUE_HINTS[mode]}</p>
          <SearchField value={filters.search} onSearch={(v) => update({ search: v })} />
          <RowsSection
            list={list}
            url={url}
            showDate
            empty={url.hasFilters ? "Nothing matches this search." : `Nothing in “${WRITTEN_FOLLOW_UP_LABELS[mode]}”.`}
            canManage={canManage}
            onAction={setAction}
          />
        </div>
      ) : (
        <>
          <DayFilters {...url} />
          {counts && <Metrics counts={counts} />}
          <RowsSection
            list={list}
            url={url}
            showDate={Boolean(from)}
            empty={
              url.hasFilters
                ? "No written tests match these filters."
                : from
                  ? "No written tests in this range."
                  : `No written tests on ${formatCalendarDate(date)}.`
            }
            canManage={canManage}
            onAction={setAction}
          />
        </>
      )}

      <AppointmentDialog
        mode="schedule"
        applicationId={action?.kind === "schedule" ? action.row.application.id : ""}
        attempt={null}
        applicant={
          action?.kind === "schedule"
            ? `${action.row.application.nameWithInitials} (${action.row.application.applicationNumber})`
            : undefined
        }
        open={canManage && action?.kind === "schedule"}
        onOpenChange={(o) => !o && setAction(null)}
      />
      {canManage && (
        <OutcomeFromList
          action={action}
          canAddFee={canAddFee}
          canReopenTheory={canReopenTheory}
          onClose={() => setAction(null)}
        />
      )}
      <ScanToOpenDialog open={canScan && scanning} onOpenChange={setScanning} />
    </div>
  );
};
