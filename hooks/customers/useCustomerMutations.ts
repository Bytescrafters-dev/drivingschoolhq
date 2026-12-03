import {
  useMutation,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { useActiveBranch } from "@/components/branches/active-branch-provider";
import type { ApiError } from "@/lib/api/client";
import {
  createCustomer,
  deactivateCustomer,
  removeCustomerPhoto,
  reactivateCustomer,
  setDrivingConditions,
  updateCustomer,
} from "@/lib/api/customers";
import { getApiErrorCode } from "@/lib/api/error-messages";
import { queryKeys } from "@/shared/constants/query-keys";
import type {
  CreateCustomerInput,
  Customer,
  CustomerSaveResponse,
  DrivingCondition,
  UpdateCustomerInput,
} from "@/types/customer";

// Our view of the customer is out of date.
const STALE_CODES = new Set([
  "CUSTOMER_INACTIVE",
  "CUSTOMER_ALREADY_INACTIVE",
  "CUSTOMER_NOT_INACTIVE",
  "CUSTOMER_NOT_FOUND",
  "CONCURRENT_UPDATE",
  "PROFILE_PHOTO_NOT_SET",
]);

/** Store the saved customer, then refetch lists (and lookups). */
export const applyCustomer = (queryClient: QueryClient, customer: Customer) => {
  queryClient.setQueryData(queryKeys.customers.detail(customer.id), customer);
  const detailKey = JSON.stringify(queryKeys.customers.detail(customer.id));
  return queryClient.invalidateQueries({
    queryKey: queryKeys.customers.all,
    predicate: (query) => JSON.stringify(query.queryKey) !== detailKey,
  });
};

export const refetchIfStale = (queryClient: QueryClient, error: ApiError) => {
  const code = getApiErrorCode(error);
  if (code && STALE_CODES.has(code)) {
    void queryClient.invalidateQueries({ queryKey: queryKeys.customers.all });
  }
};

/** Registers at the tab's active (working) branch. */
export const useCreateCustomer = () => {
  const queryClient = useQueryClient();
  const { branchId } = useActiveBranch();
  return useMutation<CustomerSaveResponse, ApiError, CreateCustomerInput>({
    mutationFn: (input) => createCustomer(branchId as string, input),
    onSuccess: (res) => applyCustomer(queryClient, res.customer),
    onError: (error) => refetchIfStale(queryClient, error),
  });
};

export const useUpdateCustomer = (id: string) => {
  const queryClient = useQueryClient();
  return useMutation<CustomerSaveResponse, ApiError, UpdateCustomerInput>({
    mutationFn: (patch) => updateCustomer(id, patch),
    onSuccess: (res) => applyCustomer(queryClient, res.customer),
    onError: (error) => refetchIfStale(queryClient, error),
  });
};

const useCustomerMutation = <TVariables>(
  mutationFn: (variables: TVariables) => Promise<Customer>,
) => {
  const queryClient = useQueryClient();
  return useMutation<Customer, ApiError, TVariables>({
    mutationFn,
    onSuccess: (customer) => applyCustomer(queryClient, customer),
    onError: (error) => refetchIfStale(queryClient, error),
  });
};

export const useSetDrivingConditions = (id: string) =>
  useCustomerMutation(
    (conditions: { type: DrivingCondition["type"]; note?: string }[]) =>
      setDrivingConditions(id, conditions),
  );

export const useDeactivateCustomer = (id: string) =>
  useCustomerMutation((reason: string) => deactivateCustomer(id, reason));

export const useReactivateCustomer = (id: string) =>
  useCustomerMutation(() => reactivateCustomer(id));

export const useRemoveCustomerPhoto = (id: string) =>
  useCustomerMutation(() => removeCustomerPhoto(id));
