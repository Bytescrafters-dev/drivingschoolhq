"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { SearchXIcon } from "lucide-react";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { NoPermissionState } from "@/components/common/no-permission-state";
import { usePermissions } from "@/hooks/auth/usePermissions";
import { useCustomer } from "@/hooks/customers/useCustomers";
import { useUpdateCustomer } from "@/hooks/customers/useCustomerMutations";
import { ApiError } from "@/lib/api/client";
import {
  getApiErrorCode,
  getApiErrorMessage,
} from "@/lib/api/error-messages";
import { CUSTOMERS, customerDetail } from "@/shared/constants/pageUrls";
import { TenantPermission } from "@/shared/constants/permissions";
import type { Customer } from "@/types/customer";
import {
  CustomerFormView,
  applyCustomerFieldError,
  customerToValues,
  toUpdateInput,
} from "./customer-form";
import { showCustomerWarnings } from "./customer-warnings";

const Crumbs = ({ id, number }: { id: string; number: string }) => (
  <Breadcrumb>
    <BreadcrumbList>
      <BreadcrumbItem>
        <BreadcrumbLink asChild>
          <Link href={CUSTOMERS}>Customers</Link>
        </BreadcrumbLink>
      </BreadcrumbItem>
      <BreadcrumbSeparator />
      <BreadcrumbItem>
        <BreadcrumbLink asChild>
          <Link href={customerDetail(id)}>{number}</Link>
        </BreadcrumbLink>
      </BreadcrumbItem>
      <BreadcrumbSeparator />
      <BreadcrumbItem>
        <BreadcrumbPage>Edit</BreadcrumbPage>
      </BreadcrumbItem>
    </BreadcrumbList>
  </Breadcrumb>
);

const EditForm = ({ customer }: { customer: Customer }) => {
  const router = useRouter();
  const update = useUpdateCustomer(customer.id);
  // The values the form started from, to send changed fields only.
  const [initial] = useState(() => customerToValues(customer));
  const back = () => router.push(customerDetail(customer.id));

  return (
    <CustomerFormView
      mode="edit"
      defaultValues={initial}
      pending={update.isPending}
      error={update.error}
      submitLabel="Save changes"
      onCancel={back}
      onSave={async (values, form) => {
        const patch = toUpdateInput(values, initial);
        if (Object.keys(patch).length === 0) {
          back();
          return;
        }
        try {
          const { warnings } = await update.mutateAsync(patch);
          toast.success("Customer updated");
          // Warnings reflect the saved state, so show them after every save.
          showCustomerWarnings(warnings);
          back();
        } catch (error) {
          if (applyCustomerFieldError(form, error)) return;
          if (getApiErrorCode(error) === "CUSTOMER_INACTIVE") {
            // Deactivated meanwhile: the profile offers Reactivate.
            toast.error(getApiErrorMessage(error));
            back();
          }
        }
      }}
    />
  );
};

export const EditCustomerView = ({ customerId }: { customerId: string }) => {
  const { hasPermission, canWrite } = usePermissions();
  const canView = hasPermission(TenantPermission.CUSTOMERS_VIEW);
  const query = useCustomer(canView ? customerId : null);

  if (!canView) {
    return (
      <NoPermissionState message="Ask your school owner or admin for access to customers." />
    );
  }
  if (query.error instanceof ApiError && query.error.status === 404) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed p-10 text-center">
        <SearchXIcon className="text-muted-foreground size-6" aria-hidden />
        <p className="font-medium">Customer not found</p>
        <Button asChild variant="outline" className="mt-2">
          <Link href={CUSTOMERS}>Back to customers</Link>
        </Button>
      </div>
    );
  }
  if (query.isError) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed p-10 text-center">
        <p className="font-medium">Couldn&apos;t load this customer</p>
        <Button variant="outline" onClick={() => query.refetch()} disabled={query.isFetching}>
          Retry
        </Button>
      </div>
    );
  }
  if (query.isPending) {
    return (
      <div className="grid gap-6" aria-busy="true">
        <Skeleton className="h-5 w-48" />
        <Skeleton className="h-64 w-full" />
        <span className="sr-only">Loading customer</span>
      </div>
    );
  }

  const c = query.data;
  const canEdit = canWrite(TenantPermission.CUSTOMERS_MANAGE) && c.status === "ACTIVE";

  return (
    <>
      <Crumbs id={c.id} number={c.customerNumber} />
      <div className="space-y-1">
        <h2 className="text-xl font-semibold tracking-tight">Edit {c.nameWithInitials}</h2>
        <p className="text-muted-foreground text-sm">
          Only the fields you change are saved. Driving conditions are edited on
          the customer&apos;s page.
        </p>
      </div>
      {canEdit ? (
        <EditForm key={c.id} customer={c} />
      ) : (
        <NoPermissionState
          message={
            c.status === "INACTIVE"
              ? "This customer is inactive. Reactivate them on their page to make changes."
              : "You can't edit customers right now."
          }
        />
      )}
    </>
  );
};
