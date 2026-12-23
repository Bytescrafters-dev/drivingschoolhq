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
import { useMyPracticalSessions } from "@/hooks/practical-training/usePracticalTraining";
import { parseMyPracticalUrl, PRACTICAL_PAGE_SIZES } from "@/lib/practical-training";
import { TenantPermission } from "@/shared/constants/permissions";
import { PRACTICAL_SCOPE_LABELS, PRACTICAL_SCOPES } from "@/shared/constants/practical-training";
import type { PracticalMyScope } from "@/types/practical-training";
import { PracticalSessionsTable } from "./sessions-view";

const EMPTY: Record<PracticalMyScope, string> = {
  today: "No sessions for you today.",
  awaiting: "Nothing waiting for your answer.",
  upcoming: "No upcoming sessions assigned to you.",
  ongoing: "None of your sessions are running.",
  history: "No past sessions yet.",
  all: "No sessions are assigned to you.",
};

/** Practical sessions currently assigned to the signed-in instructor. */
export const MyPracticalSessionsView = () => {
  const { hasPermission } = usePermissions();
  const canTrain = hasPermission(TenantPermission.PRACTICAL_TRAINING_TRAIN);
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { scope, page, pageSize } = parseMyPracticalUrl((k) => searchParams.get(k));
  const list = useMyPracticalSessions(scope, page, pageSize, canTrain);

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
    return <NoPermissionState message="Only instructors have practical sessions here." />;
  }

  return (
    <div className="flex flex-col gap-6">
      <PageSectionHeader
        title="My practical sessions"
        description="Sessions offered to you. Accept them, then start, run the driving and assess. Only you can."
      />
      <Tabs value={scope} onValueChange={(v) => update({ scope: v === "today" ? null : v })}>
        {/* One line on every width: compact on phones, normal from sm up; scrolls as a last resort. */}
        <TabsList className="w-full max-w-full justify-start overflow-x-auto sm:w-fit">
          {PRACTICAL_SCOPES.map((s) => (
            <TabsTrigger key={s} value={s} className="px-1.5 text-xs sm:px-2 sm:text-sm">
              {PRACTICAL_SCOPE_LABELS[s]}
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
        <p className="text-muted-foreground rounded-lg border border-dashed p-10 text-center text-sm">{EMPTY[scope]}</p>
      ) : (
        <>
          <PracticalSessionsTable items={list.data.items} showInstructor={false} />
          <ListPagination
            id="my-practical-sessions"
            page={page}
            pageSize={pageSize}
            total={list.data.total}
            disabled={list.isFetching}
            onPageChange={(p) => update({ page: p === 1 ? null : String(p) })}
            onPageSizeChange={(size) => update({ size: String(size) })}
            pageSizeOptions={PRACTICAL_PAGE_SIZES}
          />
        </>
      )}
    </div>
  );
};
