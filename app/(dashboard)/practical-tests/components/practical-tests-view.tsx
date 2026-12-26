"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useDebouncedCallback } from "use-debounce";
import { CheckCheckIcon, Loader2Icon, PencilIcon, ScanLineIcon, SearchIcon, XIcon } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import { AttemptBadge, ReviewBadge } from "@/components/practical-tests/practical-test-badges";
import { usePermissions } from "@/hooks/auth/usePermissions";
import { useVehicleClasses } from "@/hooks/branches/useVehicleClasses";
import { useApplicantPhotoLink } from "@/hooks/licence-applications/useLicenceApplications";
import { useCheckInPracticalTests } from "@/hooks/practical-tests/usePracticalTestMutations";
import { usePracticalTestDay } from "@/hooks/practical-tests/usePracticalTests";
import { getApiErrorMessage, isGloballyHandledError } from "@/lib/api/error-messages";
import { formatCalendarDate, todayInColombo } from "@/lib/dates";
import { checkInIds, parsePracticalTestFilters, rangeIssue, vehicleLabel } from "@/lib/practical-tests";
import { applicationPracticalTests } from "@/shared/constants/pageUrls";
import { TenantPermission } from "@/shared/constants/permissions";
import {
  FOLLOW_UP_MODES,
  MAX_BULK_DETAILS,
  PRACTICAL_TEST_PAGE_SIZES,
  PRACTICAL_TEST_STATUSES,
  PRACTICAL_TEST_STATUS_LABELS,
  VEHICLE_SOURCE_LABELS,
} from "@/shared/constants/practical-tests";
import type { DayGroup, DayMetrics, FollowUpMode } from "@/types/practical-test";
import { BulkDetailsDialog } from "./bulk-details-dialog";
import { PracticalTestFollowUps } from "./follow-ups-view";
import { LookupDialog, TrialDayDialog } from "./lookup-dialog";

const ALL = "__all";
type TrialTarget = { applicationId: string; date: string; name: string };

const useListUrl = () => {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const today = todayInColombo();
  const filters = parsePracticalTestFilters((k) => searchParams.get(k), today);
  const view = searchParams.get("view") === "follow-ups" ? "follow-ups" : "day";
  const rawMode = searchParams.get("mode");
  const mode: FollowUpMode = FOLLOW_UP_MODES.includes(rawMode as FollowUpMode) ? (rawMode as FollowUpMode) : "OVERDUE";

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
  const hasFilters = ["status", "class", "location", "search"].some((k) => searchParams.has(k));
  return { filters, view, mode, update, hasFilters, today };
};

type ListUrl = ReturnType<typeof useListUrl>;

const RowPhoto = ({ group }: { group: DayGroup }) => {
  const { application } = group;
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

/** Day or range, status, class, location and search. */
const Filters = ({ filters, update, hasFilters, today }: ListUrl) => {
  const classes = useVehicleClasses();
  const [range, setRange] = useState(Boolean(filters.from));
  const [from, setFrom] = useState(filters.from ?? filters.date);
  const [to, setTo] = useState(filters.to ?? filters.date);
  const [search, setSearch] = useState(filters.search);
  const [location, setLocation] = useState(filters.location);
  // Follow the URL when it changes elsewhere (e.g. Clear).
  useEffect(() => setSearch(filters.search), [filters.search]);
  useEffect(() => setLocation(filters.location), [filters.location]);
  const pushSearch = useDebouncedCallback((v: string) => update({ search: v.trim() || null }), 400);
  const pushLocation = useDebouncedCallback((v: string) => update({ location: v.trim() || null }), 400);
  const issue = range ? rangeIssue(from, to) : null;

  return (
    <div className="flex flex-wrap items-end gap-3">
      {range ? (
        <>
          <div className="grid gap-1.5">
            <Label htmlFor="ptw-from" className="text-xs">
              From
            </Label>
            <Input id="ptw-from" type="date" className="w-40" value={from} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="ptw-to" className="text-xs">
              To
            </Label>
            <Input id="ptw-to" type="date" className="w-40" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
          <Button variant="outline" disabled={Boolean(issue)} onClick={() => update({ from, to, date: null })}>
            Show
          </Button>
        </>
      ) : (
        <div className="grid gap-1.5">
          <Label htmlFor="ptw-date" className="text-xs">
            Date
          </Label>
          <div className="flex gap-1">
            <Input
              id="ptw-date"
              type="date"
              className="w-40"
              value={filters.date}
              onChange={(e) => update({ date: e.target.value && e.target.value !== today ? e.target.value : null })}
            />
            {filters.date !== today && (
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
        <Label htmlFor="ptw-status" className="text-xs">
          Status
        </Label>
        <Select value={filters.status ?? ALL} onValueChange={(v) => update({ status: v === ALL ? null : v })}>
          <SelectTrigger id="ptw-status" className="w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All but cancelled</SelectItem>
            {PRACTICAL_TEST_STATUSES.map((s) => (
              <SelectItem key={s} value={s}>
                {PRACTICAL_TEST_STATUS_LABELS[s]}
              </SelectItem>
            ))}
            <SelectItem value="ALL">Everything</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="ptw-class" className="text-xs">
          Class
        </Label>
        <Select value={filters.vehicleClassCode ?? ALL} onValueChange={(v) => update({ class: v === ALL ? null : v })}>
          <SelectTrigger id="ptw-class" className="w-32">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All classes</SelectItem>
            {classes.data?.map((c) => (
              <SelectItem key={c.code} value={c.code}>
                {c.code}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="ptw-location" className="text-xs">
          Location
        </Label>
        <Input
          id="ptw-location"
          className="w-40"
          maxLength={100}
          value={location}
          onChange={(e) => {
            setLocation(e.target.value);
            pushLocation(e.target.value);
          }}
        />
      </div>
      <div className="grid min-w-56 flex-1 gap-1.5">
        <Label htmlFor="ptw-search" className="text-xs">
          Search
        </Label>
        <div className="relative">
          <SearchIcon className="text-muted-foreground absolute top-2.5 left-2.5 size-4" aria-hidden />
          <Input
            id="ptw-search"
            type="search"
            className="pl-8"
            placeholder="Application number, name or NIC"
            maxLength={100}
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              pushSearch(e.target.value);
            }}
          />
        </div>
      </div>
      {hasFilters && (
        <Button variant="ghost" onClick={() => update({ status: null, class: null, location: null, search: null })}>
          <XIcon />
          Clear
        </Button>
      )}
      {issue && <p className="text-destructive w-full text-xs">{issue}</p>}
    </div>
  );
};

const METRICS: { key: keyof DayMetrics; label: string }[] = [
  { key: "applicants", label: "Applicants" },
  { key: "scheduled", label: "Scheduled" },
  { key: "awaitingResult", label: "Awaiting result" },
  { key: "passed", label: "Passed" },
  { key: "failed", label: "Failed" },
  { key: "absent", label: "Absent" },
  { key: "notConducted", label: "Not examined" },
  { key: "reviewRequired", label: "Under review" },
];

const Metrics = ({ metrics }: { metrics: DayMetrics }) => (
  <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8">
    {METRICS.map((m) => (
      <div key={m.key} className="rounded-md border p-2">
        <dt className="text-muted-foreground text-xs">{m.label}</dt>
        <dd className="text-lg font-semibold tabular-nums">{metrics[m.key]}</dd>
      </div>
    ))}
  </dl>
);

const GroupCheckIn = ({ group }: { group: DayGroup }) => {
  const ids = checkInIds(group);
  const checkIn = useCheckInPracticalTests(group.application.id);
  if (ids.length === 0) return null;
  return (
    <Button
      size="sm"
      variant="outline"
      disabled={checkIn.isPending}
      onClick={() =>
        checkIn.mutate(ids, {
          onSuccess: () => toast.success(`${group.application.nameWithInitials}: checked in`),
          onError: (e) => {
            if (!isGloballyHandledError(e)) toast.error(getApiErrorMessage(e));
          },
        })
      }
    >
      {checkIn.isPending ? <Loader2Icon className="animate-spin" /> : <CheckCheckIcon />}
      Check in{ids.length > 1 ? ` (${ids.length})` : ""}
    </Button>
  );
};

const DayTable = ({
  items,
  showDate,
  selected,
  onToggle,
  onOpen,
  canOpenApplication,
}: {
  items: DayGroup[];
  showDate: boolean;
  selected: Set<string>;
  onToggle: (id: string, on: boolean) => void;
  onOpen: (target: TrialTarget) => void;
  canOpenApplication: boolean;
}) => (
  <div className="overflow-x-auto rounded-lg border">
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Applicant</TableHead>
          <TableHead>Classes</TableHead>
          <TableHead className="text-right">
            <span className="sr-only">Actions</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.map((g) => (
          <TableRow key={`${g.application.id}-${g.scheduledDate}`}>
            <TableCell className="align-top">
              <div className="flex items-start gap-3">
                <RowPhoto group={g} />
                <div className="grid gap-0.5">
                  {canOpenApplication ? (
                    <Link href={applicationPracticalTests(g.application.id)} className="font-medium underline-offset-4 hover:underline">
                      {g.application.nameWithInitials}
                    </Link>
                  ) : (
                    <span className="font-medium">{g.application.nameWithInitials}</span>
                  )}
                  <span className="flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="font-mono">{g.application.applicationNumber}</span>
                    {g.application.status !== "ACTIVE" && <ApplicationStatusBadge status={g.application.status} />}
                  </span>
                  {showDate && <span className="text-muted-foreground text-xs">{formatCalendarDate(g.scheduledDate)}</span>}
                </div>
              </div>
            </TableCell>
            <TableCell className="align-top">
              <ul className="grid gap-2">
                {g.attempts.map((a) => (
                  <li key={a.id} className="flex items-start gap-2 text-sm">
                    {a.actions.canUpdateDetails ? (
                      <Checkbox
                        className="mt-0.5"
                        aria-label={`Select class ${a.vehicleClassCode} of ${g.application.nameWithInitials}`}
                        checked={selected.has(a.id)}
                        onCheckedChange={(v) => onToggle(a.id, v === true)}
                      />
                    ) : (
                      <span className="w-4" />
                    )}
                    <div className="grid gap-0.5">
                      <span className="flex flex-wrap items-center gap-1.5">
                        <span className="font-medium">{a.vehicleClassCode}</span>
                        <AttemptBadge attempt={a} />
                        {a.status === "SCHEDULED" && a.attendance === "PRESENT" && <Badge variant="outline">Checked in</Badge>}
                        {a.review && <ReviewBadge reason={a.review.reason} />}
                      </span>
                      <span className="text-muted-foreground text-xs">
                        {[
                          a.reportingTime,
                          a.location,
                          a.examinerName && `examiner ${a.examinerName}`,
                          vehicleLabel(a.vehicle, VEHICLE_SOURCE_LABELS),
                          a.resultRecordedBy && `entered by ${a.resultRecordedBy.fullName}`,
                        ]
                          .filter(Boolean)
                          .join(" · ") || "No details yet"}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            </TableCell>
            <TableCell className="text-right align-top">
              <div className="flex flex-wrap justify-end gap-1">
                <GroupCheckIn group={g} />
                <Button
                  size="sm"
                  onClick={() => onOpen({ applicationId: g.application.id, date: g.scheduledDate, name: g.application.nameWithInitials })}
                >
                  Open
                </Button>
              </div>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  </div>
);

/** The working branch's official practical tests: the trial day, follow-ups and lookup. */
export const PracticalTestsView = () => {
  const { hasPermission } = usePermissions();
  const canView = hasPermission(TenantPermission.PRACTICAL_TEST_VIEW);
  const canOpenApplication = hasPermission(TenantPermission.APPLICATIONS_VIEW);
  const { branch } = useActiveBranch();
  const url = useListUrl();
  const { filters, view, mode, update } = url;
  const list = usePracticalTestDay(filters, canView && view === "day");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkOpen, setBulkOpen] = useState(false);
  const [lookupOpen, setLookupOpen] = useState(false);
  const [trial, setTrial] = useState<TrialTarget | null>(null);
  // Only what's still on screen can be updated.
  const visible = new Set(list.data?.items.flatMap((g) => g.attempts.filter((a) => a.actions.canUpdateDetails).map((a) => a.id)) ?? []);
  const chosen = [...selected].filter((id) => visible.has(id));

  if (!canView) return <NoPermissionState message="Ask your school owner or admin for access to practical tests." />;

  return (
    <div className="flex flex-col gap-6">
      <PageSectionHeader
        title="Practical tests"
        description={`Official DMT trials at ${branch?.name ?? "this branch"}. The school records appointments and the DMT's result; it never books or grades.`}
      />
      <div className="flex flex-wrap items-center gap-3">
        <Tabs value={view} onValueChange={(v) => update({ view: v === "day" ? null : v, mode: null })}>
          <TabsList>
            <TabsTrigger value="day">Trial day</TabsTrigger>
            <TabsTrigger value="follow-ups">Follow-ups</TabsTrigger>
          </TabsList>
        </Tabs>
        <Button variant="outline" className="ml-auto" onClick={() => setLookupOpen(true)}>
          <ScanLineIcon />
          Scan / enter number
        </Button>
      </div>

      {view === "follow-ups" ? (
        <PracticalTestFollowUps mode={mode} onModeChange={(m) => update({ mode: m === "OVERDUE" ? null : m })} onOpenTrialDay={setTrial} />
      ) : (
        <>
          <Filters {...url} />
          {list.data && <Metrics metrics={list.data.metrics} />}
          {chosen.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 rounded-md border p-2 text-sm">
              <span>{chosen.length} selected</span>
              <Button size="sm" onClick={() => setBulkOpen(true)} disabled={chosen.length > MAX_BULK_DETAILS}>
                <PencilIcon />
                Update details
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
                Clear selection
              </Button>
              {chosen.length > MAX_BULK_DETAILS && <span className="text-destructive text-xs">At most {MAX_BULK_DETAILS} at a time.</span>}
            </div>
          )}
          {list.isPending ? (
            <div className="grid gap-2" aria-busy="true">
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-48 w-full" />
              <span className="sr-only">Loading practical tests</span>
            </div>
          ) : list.isError ? (
            <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed p-10 text-center">
              <p className="font-medium">Couldn&apos;t load practical tests</p>
              <Button variant="outline" onClick={() => list.refetch()} disabled={list.isFetching}>
                Retry
              </Button>
            </div>
          ) : list.data.items.length === 0 ? (
            <p className="text-muted-foreground rounded-lg border border-dashed p-10 text-center text-sm">
              {url.hasFilters
                ? "No practical tests match these filters."
                : filters.from
                  ? "No practical tests in this range."
                  : `No practical tests on ${formatCalendarDate(filters.date)}.`}
            </p>
          ) : (
            <>
              <DayTable
                items={list.data.items}
                showDate={Boolean(filters.from)}
                selected={selected}
                onToggle={(id, on) =>
                  setSelected((prev) => {
                    const next = new Set(prev);
                    if (on) next.add(id);
                    else next.delete(id);
                    return next;
                  })
                }
                onOpen={setTrial}
                canOpenApplication={canOpenApplication}
              />
              {list.data.truncated && <p className="text-muted-foreground text-xs">Too many to show at once: narrow the filters.</p>}
              <ListPagination
                id="practical-tests"
                page={filters.page}
                pageSize={filters.pageSize}
                total={list.data.total}
                disabled={list.isFetching}
                onPageChange={(p) => update({ page: p === 1 ? null : String(p) })}
                onPageSizeChange={(size) => update({ size: String(size) })}
                pageSizeOptions={PRACTICAL_TEST_PAGE_SIZES}
              />
            </>
          )}
        </>
      )}

      <BulkDetailsDialog
        attemptIds={chosen}
        open={bulkOpen}
        onDone={(saved) => {
          setBulkOpen(false);
          if (saved) setSelected(new Set());
        }}
      />
      <LookupDialog date={filters.from ? url.today : filters.date} open={lookupOpen} onOpenChange={setLookupOpen} />
      <TrialDayDialog target={trial} onOpenChange={(o) => !o && setTrial(null)} />
    </div>
  );
};
