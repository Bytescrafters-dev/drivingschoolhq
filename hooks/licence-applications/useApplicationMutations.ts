import {
  useMutation,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { useActiveBranch } from "@/components/branches/active-branch-provider";
import type { ApiError } from "@/lib/api/client";
import { getApiErrorCode } from "@/lib/api/error-messages";
import {
  abandonApplication,
  agreePackagePrice,
  amendClasses,
  cancelApplication,
  createApplication,
  refreshApplicantSnapshot,
  setDmtApplicationDate,
  updateApplication,
} from "@/lib/api/licence-applications";
import { queryKeys } from "@/shared/constants/query-keys";
import type {
  ApplicationResponse,
  ClassAmendmentInput,
  CloseApplicationInput,
  CreateApplicationInput,
  PackagePriceInput,
  UpdateApplicationInput,
} from "@/types/licence-application";

// Our view of the application (or its branch/type) is out of date.
const STALE_CODES = new Set([
  "INVALID_APPLICATION_TRANSITION",
  "APPLICATION_NOT_FOUND",
  "BRANCH_CLOSED",
  "CONCURRENT_UPDATE",
  "APPLICATION_TYPE_NOT_AVAILABLE",
  "CUSTOMER_HAS_OPEN_APPLICATION",
  // Money or classes changed meanwhile: reload the figures.
  "APPLICATION_PRICE_REVISION_CONFLICT",
  "APPLICATION_FINANCIAL_CLOSURE_STALE",
  "APPLICATION_FINANCIAL_DISPOSITION_REQUIRED",
  "APPLICATION_FINANCIAL_DISPOSITION_NOT_APPLICABLE",
  "APPLICATION_PACKAGE_PRICE_ALREADY_AGREED",
  "APPLICATION_PACKAGE_PRICE_REQUIRED",
]);

/**
 * Store the response, then refetch everything about applications (lists, the
 * customer's history, and the detail itself so warnings are current).
 */
const applyResponse = (queryClient: QueryClient, response: ApplicationResponse) => {
  queryClient.setQueryData(
    queryKeys.applications.detail(response.application.id),
    response,
  );
  return queryClient.invalidateQueries({ queryKey: queryKeys.applications.all });
};

const refetchIfStale = (queryClient: QueryClient, error: ApiError) => {
  const code = getApiErrorCode(error);
  if (code === "APPLICATION_TYPE_NOT_AVAILABLE") {
    void queryClient.invalidateQueries({ queryKey: queryKeys.applications.types });
  }
  if (code && STALE_CODES.has(code)) {
    void queryClient.invalidateQueries({ queryKey: queryKeys.applications.all });
  }
};

const useApplicationMutation = <TVariables>(
  mutationFn: (variables: TVariables) => Promise<ApplicationResponse>,
) => {
  const queryClient = useQueryClient();
  return useMutation<ApplicationResponse, ApiError, TVariables>({
    mutationFn,
    onSuccess: (response) => applyResponse(queryClient, response),
    onError: (error) => refetchIfStale(queryClient, error),
  });
};

/** Creates a DRAFT in the tab's working branch. */
export const useCreateApplication = () => {
  const { branchId } = useActiveBranch();
  return useApplicationMutation((input: CreateApplicationInput) =>
    createApplication(branchId as string, input),
  );
};

export const useUpdateApplication = (id: string) =>
  useApplicationMutation((patch: UpdateApplicationInput) => updateApplication(id, patch));

export const useRefreshApplicantSnapshot = (id: string) =>
  useApplicationMutation(() => refreshApplicantSnapshot(id));

export const useSetDmtApplicationDate = (id: string) =>
  useApplicationMutation((date: string | null) => setDmtApplicationDate(id, date));

export const useCancelApplication = (id: string) =>
  useApplicationMutation((input: CloseApplicationInput) => cancelApplication(id, input));

export const useAbandonApplication = (id: string) =>
  useApplicationMutation((input: CloseApplicationInput) => abandonApplication(id, input));

/** Every class change; the price is confirmed each time. */
export const useAmendClasses = (id: string) =>
  useApplicationMutation((input: ClassAmendmentInput) => amendClasses(id, input));

/** Its response shape isn't documented, so reload the application after it. */
export const useAgreePackagePrice = (id: string) => {
  const queryClient = useQueryClient();
  return useMutation<unknown, ApiError, PackagePriceInput>({
    mutationFn: (input) => agreePackagePrice(id, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.applications.all }),
    onError: (error) => refetchIfStale(queryClient, error),
  });
};
