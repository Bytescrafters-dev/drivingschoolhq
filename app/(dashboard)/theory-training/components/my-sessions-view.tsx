"use client";

import { useCallback } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ListPagination } from "@/components/common/list-pagination";
import { NoPermissionState } from "@/components/common/no-permission-state";
import { PageSectionHeader } from "@/components/common/page-section-header";
import { usePermissions } from "@/hooks/auth/usePermissions";
import { useMySessions } from "@/hooks/theory-training/useTheoryTraining";
import { MY_SESSION_SCOPES, parseMySessionsUrl } from "@/lib/theory-training";
import { TenantPermission } from "@/shared/constants/permissions";
import type { MySessionsScope } from "@/types/theory-training";
import { SessionsTable } from "./sessions-view";

const SCOPE_LABELS: Record<MySessionsScope, string> = {
  today: "Today",
  upcoming: "Upcoming",
  ongoing: "Ongoing",
  history: "History",
  all: "All",
};

const EMPTY: Record<MySessionsScope, string> = {
  today: "No sessions for you today.",
  upcoming: "No upcoming sessions assigned to you.",
  ongoing: "None of your sessions are running.",
  history: "No past sessions yet.",
  all: "No sessions are assigned to you.",
};

/** Sessions assigned to the signed-in trainer. */
export const MySessionsView = () => {
  const { hasPermission } = usePermissions();
  const canTrain = hasPermission(TenantPermission.THEORY_TRAINING_TRAIN);
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { scope, page, pageSize } = parseMySessionsUrl((k) => searchParams.get(k));
  const list = useMySessions(scope, page, pageSize, canTrain);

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

  if (!canTrain) {
    return <NoPermissionState message="Only staff who can train written test classes have sessions here." />;
  }

  return (
    <div className="flex flex-col gap-6">
      <PageSectionHeader
        title="My written test sessions"
        description="Sessions assigned to you. Only you can start and complete them."
      />
      <Tabs value={scope} onValueChange={(v) => update({ scope: v === "today" ? null : v })}>
        <TabsList className="h-auto flex-wrap">
          {MY_SESSION_SCOPES.map((s) => (
            <TabsTrigger key={s} value={s}>
              {SCOPE_LABELS[s]}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {list.isPending ? (
        <div className="grid gap-2" aria-busy="true">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-48 w-full" />
          <span className="sr-only">Loading your sessions</span>
        </div>
      ) : list.isError ? (
        <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed p-10 text-center">
          <p className="font-medium">Couldn&apos;t load your sessions</p>
          <Button variant="outline" onClick={() => list.refetch()} disabled={list.isFetching}>
            Retry
          </Button>
        </div>
      ) : list.data.items.length === 0 ? (
        <p className="text-muted-foreground rounded-lg border border-dashed p-10 text-center text-sm">
          {EMPTY[scope]}
        </p>
      ) : (
        <>
          <SessionsTable items={list.data.items} />
          <ListPagination
            id="my-theory-sessions"
            page={page}
            pageSize={pageSize}
            total={list.data.total}
            disabled={list.isFetching}
            onPageChange={(p) => update({ page: p === 1 ? null : String(p) })}
            onPageSizeChange={(size) => update({ size: String(size) })}
          />
        </>
      )}
    </div>
  );
};
