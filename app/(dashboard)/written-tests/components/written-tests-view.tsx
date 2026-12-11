"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useDebouncedCallback } from "use-debounce";
import { CalendarPlusIcon, ClipboardCheckIcon, InfoIcon, ScanLineIcon, SearchIcon, XIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import { formatCalendarDate } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { appointmentWhen, parseWrittenTestFilters, writtenTestNeedsAttention, writtenTestSummaryText } from "@/lib/written-tests";
import { applicationStage } from "@/shared/constants/pageUrls";
import { TenantPermission } from "@/shared/constants/permissions";
import {
  WRITTEN_TEST_QUEUES,
  WRITTEN_TEST_QUEUE_HINTS,
  WRITTEN_TEST_QUEUE_LABELS,
  WRITTEN_TEST_STAGE,
} from "@/shared/constants/written-tests";
import type { WrittenTestQueue, WrittenTestRow } from "@/types/written-test";
import { ScanToOpenDialog } from "./scan-to-open-dialog";

const useWrittenTestListUrl = () => {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const filters = parseWrittenTestFilters((k) => searchParams.get(k));

  /** Changing anything but the page resets to page 1. */
  const update = useCallback(
    (changes: Record<string, string | null>) => {
      const params = new URLSearchParams(searchParams);
      for (const [key, value] of Object.entries(changes)) {
        if (value) params.set(key, value);
        else params.delete(key);
      }
      if (Object.keys(changes).some((k) => k !== "page")) params.delete("page");
      const query = params.toString();
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    },
    [pathname, router, searchParams],
  );
  const hasFilters = ["search", "from", "to"].some((k) => searchParams.has(k));
  return { filters, update, hasFilters };
};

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

const Filters = ({ filters, update, hasFilters }: ReturnType<typeof useWrittenTestListUrl>) => {
  const [search, setSearch] = useState(filters.search);
  // Follow the URL when it changes elsewhere (e.g. Clear).
  useEffect(() => setSearch(filters.search), [filters.search]);
  const push = useDebouncedCallback((value: string) => update({ search: value.trim() || null }), 400);
  return (
    <div className="flex flex-wrap items-end gap-3">
      <div className="grid min-w-64 flex-1 gap-1.5">
        <Label htmlFor="wt-search">Search</Label>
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
      <div className="grid gap-1.5">
        <Label htmlFor="wt-from">From</Label>
        <Input id="wt-from" type="date" value={filters.from ?? ""} onChange={(e) => update({ from: e.target.value || null })} />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="wt-to">To</Label>
        <Input id="wt-to" type="date" value={filters.to ?? ""} onChange={(e) => update({ to: e.target.value || null })} />
      </div>
      {hasFilters && (
        <Button variant="ghost" onClick={() => update({ search: null, from: null, to: null })}>
          <XIcon />
          Clear
        </Button>
      )}
    </div>
  );
};

type Action = { kind: "schedule" | "outcome"; row: WrittenTestRow };

const RowsTable = ({
  items,
  canManage,
  onAction,
}: {
  items: WrittenTestRow[];
  canManage: boolean;
  onAction: (a: Action) => void;
}) => (
  <div className="overflow-x-auto rounded-lg border">
    <Table>
      <TableHeader className="bg-muted">
        <TableRow>
          <TableHead>Applicant</TableHead>
          <TableHead>Written test</TableHead>
          <TableHead>Appointment</TableHead>
          <TableHead>Theory training</TableHead>
          <TableHead className="text-right">
            <span className="sr-only">Actions</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.map((r) => {
          const appt = r.currentAppointment ?? r.lastOutcome;
          return (
            <TableRow key={r.application.id}>
              <TableCell className="align-top">
                <div className="flex items-start gap-3">
                  <RowPhoto row={r} />
                  <div className="grid gap-0.5">
                    <Link
                      href={applicationStage(r.application.id, WRITTEN_TEST_STAGE)}
                      className="font-medium underline-offset-4 hover:underline"
                    >
                      {r.application.nameWithInitials}
                    </Link>
                    <span className="flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="font-mono">{r.application.applicationNumber}</span>
                      <ApplicationStatusBadge status={r.application.status} />
                      {r.onHold && <OnHoldBadge />}
                    </span>
                    <span className="text-muted-foreground text-xs">{r.application.applicationType.name}</span>
                  </div>
                </div>
              </TableCell>
              <TableCell className="align-top">
                <div className="grid gap-1">
                  <span
                    className={cn(
                      "text-sm",
                      writtenTestNeedsAttention(r) && "text-amber-700 dark:text-amber-400",
                    )}
                  >
                    {writtenTestSummaryText({ ...r, effectivePass: null }, formatCalendarDate)}
                  </span>
                  <span className="flex flex-wrap gap-1">
                    {r.applicability === "CONDITIONAL" && <Badge variant="outline">Confirm with DMT</Badge>}
                    {r.needsReview && <NeedsReviewBadge />}
                  </span>
                </div>
              </TableCell>
              <TableCell className="align-top text-sm">
                {appt ? (
                  <div className="grid gap-1">
                    <span>
                      #{appt.appointmentNumber} · {appointmentWhen(appt, formatCalendarDate)}
                    </span>
                    <AppointmentBadge appointment={appt} />
                  </div>
                ) : (
                  <span className="text-muted-foreground">—</span>
                )}
              </TableCell>
              <TableCell className="align-top text-sm">
                {r.theory ? (
                  <Badge variant="outline" className={r.theory.progressStatus === "COMPLETED" ? "border-transparent bg-emerald-100 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-200" : ""}>
                    {r.theory.progressStatus === "COMPLETED"
                      ? "Complete"
                      : r.theory.summaryCode === "NOT_REQUIRED"
                        ? "Not required"
                        : "Incomplete"}
                  </Badge>
                ) : (
                  <span className="text-muted-foreground">—</span>
                )}
              </TableCell>
              <TableCell className="text-right align-top">
                <div className="flex flex-wrap justify-end gap-1">
                  {canManage && r.actions.canRecordOutcome && r.currentAppointment && (
                    <Button size="sm" onClick={() => onAction({ kind: "outcome", row: r })}>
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

/** Open applications of the working branch and their official written test. */
export const WrittenTestsView = () => {
  const { hasPermission, canWrite } = usePermissions();
  const canView = hasPermission(TenantPermission.WRITTEN_TEST_VIEW);
  const canManage = canWrite(TenantPermission.WRITTEN_TEST_MANAGE);
  const canScan = canWrite(TenantPermission.APPLICATIONS_SCAN);
  // The list has no per-application finance hints: the backend re-checks.
  const canAddFee =
    canWrite(TenantPermission.APPLICATION_PRICE_REVISE) && hasPermission(TenantPermission.APPLICATION_FINANCE_VIEW);
  const canReopenTheory = canWrite(TenantPermission.THEORY_TRAINING_CORRECT);
  const url = useWrittenTestListUrl();
  const { filters, update } = url;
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
        title={`Written tests — ${branch?.name ?? "this branch"}`}
        description="The official DMT written exam: record appointments, attendance and the results the DMT reports."
        actions={
          canScan && (
            <Button variant="outline" onClick={() => setScanning(true)}>
              <ScanLineIcon />
              Scan Student ID
            </Button>
          )
        }
      />

      <Tabs value={filters.queue} onValueChange={(v) => update({ queue: v === "ALL" ? null : v })}>
        <TabsList className="h-auto flex-wrap">
          {WRITTEN_TEST_QUEUES.map((q) => (
            <TabsTrigger key={q} value={q}>
              {WRITTEN_TEST_QUEUE_LABELS[q]}
              {counts && <span className="text-muted-foreground ml-1 tabular-nums">{counts[q] ?? 0}</span>}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      <p className="text-muted-foreground -mt-3 text-sm">{WRITTEN_TEST_QUEUE_HINTS[filters.queue as WrittenTestQueue]}</p>

      <Filters {...url} />

      {list.data?.truncated && (
        <p role="status" className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
          <InfoIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
          This branch has more than 2,000 open applications, so the oldest aren&apos;t listed. Search to find one.
        </p>
      )}

      {list.isPending ? (
        <div className="grid gap-2" aria-busy="true">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-48 w-full" />
          <span className="sr-only">Loading written tests</span>
        </div>
      ) : list.isError ? (
        <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed p-10 text-center">
          <p className="font-medium">Couldn&apos;t load the written tests</p>
          <Button variant="outline" onClick={() => list.refetch()} disabled={list.isFetching}>
            Retry
          </Button>
        </div>
      ) : list.data.items.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed p-10 text-center">
          <p className="font-medium">
            {url.hasFilters ? "Nothing matches these filters" : `Nothing in “${WRITTEN_TEST_QUEUE_LABELS[filters.queue]}”`}
          </p>
          <p className="text-muted-foreground text-sm">
            Only open applications are listed. Exempt and closed ones keep their history on the application.
            {(filters.from || filters.to) && " Rows without a date are left out while a date range is set."}
          </p>
        </div>
      ) : (
        <>
          <RowsTable items={list.data.items} canManage={canManage} onAction={setAction} />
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
