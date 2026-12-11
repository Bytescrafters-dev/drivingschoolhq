"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useActiveBranch } from "@/components/branches/active-branch-provider";
import {
  fetchApplicationWrittenTests,
  fetchExamReadiness,
  fetchWrittenTestAttempt,
  fetchWrittenTests,
} from "@/lib/api/written-tests";
import { isValidCalendarDate } from "@/lib/dates";
import { queryKeys } from "@/shared/constants/query-keys";
import type { WrittenTestFilters } from "@/types/written-test";

/** The page size commands return their overview with (kept in sync with the cache). */
export const WRITTEN_TEST_HISTORY_PAGE_SIZE = 20;

/** Open applications of the working branch, by queue. */
export const useWrittenTests = (filters: WrittenTestFilters, enabled = true) => {
  const { branchId, isReady } = useActiveBranch();
  return useQuery({
    queryKey: queryKeys.writtenTests.list(branchId ?? "", filters),
    queryFn: () => fetchWrittenTests(branchId as string, filters),
    enabled: enabled && isReady && Boolean(branchId),
    placeholderData: keepPreviousData,
  });
};

/** Summary, capabilities and paged history of one application (WRITTEN_TEST_VIEW). */
export const useApplicationWrittenTests = (applicationId: string, page: number, enabled: boolean) =>
  useQuery({
    queryKey: queryKeys.applications.writtenTests(applicationId, page),
    queryFn: () => fetchApplicationWrittenTests(applicationId, page, WRITTEN_TEST_HISTORY_PAGE_SIZE),
    enabled,
    placeholderData: keepPreviousData,
  });

/** One appointment (e.g. recording an outcome from the list). */
export const useWrittenTestAttempt = (attemptId: string | null) =>
  useQuery({
    queryKey: queryKeys.writtenTests.attempt(attemptId ?? ""),
    queryFn: () => fetchWrittenTestAttempt(attemptId as string),
    enabled: Boolean(attemptId),
    staleTime: 0,
  });

/** Readiness for a proposed date; always fresh (it's reviewed before submitting). */
export const useExamReadiness = (applicationId: string, date: string, enabled: boolean) =>
  useQuery({
    queryKey: queryKeys.applications.examReadiness(applicationId, date),
    queryFn: () => fetchExamReadiness(applicationId, date),
    enabled: enabled && isValidCalendarDate(date),
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
