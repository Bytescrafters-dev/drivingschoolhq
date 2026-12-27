"use client";

import { useQuery } from "@tanstack/react-query";
import { ApiError } from "@/lib/api/client";
import { fetchFinalizationReadiness, fetchIssuanceFileLink, fetchLicenceIssuance } from "@/lib/api/licence-issuance";
import { linkStaleTime } from "@/lib/customers";
import { queryKeys } from "@/shared/constants/query-keys";

const noRetryOn4xx = (failureCount: number, error: unknown) =>
  !(error instanceof ApiError && error.status < 500) && failureCount < 1;

/** The recorded endorsement, earlier (voided) records, class facts and capabilities. */
export const useLicenceIssuance = (applicationId: string, enabled: boolean) =>
  useQuery({
    queryKey: queryKeys.applications.licenceIssuance(applicationId),
    queryFn: () => fetchLicenceIssuance(applicationId),
    enabled,
  });

/** What blocks recording / completing. Always fresh: money and appointments change elsewhere. */
export const useFinalizationReadiness = (applicationId: string, enabled: boolean) =>
  useQuery({
    queryKey: queryKeys.applications.finalization(applicationId),
    queryFn: () => fetchFinalizationReadiness(applicationId),
    enabled,
    staleTime: 0,
  });

/** A short-lived signed link to the endorsement copy: refetched near expiry, never stored. */
export const useIssuanceFileLink = (issuanceId: string, enabled: boolean) =>
  useQuery({
    queryKey: queryKeys.applications.issuanceFile(issuanceId),
    queryFn: () => fetchIssuanceFileLink(issuanceId),
    enabled,
    staleTime: (query) => (query.state.data ? linkStaleTime(query.state.data.expiresAt) : 0),
    gcTime: 5 * 60 * 1000,
    retry: noRetryOn4xx,
  });
