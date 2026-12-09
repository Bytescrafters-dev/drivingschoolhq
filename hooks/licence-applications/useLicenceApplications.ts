import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useActiveBranch } from "@/components/branches/active-branch-provider";
import { ApiError } from "@/lib/api/client";
import {
  fetchAcknowledgementHistory,
  fetchApplicantPhotoLink,
  fetchApplicationStages,
  fetchEligibility,
  fetchApplication,
  fetchApplicationConfiguration,
  fetchApplicationOptions,
  fetchApplicationTypes,
  fetchApplications,
  fetchCustomerApplications,
  fetchDocumentFileLink,
  fetchDocuments,
  fetchFinancialHistory,
  fetchFinancialSummary,
  fetchMedicalAssessments,
  fetchStudentId,
} from "@/lib/api/licence-applications";
import { linkStaleTime } from "@/lib/customers";
import { queryKeys } from "@/shared/constants/query-keys";
import type { ApplicationListFilters } from "@/types/licence-application";

const noRetryOn4xx = (failureCount: number, error: unknown) =>
  !(error instanceof ApiError && error.status < 500) && failureCount < 1;

/** Application types usable now (empty = nothing published yet). */
export const useApplicationTypes = (enabled = true) =>
  useQuery({
    queryKey: queryKeys.applications.types,
    queryFn: fetchApplicationTypes,
    select: (data) => data.items,
    enabled,
  });

/**
 * Creation options for the working branch. Keyed on the branch, so switching
 * branch refetches; always fresh (offered classes and versions can change).
 */
export const useApplicationOptions = (typeId: string | null) => {
  const { branchId, isReady } = useActiveBranch();
  return useQuery({
    queryKey: queryKeys.applications.options(branchId ?? "", typeId ?? ""),
    queryFn: () => fetchApplicationOptions(branchId as string, typeId as string),
    enabled: isReady && Boolean(typeId),
    staleTime: 0,
    retry: noRetryOn4xx,
  });
};

/** Applications of the working branch. */
export const useApplications = (filters: ApplicationListFilters, enabled = true) => {
  const { branchId, isReady } = useActiveBranch();
  return useQuery({
    queryKey: queryKeys.applications.list(branchId ?? "", filters),
    queryFn: () => fetchApplications(branchId as string, filters),
    enabled: enabled && isReady,
    placeholderData: keepPreviousData,
  });
};

/** `{ application, warnings }`; a 404 is final. */
export const useApplication = (id: string | null) =>
  useQuery({
    queryKey: queryKeys.applications.detail(id ?? ""),
    queryFn: () => fetchApplication(id as string),
    enabled: Boolean(id),
    retry: noRetryOn4xx,
  });

/** The pinned configuration (it never changes). */
export const useApplicationConfiguration = (id: string | null) =>
  useQuery({
    queryKey: queryKeys.applications.configuration(id ?? ""),
    queryFn: () => fetchApplicationConfiguration(id as string),
    enabled: Boolean(id),
    staleTime: Infinity,
    retry: noRetryOn4xx,
  });

/** Short-lived link to the snapshot photo; never kept past its expiry. */
export const useApplicantPhotoLink = (applicationId: string, fileId: string | null) =>
  useQuery({
    queryKey: queryKeys.applications.photo(applicationId, fileId ?? ""),
    queryFn: () => fetchApplicantPhotoLink(applicationId),
    enabled: Boolean(fileId),
    staleTime: (query) =>
      query.state.data ? linkStaleTime(query.state.data.expiresAt) : 0,
    gcTime: 5 * 60 * 1000,
    retry: noRetryOn4xx,
  });

/** The customer's applications in branches you can access, newest first. */
/** Fresh every time (the close dialog decides on it). */
export const useFinancialSummary = (id: string, enabled: boolean) =>
  useQuery({
    queryKey: queryKeys.applications.finance(id),
    queryFn: () => fetchFinancialSummary(id),
    enabled,
    staleTime: 0,
  });

export const useFinancialHistory = (id: string, enabled: boolean) =>
  useQuery({
    queryKey: queryKeys.applications.financeHistory(id),
    queryFn: () => fetchFinancialHistory(id),
    enabled,
    staleTime: 0,
  });

export const useApplicationStages = (id: string, enabled = true) =>
  useQuery({
    queryKey: queryKeys.applications.stages(id),
    queryFn: () => fetchApplicationStages(id),
    enabled,
    select: (data) => data.items,
  });

/** APPLICATIONS_MANAGE only. Always fresh: results depend on today's date. */
export const useEligibility = (id: string, enabled: boolean) =>
  useQuery({
    queryKey: queryKeys.applications.eligibility(id),
    queryFn: () => fetchEligibility(id),
    enabled,
    staleTime: 0,
  });

export const useAcknowledgementHistory = (id: string, enabled: boolean) =>
  useQuery({
    queryKey: queryKeys.applications.acknowledgements(id),
    queryFn: () => fetchAcknowledgementHistory(id),
    enabled,
    select: (data) => data.items,
  });

export const useApplicationDocuments = (id: string, enabled = true) =>
  useQuery({
    queryKey: queryKeys.applications.documents(id),
    queryFn: () => fetchDocuments(id),
    enabled,
  });

/**
 * A fresh short-lived scan link, only while the viewer is open. Never cached
 * past that (gcTime 0) and never stored: each view is audited by the backend.
 */
export const useDocumentFileLink = (
  id: string,
  documentId: string,
  fileId: string,
  enabled: boolean,
) =>
  useQuery({
    queryKey: queryKeys.applications.documentFile(id, documentId, fileId),
    queryFn: () => fetchDocumentFileLink(id, documentId),
    enabled,
    staleTime: 0,
    gcTime: 0,
    retry: noRetryOn4xx,
  });

export const useCustomerApplications = (customerId: string | null) =>
  useQuery({
    queryKey: queryKeys.applications.customer(customerId ?? ""),
    queryFn: () => fetchCustomerApplications(customerId as string),
    enabled: Boolean(customerId),
    select: (data) => data.items,
  });

/**
 * Student ID card data, only while the print preview is open. Every fetch is
 * audited as a print: never cached, no refetch on focus or reconnect.
 */
export const useStudentIdCard = (id: string, enabled: boolean) =>
  useQuery({
    queryKey: queryKeys.applications.studentId(id),
    queryFn: () => fetchStudentId(id),
    enabled,
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: noRetryOn4xx,
  });

/** Medical details and history; fetched while the medical item is open. */
export const useMedicalAssessments = (id: string, enabled: boolean) =>
  useQuery({
    queryKey: queryKeys.applications.medical(id),
    queryFn: () => fetchMedicalAssessments(id),
    enabled,
    retry: noRetryOn4xx,
  });
