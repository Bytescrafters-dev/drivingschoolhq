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
import {
  useEligibleTrainers,
  useFollowUps,
  useTheorySessions,
} from "@/hooks/theory-training/useTheoryTraining";
import { formatDateTime, todayInColombo } from "@/lib/dates";
import {
  bookedLabel,
  followUpTotal,
  formatSessionTime,
  parseSessionFilters,
  sessionTitle,
} from "@/lib/theory-training";
import { theorySessionDetail } from "@/shared/constants/pageUrls";
import { TenantPermission } from "@/shared/constants/permissions";
import {
  THEORY_LANGUAGE_LABELS,
  THEORY_SESSION_STATUSES,
  THEORY_SESSION_STATUS_LABELS,
  UNASSIGNED_TRAINER,
} from "@/shared/constants/theory-training";
import type { TheorySession } from "@/types/theory-training";
import { FollowUpsView } from "./follow-ups-view";
import { SessionFlags, SessionStatusBadge } from "./session-badges";
import { SessionDialog } from "./session-dialog";

const ANY = "__any__";

const useSessionListUrl = () => {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const filters = parseSessionFilters(
    (k) => searchParams.get(k),
    todayInColombo(),
  );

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
      router.replace(query ? `${pathname}?${query}` : pathname, {
        scroll: false,
      });
    },
    [pathname, router, searchParams],
  );
  const hasFilters = [
    "from",
    "to",
    "status",
    "trainer",
    "overdue",
    "overCapacity",
  ].some((k) => searchParams.has(k));
  const tab: "sessions" | "follow-ups" =
    searchParams.get("tab") === "follow-ups" ? "follow-ups" : "sessions";
  return { filters, update, hasFilters, tab };
};

/** Shared with My sessions. */
export const SessionsTable = ({ items }: { items: TheorySession[] }) => (
  <div className="overflow-x-auto rounded-lg border">
    <Table>
      <TableHeader className="bg-muted">
        <TableRow>
          <TableHead>Session</TableHead>
          <TableHead>When</TableHead>
          <TableHead>Trainer</TableHead>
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
                  href={theorySessionDetail(s.id)}
                  className="font-medium underline-offset-4 hover:underline"
                >
                  {sessionTitle(s)}
                </Link>
                <span className="text-muted-foreground text-xs">
                  {[
                    s.language && THEORY_LANGUAGE_LABELS[s.language],
                    s.location,
                  ]
                    .filter(Boolean)
                    .join(" · ") || "—"}
                </span>
              </div>
            </TableCell>
            <TableCell className="align-top">
              <div className="grid gap-0.5">
                <span className="whitespace-nowrap">
                  {formatSessionTime(s.scheduledStartAt, s.scheduledEndAt)}
                </span>
                {s.actualStartAt && (
                  <span className="text-muted-foreground text-xs">
                    Started {formatDateTime(s.actualStartAt)}
                    {s.actualEndAt &&
                      ` · ended ${formatDateTime(s.actualEndAt)}`}
                  </span>
                )}
              </div>
            </TableCell>
            <TableCell className="align-top">
              {s.trainer ? (
                s.trainer.fullName
              ) : (
                <span className="text-amber-700 dark:text-amber-400">
                  Unassigned
                </span>
              )}
            </TableCell>
            <TableCell className="align-top whitespace-nowrap">
              <div className="grid gap-0.5">
                <span>{bookedLabel(s)}</span>
                {s.counts.pendingFeedback > 0 && (
                  <span className="text-xs text-amber-700 dark:text-amber-400">
                    Feedback pending: {s.counts.pendingFeedback}
                  </span>
                )}
              </div>
            </TableCell>
            <TableCell className="align-top">
              <div className="flex flex-wrap gap-1">
                <SessionStatusBadge status={s.status} />
                <SessionFlags session={s} />
              </div>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  </div>
);

const Filters = ({
  filters,
  update,
  hasFilters,
}: ReturnType<typeof useSessionListUrl>) => {
  const trainers = useEligibleTrainers();
  return (
    <div className="flex flex-wrap items-end gap-3">
      <div className="grid gap-1.5">
        <Label htmlFor="sessions-from" className="text-xs">
          From
        </Label>
        <Input
          id="sessions-from"
          type="date"
          className="w-40"
          value={filters.from ?? ""}
          onChange={(e) => update({ from: e.target.value || "all" })}
        />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="sessions-to" className="text-xs">
          To
        </Label>
        <Input
          id="sessions-to"
          type="date"
          className="w-40"
          value={filters.to ?? ""}
          onChange={(e) => update({ to: e.target.value || null })}
        />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="sessions-status" className="text-xs">
          Status
        </Label>
        <Select
          value={filters.status ?? ANY}
          onValueChange={(v) => update({ status: v === ANY ? null : v })}
        >
          <SelectTrigger id="sessions-status" className="w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ANY}>Any status</SelectItem>
            {THEORY_SESSION_STATUSES.map((s) => (
              <SelectItem key={s} value={s}>
                {THEORY_SESSION_STATUS_LABELS[s]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="sessions-trainer" className="text-xs">
          Trainer
        </Label>
        <Select
          value={filters.trainer ?? ANY}
          onValueChange={(v) => update({ trainer: v === ANY ? null : v })}
        >
          <SelectTrigger id="sessions-trainer" className="w-48">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ANY}>Any trainer</SelectItem>
            <SelectItem value={UNASSIGNED_TRAINER}>Unassigned</SelectItem>
            {(trainers.data ?? []).map((t) => (
              <SelectItem key={t.id} value={t.id}>
                {t.fullName}
              </SelectItem>
            ))}
            {/* A trainer in the URL who's no longer eligible still shows. */}
            {filters.trainer &&
              filters.trainer !== UNASSIGNED_TRAINER &&
              trainers.data &&
              !trainers.data.some((t) => t.id === filters.trainer) && (
                <SelectItem value={filters.trainer}>
                  Selected trainer
                </SelectItem>
              )}
          </SelectContent>
        </Select>
      </div>
      {(
        [
          ["overdue", "Overdue", filters.overdue],
          ["overCapacity", "Over capacity", filters.overCapacity],
        ] as const
      ).map(([key, label, checked]) => (
        <div key={key} className="flex h-9 items-center gap-2">
          <Checkbox
            id={`sessions-${key}`}
            checked={checked}
            onCheckedChange={(on) =>
              update({ [key]: on === true ? "true" : null })
            }
          />
          <Label htmlFor={`sessions-${key}`} className="font-normal">
            {label}
          </Label>
        </div>
      ))}
      {hasFilters && (
        <Button
          variant="ghost"
          size="sm"
          className="h-9"
          onClick={() =>
            update({
              from: null,
              to: null,
              status: null,
              trainer: null,
              overdue: null,
              overCapacity: null,
            })
          }
        >
          <XIcon />
          Clear
        </Button>
      )}
    </div>
  );
};

/** Written test training sessions of the working branch. */
export const SessionsView = () => {
  const { hasPermission, canWrite } = usePermissions();
  const canView = hasPermission(TenantPermission.THEORY_TRAINING_VIEW);
  const canCreate = canWrite(TenantPermission.THEORY_TRAINING_MANAGE);
  const url = useSessionListUrl();
  const { filters, update, tab } = url;
  const list = useTheorySessions(filters, canView && tab === "sessions");
  // Always loaded: the tab shows the total.
  const followUps = useFollowUps(canView);
  const followUpCount = followUpTotal(followUps.data?.counts);
  const { branch } = useActiveBranch();
  const router = useRouter();
  const [creating, setCreating] = useState(false);

  if (!canView) {
    return (
      <NoPermissionState message="Ask your school owner or admin for access to written test training." />
    );
  }

  const createButton = canCreate && (
    <Button onClick={() => setCreating(true)}>
      <CalendarPlusIcon />
      Create session
    </Button>
  );

  return (
    <div className="flex flex-col gap-6">
      <PageSectionHeader
        title={`Written test training — ${branch?.name ?? "this branch"}`}
        description="Theory classes before the official written test."
        actions={createButton}
      />

      <Tabs
        value={tab}
        onValueChange={(v) => update({ tab: v === "follow-ups" ? v : null })}
      >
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
          <FollowUpsView query={followUps} />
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
              <Button
                variant="outline"
                onClick={() => list.refetch()}
                disabled={list.isFetching}
              >
                Retry
              </Button>
            </div>
          ) : list.data.items.length === 0 ? (
            <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed p-10 text-center">
              <p className="font-medium">
                No sessions
                {url.hasFilters ? " match these filters" : " from today on"}
              </p>
              {!url.hasFilters && createButton}
            </div>
          ) : (
            <>
              <SessionsTable items={list.data.items} />
              <ListPagination
                id="theory-sessions"
                page={filters.page}
                pageSize={filters.pageSize}
                total={list.data.total}
                disabled={list.isFetching}
                onPageChange={(page) =>
                  update({ page: page === 1 ? null : String(page) })
                }
                onPageSizeChange={(size) => update({ size: String(size) })}
              />
            </>
          )}
        </TabsContent>
      </Tabs>

      <SessionDialog
        open={canCreate && creating}
        session={null}
        onOpenChange={setCreating}
        onCreated={(s) => router.push(theorySessionDetail(s.id))}
      />
    </div>
  );
};
