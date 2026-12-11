import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useActiveBranch } from "@/components/branches/active-branch-provider";
import { ApiError } from "@/lib/api/client";
import {
  fetchMySessions,
  fetchEligibleApplications,
  fetchFollowUps,
  fetchEligibleTrainers,
  fetchTheorySession,
  fetchTheorySessions,
} from "@/lib/api/theory-training";
import { queryKeys } from "@/shared/constants/query-keys";
import type { MySessionsScope, TheorySessionFilters } from "@/types/theory-training";

const noRetryOn4xx = (failureCount: number, error: unknown) =>
  !(error instanceof ApiError && error.status < 500) && failureCount < 1;

/** Sessions of the tab's working branch (or `forBranchId`, e.g. a session's own branch). */
export const useTheorySessions = (filters: TheorySessionFilters, enabled = true, forBranchId?: string) => {
  const { branchId: activeBranchId, isReady } = useActiveBranch();
  const branchId = forBranchId ?? activeBranchId;
  return useQuery({
    queryKey: queryKeys.theory.sessions(branchId ?? "", filters),
    queryFn: () => fetchTheorySessions(branchId as string, filters),
    enabled: enabled && Boolean(branchId) && (Boolean(forBranchId) || isReady),
    placeholderData: keepPreviousData,
  });
};

/** One session with its roster and capabilities (instructors: own sessions only). */
export const useTheorySession = (id: string) =>
  useQuery({
    queryKey: queryKeys.theory.session(id),
    queryFn: () => fetchTheorySession(id),
    retry: noRetryOn4xx,
  });

/**
 * Trainer dropdown for a branch (default: the working branch; a session's
 * own branch when changing its trainer). Fresh each time (staff can change).
 */
export const useEligibleTrainers = (enabled = true, forBranchId?: string) => {
  const { branchId: activeBranchId, isReady } = useActiveBranch();
  const branchId = forBranchId ?? activeBranchId;
  return useQuery({
    queryKey: queryKeys.theory.trainers(branchId ?? ""),
    queryFn: () => fetchEligibleTrainers(branchId as string),
    select: (data) => data.items,
    enabled: enabled && Boolean(branchId) && (Boolean(forBranchId) || isReady),
    staleTime: 0,
  });
};

/** Open applications that can be booked into the session (search: number or name). */
export const useEligibleApplications = (sessionId: string, search: string, enabled: boolean) =>
  useQuery({
    queryKey: queryKeys.theory.eligibleApplications(sessionId, search.trim()),
    queryFn: () => fetchEligibleApplications(sessionId, search),
    select: (data) => data.items,
    enabled,
    staleTime: 0,
    placeholderData: keepPreviousData,
  });

/** Follow-ups of the working branch. */
export const useFollowUps = (enabled = true) => {
  const { branchId, isReady } = useActiveBranch();
  return useQuery({
    queryKey: queryKeys.theory.followUps(branchId ?? ""),
    queryFn: () => fetchFollowUps(branchId as string),
    enabled: enabled && isReady,
  });
};

/** Sessions assigned to the signed-in user. */
export const useMySessions = (scope: MySessionsScope, page: number, pageSize: number, enabled = true) =>
  useQuery({
    queryKey: queryKeys.theory.mySessions(scope, page, pageSize),
    queryFn: () => fetchMySessions(scope, page, pageSize),
    enabled,
    placeholderData: keepPreviousData,
  });
