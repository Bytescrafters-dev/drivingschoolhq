"use client";

import { keepPreviousData, useQueries, useQuery } from "@tanstack/react-query";
import { useActiveBranch } from "@/components/branches/active-branch-provider";
import {
  fetchApplicationPracticalTests,
  fetchPracticalTestAttempt,
  fetchPracticalTestDay,
  fetchPracticalTestFollowUps,
  fetchPracticalTestReadiness,
  fetchTrialDay,
} from "@/lib/api/practical-tests";
import { isValidCalendarDate } from "@/lib/dates";
import { queryKeys } from "@/shared/constants/query-keys";
import type { FollowUpMode, PracticalTestFilters } from "@/types/practical-test";

/** The page size commands return their overview with (stored in the cache as is). */
export const PRACTICAL_TEST_COMMAND_PAGE_SIZE = 20;
/** The Stages item filters history by class, so it asks for the backend's largest page. */
export const PRACTICAL_TEST_STAGE_PAGE_SIZE = 100;
export const FOLLOW_UP_PAGE_SIZE = 20;

/** Summary, classes, capabilities and paged history of one application (VIEW). */
export const useApplicationPracticalTests = (
  applicationId: string,
  page: number,
  enabled: boolean,
  pageSize = PRACTICAL_TEST_STAGE_PAGE_SIZE,
) =>
  useQuery({
    queryKey: queryKeys.applications.practicalTests(applicationId, page, pageSize),
    queryFn: () => fetchApplicationPracticalTests(applicationId, page, pageSize),
    enabled,
    placeholderData: keepPreviousData,
  });

/** Readiness for a proposed date; always fresh (reviewed before scheduling). */
export const usePracticalTestReadiness = (applicationId: string, date: string, enabled: boolean) =>
  useQuery({
    queryKey: queryKeys.applications.practicalTestReadiness(applicationId, date),
    queryFn: () => fetchPracticalTestReadiness(applicationId, date),
    enabled: enabled && isValidCalendarDate(date),
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });

/** Readiness on several dates (e.g. different dates per class), by date. */
export const usePracticalTestReadinessOn = (applicationId: string, dates: string[]) => {
  const valid = [...new Set(dates)].filter(isValidCalendarDate);
  const results = useQueries({
    queries: valid.map((date) => ({
      queryKey: queryKeys.applications.practicalTestReadiness(applicationId, date),
      queryFn: () => fetchPracticalTestReadiness(applicationId, date),
      staleTime: 0,
      gcTime: 0,
      refetchOnWindowFocus: false,
    })),
  });
  return new Map(valid.map((date, i) => [date, results[i]]));
};

/** The working branch's appointments for a day or range. */
export const usePracticalTestDay = (filters: PracticalTestFilters, enabled = true) => {
  const { branchId, isReady } = useActiveBranch();
  return useQuery({
    queryKey: queryKeys.practicalTests.day(branchId ?? "", filters),
    queryFn: () => fetchPracticalTestDay(branchId as string, filters),
    enabled: enabled && isReady && Boolean(branchId),
    placeholderData: keepPreviousData,
  });
};

export const usePracticalTestFollowUps = (mode: FollowUpMode, page: number, enabled = true) => {
  const { branchId, isReady } = useActiveBranch();
  return useQuery({
    queryKey: queryKeys.practicalTests.followUps(branchId ?? "", mode, page),
    queryFn: () => fetchPracticalTestFollowUps(branchId as string, mode, page, FOLLOW_UP_PAGE_SIZE),
    enabled: enabled && isReady && Boolean(branchId),
    placeholderData: keepPreviousData,
  });
};

/** One attempt with its events (e.g. before correcting). */
export const usePracticalTestAttempt = (attemptId: string | null) =>
  useQuery({
    queryKey: queryKeys.practicalTests.attempt(attemptId ?? ""),
    queryFn: () => fetchPracticalTestAttempt(attemptId as string),
    enabled: Boolean(attemptId),
    staleTime: 0,
  });

/**
 * The trial-day card from a list row. It carries a signed photo link, so it's
 * refetched on each opening and not kept.
 */
export const useTrialDay = (applicationId: string | null, date: string) =>
  useQuery({
    queryKey: queryKeys.practicalTests.trialDay(applicationId ?? "", date),
    queryFn: () => fetchTrialDay(applicationId as string, date),
    enabled: Boolean(applicationId) && isValidCalendarDate(date),
    staleTime: 0,
    gcTime: 60_000,
  });
