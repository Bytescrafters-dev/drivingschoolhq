import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useActiveBranch } from "@/components/branches/active-branch-provider";
import { ApiError } from "@/lib/api/client";
import {
  fetchCustomer,
  fetchCustomers,
  lookupCustomer,
} from "@/lib/api/customers";
import { queryKeys } from "@/shared/constants/query-keys";
import type { CustomerListFilters } from "@/types/customer";

const noRetryOn4xx = (failureCount: number, error: unknown) =>
  !(error instanceof ApiError && error.status < 500) && failureCount < 1;

/** Customers of the working branch (or the whole school with scope SCHOOL). */
export const useCustomers = (filters: CustomerListFilters, enabled = true) => {
  const { branchId, isReady } = useActiveBranch();
  return useQuery({
    queryKey: queryKeys.customers.list(branchId ?? "", filters),
    queryFn: () => fetchCustomers(branchId as string, filters),
    enabled: enabled && isReady,
    placeholderData: keepPreviousData,
  });
};

export const useCustomer = (id: string | null) =>
  useQuery({
    queryKey: queryKeys.customers.detail(id ?? ""),
    queryFn: () => fetchCustomer(id as string),
    enabled: Boolean(id),
    retry: noRetryOn4xx,
  });

/**
 * Identity lookup before registering. Pass `identity: null` until the user
 * submits; results are always fresh (someone may have just registered).
 */
export const useCustomerLookup = (
  identity: string | null,
  passportCountry: string | null,
) =>
  useQuery({
    queryKey: queryKeys.customers.lookup(identity ?? "", passportCountry),
    queryFn: () => lookupCustomer(identity as string, passportCountry ?? undefined),
    enabled: Boolean(identity),
    staleTime: 0,
    retry: noRetryOn4xx,
  });
