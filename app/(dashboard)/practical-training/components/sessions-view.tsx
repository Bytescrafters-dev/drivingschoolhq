"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { CalendarPlusIcon, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ListPagination } from "@/components/common/list-pagination";
import { NoPermissionState } from "@/components/common/no-permission-state";
import { PageSectionHeader } from "@/components/common/page-section-header";
import { useActiveBranch } from "@/components/branches/active-branch-provider";
import { usePermissions } from "@/hooks/auth/usePermissions";
import { useVehicleClasses } from "@/hooks/branches/useVehicleClasses";
import { useInstructors } from "@/hooks/instructors/useInstructors";
import { usePracticalFollowUps, usePracticalSessions } from "@/hooks/practical-training/usePracticalTraining";
import { useVehicles } from "@/hooks/vehicles/useVehicles";
import { formatDateTime, todayInColombo } from "@/lib/dates";
import {
  isCurrentAcceptance,
  parsePracticalFilters,
  PRACTICAL_PAGE_SIZES,
  practicalBookedLabel,
  practicalFollowUpTotal,
} from "@/lib/practical-training";
import { formatSessionTime } from "@/lib/theory-training";
import { practicalSessionDetail } from "@/shared/constants/pageUrls";
import { TenantPermission } from "@/shared/constants/permissions";
import {
  ASSIGNMENT_LABELS,
  ASSIGNMENT_STATUSES,
  PRACTICAL_SESSION_STATUSES,
  PRACTICAL_STATUS_LABELS,
  UNASSIGNED,
} from "@/shared/constants/practical-training";
import type { PracticalSession } from "@/types/practical-training";
import { PracticalFollowUpsView } from "./follow-ups-view";
import { AssignmentBadge, SessionFlags, SessionLabelBadge } from "./session-badges";
import { PracticalSessionDialog } from "./session-dialog";

const ANY = "__any__";
const FILTER_KEYS = ["from", "to", "status", "class", "vehicle", "instructor", "assignment", "overdue", "bookable"];

const usePracticalListUrl = () => {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const filters = parsePracticalFilters((k) => searchParams.get(k), todayInColombo());

  /** Sets params; changing a filter (not the page) resets to page 1. */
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
  const hasFilters = FILTER_KEYS.some((k) => searchParams.has(k));
  const tab: "sessions" | "follow-ups" = searchParams.get("tab") === "follow-ups" ? "follow-ups" : "sessions";
  return { filters, update, hasFilters, tab };
};

const InstructorCell = ({ session: s }: { session: PracticalSession }) =>
  s.assignment ? (
    <div className="grid gap-1">
      <span>{s.assignment.instructor.fullName}</span>
      {s.status === "SCHEDULED" && (
        <span>
          <AssignmentBadge
            status={s.assignment.status}
            stale={s.assignment.status === "ACCEPTED" && !isCurrentAcceptance(s)}
          />
        </span>
      )}
    </div>
  ) : (
    <span className="text-amber-700 dark:text-amber-400">Not assigned</span>
  );

/** Shared with My sessions. */
export const PracticalSessionsTable = ({ items, showInstructor = true }: { items: PracticalSession[]; showInstructor?: boolean }) => (
  <div className="overflow-x-auto rounded-lg border">
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>When</TableHead>
          <TableHead>Class</TableHead>
          <TableHead>Vehicle</TableHead>
          {showInstructor && <TableHead>Instructor</TableHead>}
          <TableHead>Booked</TableHead>
          <TableHead>Status</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.map((s) => (
          <TableRow key={s.id}>
            <TableCell className="align-top">
              <div className="grid gap-0.5">
                <Link
                  href={practicalSessionDetail(s.id)}
                  className="font-medium whitespace-nowrap underline-offset-4 hover:underline"
                >
                  {formatSessionTime(s.scheduledStartAt, s.scheduledEndAt)}
                </Link>
                <span className="text-muted-foreground text-xs">
                  {s.actualStartAt
                    ? `Started ${formatDateTime(s.actualStartAt)}${s.actualEndAt ? ` · ended ${formatDateTime(s.actualEndAt)}` : ""}`
                    : (s.location ?? s.branch.name)}
                </span>
              </div>
            </TableCell>
            <TableCell className="align-top">{s.vehicleClass.code}</TableCell>
            <TableCell className="align-top">
              {s.vehicle ? (
                <div className="grid gap-0.5">
                  <span className="font-mono text-sm">{s.vehicle.registrationNumber}</span>
                  <span className="text-muted-foreground text-xs">
                    {[s.vehicle.make, s.vehicle.model].filter(Boolean).join(" ")}
                  </span>
                </div>
              ) : (
                <span className="text-amber-700 dark:text-amber-400">Not assigned</span>
              )}
            </TableCell>
            {showInstructor && (
              <TableCell className="align-top">
                <InstructorCell session={s} />
              </TableCell>
            )}
            <TableCell className="align-top whitespace-nowrap">
              <div className="grid gap-0.5">
                <span>{practicalBookedLabel(s)}</span>
                {s.counts.pendingFeedback > 0 && (
                  <span className="text-xs text-amber-700 dark:text-amber-400">
                    To assess: {s.counts.pendingFeedback}
                  </span>
                )}
              </div>
            </TableCell>
            <TableCell className="align-top">
              <div className="flex flex-wrap gap-1">
                <SessionLabelBadge label={s.label} />
                <SessionFlags session={s} />
              </div>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  </div>
);

const SelectFilter = ({
  id,
  label,
  value,
  onChange,
  anyLabel,
  options,
  width = "w-44",
}: {
  id: string;
  label: string;
  value: string | null;
  onChange: (value: string | null) => void;
  anyLabel: string;
  options: { value: string; label: string }[];
  width?: string;
}) => (
  <div className="grid gap-1.5">
    <Label htmlFor={id} className="text-xs">
      {label}
    </Label>
    <Select value={value ?? ANY} onValueChange={(v) => onChange(v === ANY ? null : v)}>
      <SelectTrigger id={id} className={width}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ANY}>{anyLabel}</SelectItem>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
        {/* A value in the URL that's not listed any more still shows. */}
        {value && !options.some((o) => o.value === value) && <SelectItem value={value}>Selected</SelectItem>}
      </SelectContent>
    </Select>
  </div>
);

const Filters = ({ filters, update, hasFilters }: ReturnType<typeof usePracticalListUrl>) => {
  const { hasPermission } = usePermissions();
  const classes = useVehicleClasses();
  const instructors = useInstructors("ACTIVE", hasPermission(TenantPermission.INSTRUCTORS_VIEW));
  const vehicles = useVehicles(
    { status: null, holding: null, vehicleClass: filters.vehicleClassCode, search: "", page: 1, pageSize: 100 },
    hasPermission(TenantPermission.VEHICLES_VIEW),
  );
  return (
    <div className="flex flex-wrap items-end gap-3">
      {(["from", "to"] as const).map((key) => (
        <div key={key} className="grid gap-1.5">
          <Label htmlFor={`ps-filter-${key}`} className="text-xs">
            {key === "from" ? "From" : "To"}
          </Label>
          <Input
            id={`ps-filter-${key}`}
            type="date"
            className="w-40"
            value={filters[key] ?? ""}
            onChange={(e) => update({ [key]: e.target.value || (key === "from" ? "all" : null) })}
          />
        </div>
      ))}
      <SelectFilter
        id="ps-filter-status"
        label="Status"
        value={filters.status}
        onChange={(v) => update({ status: v })}
        anyLabel="Any status"
        options={PRACTICAL_SESSION_STATUSES.map((s) => ({ value: s, label: PRACTICAL_STATUS_LABELS[s] }))}
        width="w-36"
      />
      <SelectFilter
        id="ps-filter-class"
        label="Class"
        value={filters.vehicleClassCode}
        onChange={(v) => update({ class: v, vehicle: null })}
        anyLabel="Any class"
        options={(classes.data ?? []).map((c) => ({ value: c.code, label: c.code }))}
        width="w-28"
      />
      {vehicles.data && (
        <SelectFilter
          id="ps-filter-vehicle"
          label="Vehicle"
          value={filters.vehicleId}
          onChange={(v) => update({ vehicle: v })}
          anyLabel="Any vehicle"
          options={vehicles.data.items.map((v) => ({ value: v.id, label: v.registrationNumber }))}
        />
      )}
      {instructors.data && (
        <SelectFilter
          id="ps-filter-instructor"
          label="Instructor"
          value={filters.instructorProfileId}
          onChange={(v) => update({ instructor: v })}
          anyLabel="Any instructor"
          options={instructors.data
            .filter((i) => i.profile)
            .map((i) => ({ value: i.profile!.id, label: i.user.fullName }))}
        />
      )}
      <SelectFilter
        id="ps-filter-assignment"
        label="Instructor's answer"
        value={filters.assignment}
        onChange={(v) => update({ assignment: v })}
        anyLabel="Any"
        options={[
          { value: UNASSIGNED, label: "Not assigned" },
          ...ASSIGNMENT_STATUSES.map((s) => ({ value: s, label: ASSIGNMENT_LABELS[s] })),
        ]}
      />
      {(
        [
          ["overdue", "Overdue", filters.overdue],
          ["bookable", "Open for booking", filters.bookable],
        ] as const
      ).map(([key, label, checked]) => (
        <div key={key} className="flex h-9 items-center gap-2">
          <Checkbox
            id={`ps-filter-${key}`}
            checked={checked}
            onCheckedChange={(on) => update({ [key]: on === true ? "true" : null })}
          />
          <Label htmlFor={`ps-filter-${key}`} className="font-normal">
            {label}
          </Label>
        </div>
      ))}
      {hasFilters && (
        <Button
          variant="ghost"
          size="sm"
          className="h-9"
          onClick={() => update(Object.fromEntries(FILTER_KEYS.map((k) => [k, null])))}
        >
          <XIcon />
          Clear
        </Button>
      )}
    </div>
  );
};

/** Practical training sessions of the working branch, and its follow-ups. */
export const PracticalSessionsView = () => {
  const { hasPermission, canWrite } = usePermissions();
  const canView = hasPermission(TenantPermission.PRACTICAL_TRAINING_VIEW);
  const canCreate = canWrite(TenantPermission.PRACTICAL_TRAINING_MANAGE);
  const url = usePracticalListUrl();
  const { filters, update, tab } = url;
  const list = usePracticalSessions(filters, canView && tab === "sessions");
  // Always loaded: the tab shows the total.
  const followUps = usePracticalFollowUps(canView);
  const followUpCount = practicalFollowUpTotal(followUps.data?.counts);
  const { branch } = useActiveBranch();
  const router = useRouter();
  const [creating, setCreating] = useState(false);

  if (!canView) {
    return <NoPermissionState message="Ask your school owner or admin for access to practical training." />;
  }

  const createButton = canCreate && (
    <Button onClick={() => setCreating(true)}>
      <CalendarPlusIcon />
      Plan session
    </Button>
  );

  return (
    <div className="flex flex-col gap-6">
      <PageSectionHeader
        title={`Practical training — ${branch?.name ?? "this branch"}`}
        description="Driving sessions: one class, one vehicle and one instructor. Only the instructor's assessment completes a class."
        actions={createButton}
      />

      <Tabs value={tab} onValueChange={(v) => update({ tab: v === "follow-ups" ? v : null })}>
        <TabsList>
          <TabsTrigger value="sessions">Sessions</TabsTrigger>
          <TabsTrigger value="follow-ups">
            Follow-ups
            {followUpCount > 0 && (
              <span className="bg-primary text-primary-foreground ml-1 rounded-full px-1.5 text-xs tabular-nums">
                {followUpCount}
              </span>
            )}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="follow-ups" className="mt-4">
          <PracticalFollowUpsView query={followUps} />
        </TabsContent>
        <TabsContent value="sessions" className="mt-4 flex flex-col gap-6">
          <Filters {...url} />

          {list.isPending ? (
            <div className="grid gap-2" aria-busy="true">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-48 w-full" />
              <span className="sr-only">Loading sessions</span>
            </div>
          ) : list.isError ? (
            <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed p-10 text-center">
              <p className="font-medium">Couldn&apos;t load the sessions</p>
              <Button variant="outline" onClick={() => list.refetch()} disabled={list.isFetching}>
                Retry
              </Button>
            </div>
          ) : list.data.items.length === 0 ? (
            <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed p-10 text-center">
              <p className="font-medium">No sessions{url.hasFilters ? " match these filters" : " from today on"}</p>
              {!url.hasFilters && createButton}
            </div>
          ) : (
            <>
              <PracticalSessionsTable items={list.data.items} />
              <ListPagination
                id="practical-sessions"
                page={filters.page}
                pageSize={filters.pageSize}
                total={list.data.total}
                disabled={list.isFetching}
                onPageChange={(page) => update({ page: page === 1 ? null : String(page) })}
                onPageSizeChange={(size) => update({ size: String(size) })}
                pageSizeOptions={PRACTICAL_PAGE_SIZES}
              />
            </>
          )}
        </TabsContent>
      </Tabs>

      <PracticalSessionDialog
        open={canCreate && creating}
        session={null}
        onOpenChange={setCreating}
        onCreated={(s) => router.push(practicalSessionDetail(s.id))}
      />
    </div>
  );
};
