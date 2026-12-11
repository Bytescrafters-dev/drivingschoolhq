"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ApiError } from "@/lib/api/client";
import { getApiErrorCode } from "@/lib/api/error-messages";
import {
  fetchApplicationTheory,
  fetchAvailableSessions,
  reopenTheory,
  scheduleTheory,
} from "@/lib/api/theory-training";
import { queryKeys } from "@/shared/constants/query-keys";
import type { ScheduleTheoryInput } from "@/types/theory-training";

export const THEORY_HISTORY_PAGE_SIZE = 10;

/** Summary, capabilities and paged history (THEORY_TRAINING_VIEW). */
export const useApplicationTheory = (applicationId: string, page: number, enabled: boolean) =>
  useQuery({
    queryKey: queryKeys.applications.theory(applicationId, page),
    queryFn: () => fetchApplicationTheory(applicationId, page, THEORY_HISTORY_PAGE_SIZE),
    enabled,
    placeholderData: keepPreviousData,
  });

/** Upcoming sessions of the application's branch (always fresh: counts change). */
export const useAvailableSessions = (applicationId: string, enabled: boolean) =>
  useQuery({
    queryKey: queryKeys.applications.availableSessions(applicationId),
    queryFn: () => fetchAvailableSessions(applicationId),
    select: (data) => data.items,
    enabled,
    staleTime: 0,
  });

/** The stage, its history, the sessions and the follow-ups changed elsewhere. */
const STALE_CODES = new Set([
  "SESSION_NOT_SCHEDULED",
  "SESSION_OVERDUE",
  "THEORY_SESSION_NOT_FOUND",
  "DUPLICATE_ENROLMENT",
  "APPLICATION_NOT_OPEN",
  "THEORY_TRAINING_ALREADY_COMPLETED",
  "THEORY_TRAINING_NOT_COMPLETED",
  "THEORY_TRAINING_NOT_APPLICABLE",
  "BRANCH_CLOSED",
]);

const useTheoryStageMutation = <TInput>(fn: (input: TInput) => Promise<unknown>) => {
  const queryClient = useQueryClient();
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.theory.all });
    return queryClient.invalidateQueries({ queryKey: queryKeys.applications.all });
  };
  return useMutation<unknown, ApiError, TInput>({
    mutationFn: fn,
    onSuccess: refresh,
    onError: (error) => {
      if (STALE_CODES.has(getApiErrorCode(error) ?? "")) void refresh();
    },
  });
};

export const useScheduleTheory = (applicationId: string) =>
  useTheoryStageMutation((input: ScheduleTheoryInput) => scheduleTheory(applicationId, input));

/** Starts a new cycle (THEORY_TRAINING_CORRECT; reason required). */
export const useReopenTheory = (applicationId: string) =>
  useTheoryStageMutation((reason: string) => reopenTheory(applicationId, reason));
