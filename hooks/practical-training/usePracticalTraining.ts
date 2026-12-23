import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useActiveBranch } from "@/components/branches/active-branch-provider";
import { ApiError } from "@/lib/api/client";
import {
  fetchApplicationPractical,
  fetchEligibleInstructors,
  fetchEligibleVehicles,
  fetchMyPracticalSessions,
  fetchPracticalAvailableSessions,
  fetchPracticalClassHistory,
  fetchPracticalEligibleApplications,
  fetchPracticalFollowUps,
  fetchPracticalSession,
  fetchPracticalSessions,
  fetchRosterReadiness,
} from "@/lib/api/practical-training";
import { queryKeys } from "@/shared/constants/query-keys";
import type { PracticalMyScope, PracticalSessionFilters, ResourceQuery } from "@/types/practical-training";

const noRetryOn4xx = (failureCount: number, error: unknown) =>
  !(error instanceof ApiError && error.status < 500) && failureCount < 1;

/** The working branch, or `forBranchId` (a session's own branch). */
const useBranch = (forBranchId?: string) => {
  const { branchId: activeBranchId, isReady } = useActiveBranch();
  const branchId = forBranchId ?? activeBranchId;
  return { branchId, ready: Boolean(branchId) && (Boolean(forBranchId) || isReady) };
};

/** Sessions of the working branch (or `forBranchId`, e.g. a session's own branch). */
export const usePracticalSessions = (filters: PracticalSessionFilters, enabled = true, forBranchId?: string) => {
  const { branchId, ready } = useBranch(forBranchId);
  return useQuery({
    queryKey: queryKeys.practical.sessions(branchId ?? "", filters),
    queryFn: () => fetchPracticalSessions(branchId as string, filters),
    enabled: enabled && ready,
    placeholderData: keepPreviousData,
  });
};

/** One session with its roster, offers and capabilities (instructors: their own only). */
export const usePracticalSession = (id: string) =>
  useQuery({
    queryKey: queryKeys.practical.session(id),
    queryFn: () => fetchPracticalSession(id),
    retry: noRetryOn4xx,
  });

/** Live driving conditions per booked person (always fresh). */
export const useRosterReadiness = (sessionId: string, enabled: boolean) =>
  useQuery({
    queryKey: queryKeys.practical.readiness(sessionId),
    queryFn: () => fetchRosterReadiness(sessionId),
    select: (data) => new Map(data.items.map((i) => [i.participantId, i.drivingReadiness])),
    enabled,
    staleTime: 0,
    retry: noRetryOn4xx,
  });

/** Vehicles for a class and time, with why each can't be used (always fresh). */
export const useEligibleVehicles = (query: ResourceQuery | null, forBranchId?: string) => {
  const { branchId, ready } = useBranch(forBranchId);
  return useQuery({
    queryKey: queryKeys.practical.eligibleVehicles(branchId ?? "", query ?? { vehicleClassCode: "", startAt: "", endAt: "" }),
    queryFn: () => fetchEligibleVehicles(branchId as string, query as ResourceQuery),
    select: (data) => data.items,
    enabled: ready && query !== null,
    staleTime: 0,
  });
};

/** Instructors for a class and time, with blockers and overlap warnings (always fresh). */
export const useEligibleInstructors = (query: ResourceQuery | null, forBranchId?: string) => {
  const { branchId, ready } = useBranch(forBranchId);
  return useQuery({
    queryKey: queryKeys.practical.eligibleInstructors(
      branchId ?? "",
      query ?? { vehicleClassCode: "", startAt: "", endAt: "" },
    ),
    queryFn: () => fetchEligibleInstructors(branchId as string, query as ResourceQuery),
    select: (data) => data.items,
    enabled: ready && query !== null,
    staleTime: 0,
  });
};

/** Open applications of the session's branch and class (search: number or name). */
export const usePracticalEligibleApplications = (sessionId: string, search: string, enabled: boolean) =>
  useQuery({
    queryKey: queryKeys.practical.eligibleApplications(sessionId, search.trim()),
    queryFn: () => fetchPracticalEligibleApplications(sessionId, search),
    select: (data) => data.items,
    enabled,
    staleTime: 0,
    placeholderData: keepPreviousData,
  });

/** Follow-ups of the working branch. */
export const usePracticalFollowUps = (enabled = true) => {
  const { branchId, ready } = useBranch();
  return useQuery({
    queryKey: queryKeys.practical.followUps(branchId ?? ""),
    queryFn: () => fetchPracticalFollowUps(branchId as string),
    enabled: enabled && ready,
  });
};

/** Sessions currently assigned to the signed-in instructor. */
export const useMyPracticalSessions = (scope: PracticalMyScope, page: number, pageSize: number, enabled = true) =>
  useQuery({
    queryKey: queryKeys.practical.mySessions(scope, page, pageSize),
    queryFn: () => fetchMyPracticalSessions(scope, page, pageSize),
    enabled,
    placeholderData: keepPreviousData,
  });

// ── Application stage ──────────────────────────────────────────────────────

export const PRACTICAL_HISTORY_PAGE_SIZE = 10;

/** Per-class progress, readiness and capabilities (PRACTICAL_TRAINING_VIEW). */
export const useApplicationPractical = (applicationId: string, enabled: boolean) =>
  useQuery({
    queryKey: queryKeys.applications.practical(applicationId),
    queryFn: () => fetchApplicationPractical(applicationId),
    enabled,
  });

export const usePracticalClassHistory = (applicationId: string, classId: string, page: number, enabled: boolean) =>
  useQuery({
    queryKey: queryKeys.applications.practicalHistory(applicationId, classId, page),
    queryFn: () => fetchPracticalClassHistory(applicationId, classId, page, PRACTICAL_HISTORY_PAGE_SIZE),
    enabled,
    placeholderData: keepPreviousData,
  });

/** Bookable sessions for the class (always fresh: counts change). */
export const usePracticalAvailableSessions = (applicationId: string, classId: string, enabled: boolean) =>
  useQuery({
    queryKey: queryKeys.applications.practicalAvailable(applicationId, classId),
    queryFn: () => fetchPracticalAvailableSessions(applicationId, classId),
    enabled,
    staleTime: 0,
  });
