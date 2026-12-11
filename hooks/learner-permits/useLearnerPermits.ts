"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { fetchLearnerPermits, fetchPermitFileLink } from "@/lib/api/learner-permits";
import { ApiError } from "@/lib/api/client";
import { linkStaleTime } from "@/lib/customers";
import { isValidCalendarDate } from "@/lib/dates";
import { queryKeys } from "@/shared/constants/query-keys";

const noRetryOn4xx = (failureCount: number, error: unknown) =>
  !(error instanceof ApiError && error.status < 500) && failureCount < 1;

/** Summary, per-class readiness for the date, permits and capabilities (LEARNER_PERMIT_VIEW). */
export const useLearnerPermits = (applicationId: string, date: string, enabled: boolean) =>
  useQuery({
    queryKey: queryKeys.applications.learnerPermits(applicationId, date),
    queryFn: () => fetchLearnerPermits(applicationId, date),
    enabled: enabled && isValidCalendarDate(date),
    // Keep the table while another date loads.
    placeholderData: keepPreviousData,
  });

/** A short-lived signed link to a permit copy: refetched near expiry, never stored. */
export const usePermitFileLink = (permitId: string, enabled: boolean) =>
  useQuery({
    queryKey: queryKeys.applications.permitFile(permitId),
    queryFn: () => fetchPermitFileLink(permitId),
    enabled,
    staleTime: (query) => (query.state.data ? linkStaleTime(query.state.data.expiresAt) : 0),
    gcTime: 5 * 60 * 1000,
    retry: noRetryOn4xx,
  });
