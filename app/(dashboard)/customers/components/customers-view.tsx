"use client";

import { useCallback } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { UserPlusIcon, UsersIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ListPagination } from "@/components/common/list-pagination";
import { NoPermissionState } from "@/components/common/no-permission-state";
import { PageSectionHeader } from "@/components/common/page-section-header";
import { useActiveBranch } from "@/components/branches/active-branch-provider";
import { usePermissions } from "@/hooks/auth/usePermissions";
import { useCustomers } from "@/hooks/customers/useCustomers";
import {
  DEFAULT_PAGE_SIZE,
  PAGE_SIZE_OPTIONS,
} from "@/shared/constants/common";
import { CUSTOMERS_CREATE } from "@/shared/constants/pageUrls";
import { TenantPermission } from "@/shared/constants/permissions";
import type {
  CustomerListFilters,
  CustomerSort,
  CustomerStatusFilter,
} from "@/types/customer";
import { CustomerFilters } from "./customer-filters";
import { CustomersTable, CustomersTableSkeleton } from "./customers-table";

const positiveInt = (value: string | null, fallback: number) => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : fallback;
};

const STATUSES: CustomerStatusFilter[] = ["ACTIVE", "INACTIVE", "ALL"];
const SORTS: CustomerSort[] = ["createdAt", "name", "customerNumber"];

/** Reads (and sanitises) the list state from the URL. */
const useCustomerUrlState = () => {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const school = searchParams.get("scope") === "school";
  const status = searchParams.get("status") as CustomerStatusFilter;
  const sort = searchParams.get("sort") as CustomerSort;
  const size = positiveInt(searchParams.get("size"), DEFAULT_PAGE_SIZE);

  const filters: CustomerListFilters = {
    scope: school ? "SCHOOL" : "BRANCH",
    registeredBranchId: school ? searchParams.get("branch") : null,
    status: STATUSES.includes(status) ? status : "ACTIVE",
    search: searchParams.get("q") ?? "",
    sort: SORTS.includes(sort) ? sort : "createdAt",
    page: positiveInt(searchParams.get("page"), 1),
    pageSize: PAGE_SIZE_OPTIONS.includes(size) ? size : DEFAULT_PAGE_SIZE,
  };

  /** Sets params; any change other than the page resets to page 1. */
  const update = useCallback(
    (changes: Record<string, string | null>) => {
      const params = new URLSearchParams(searchParams);
      for (const [key, value] of Object.entries(changes)) {
        if (value) params.set(key, value);
        else params.delete(key);
      }
      if (Object.keys(changes).some((k) => k !== "page")) params.delete("page");
      const query = params.toString();
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    },
    [pathname, router, searchParams],
  );

  return { filters, update };
};

export const CustomersView = () => {
  const { filters, update } = useCustomerUrlState();
  const { hasPermission, canWrite } = usePermissions();
  const canView = hasPermission(TenantPermission.CUSTOMERS_VIEW);
  const canRegister = canWrite(TenantPermission.CUSTOMERS_MANAGE);
  const { branch, branchId, branches } = useActiveBranch();
  const list = useCustomers(filters, canView);

  if (!canView) {
    return (
      <NoPermissionState message="Ask your school owner or admin for access to customers." />
    );
  }

  const branchName = branch?.name ?? "this branch";
  const searching = filters.search.trim().length >= 2;
  const hasFilters = Boolean(
    searching || filters.status !== "ACTIVE" || filters.registeredBranchId,
  );
  const registerButton = canRegister && (
    <Button asChild>
      <Link href={CUSTOMERS_CREATE}>
        <UserPlusIcon />
        Register customer
      </Link>
    </Button>
  );

  return (
    <div className="flex flex-col gap-6">
      <PageSectionHeader
        title="Customers"
        description="Customers belong to the whole school: any branch can find and serve them."
        actions={registerButton}
      />

      {/* Keyed by branch so the search box resets when switching branch. */}
      <CustomerFilters
        key={branchId}
        filters={filters}
        branches={branches}
        branchName={branchName}
        onChange={update}
      />

      {list.isPending ? (
        <CustomersTableSkeleton />
      ) : list.isError ? (
        <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed p-10 text-center">
          <p className="font-medium">Couldn&apos;t load customers</p>
          <p className="text-muted-foreground text-sm">Check your connection and try again.</p>
          <Button variant="outline" onClick={() => list.refetch()} disabled={list.isFetching}>
            {list.isFetching ? "Retrying..." : "Retry"}
          </Button>
        </div>
      ) : list.data.items.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed p-10 text-center">
          <UsersIcon className="text-muted-foreground size-6" aria-hidden />
          {hasFilters ? (
            <>
              <p className="font-medium">No customers match these filters.</p>
              {filters.scope === "BRANCH" && searching && (
                <Button
                  variant="outline"
                  className="mt-2"
                  onClick={() => update({ scope: "school", branch: null })}
                >
                  Search the whole school
                </Button>
              )}
            </>
          ) : (
            <>
              <p className="font-medium">
                {filters.scope === "SCHOOL"
                  ? "No customers registered yet."
                  : `No customers registered at ${branchName} yet.`}
              </p>
              {registerButton && <div className="mt-2">{registerButton}</div>}
            </>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <CustomersTable customers={list.data.items} />
          {/* The list returns only `total`; page and size come from the URL. */}
          <ListPagination
            id="customers-page-size"
            page={filters.page}
            pageSize={filters.pageSize}
            total={list.data.total}
            disabled={list.isFetching}
            onPageChange={(page) => update({ page: String(page) })}
            onPageSizeChange={(size) =>
              update({ size: size === DEFAULT_PAGE_SIZE ? null : String(size) })
            }
          />
        </div>
      )}
    </div>
  );
};
