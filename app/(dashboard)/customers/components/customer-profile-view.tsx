"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  ArchiveIcon,
  CameraIcon,
  FileTextIcon,
  InfoIcon,
  PencilIcon,
  RotateCcwIcon,
  SearchXIcon,
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { NoPermissionState } from "@/components/common/no-permission-state";
import { usePermissions } from "@/hooks/auth/usePermissions";
import { useCustomer } from "@/hooks/customers/useCustomers";
import { useReactivateCustomer } from "@/hooks/customers/useCustomerMutations";
import { ApiError } from "@/lib/api/client";
import {
  getApiErrorMessage,
  isGloballyHandledError,
} from "@/lib/api/error-messages";
import { ageOn, formatCustomerPhone } from "@/lib/customers";
import { formatCalendarDate, formatDateTime } from "@/lib/dates";
import { countryName } from "@/shared/constants/countries";
import {
  BLOOD_GROUP_LABELS,
  CONDITION_LABELS,
  GENDER_LABELS,
  LANGUAGE_LABELS,
} from "@/shared/constants/customers";
import { districtLabel } from "@/shared/constants/districts";
import { CUSTOMERS, customerUpdate } from "@/shared/constants/pageUrls";
import { TenantPermission } from "@/shared/constants/permissions";
import {
  CustomerStatusBadge,
  SpecialAssessmentBadge,
} from "@/components/customers/customer-badges";
import { CustomerAvatar } from "@/components/customers/customer-photo";
import { CustomerPhotoDialog } from "./customer-photo-dialog";
import { DeactivateCustomerDialog } from "./deactivate-customer-dialog";
import { DrivingConditionsDialog } from "./driving-conditions-dialog";
import { RemovePhotoDialog } from "./remove-photo-dialog";

const Crumbs = ({ current }: { current: string }) => (
  <Breadcrumb>
    <BreadcrumbList>
      <BreadcrumbItem>
        <BreadcrumbLink asChild>
          <Link href={CUSTOMERS}>Customers</Link>
        </BreadcrumbLink>
      </BreadcrumbItem>
      <BreadcrumbSeparator />
      <BreadcrumbItem>
        <BreadcrumbPage>{current}</BreadcrumbPage>
      </BreadcrumbItem>
    </BreadcrumbList>
  </Breadcrumb>
);

const Field = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="grid gap-1">
    <dt className="text-muted-foreground text-xs">{label}</dt>
    <dd className="text-sm font-medium wrap-break-word">{children}</dd>
  </div>
);

const orDash = (value: ReactNode) =>
  value === null || value === undefined || value === "" ? "—" : value;

export const CustomerProfileView = ({ customerId }: { customerId: string }) => {
  const { hasPermission, canWrite } = usePermissions();
  const canView = hasPermission(TenantPermission.CUSTOMERS_VIEW);
  const query = useCustomer(canView ? customerId : null);
  const reactivate = useReactivateCustomer(customerId);
  const [dialog, setDialog] = useState<
    "conditions" | "deactivate" | "photo" | "removePhoto" | null
  >(null);

  if (!canView) {
    return (
      <NoPermissionState message="Ask your school owner or admin for access to customers." />
    );
  }
  if (query.error instanceof ApiError && query.error.status === 404) {
    return (
      <>
        <Crumbs current="Customer" />
        <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed p-10 text-center">
          <SearchXIcon className="text-muted-foreground size-6" aria-hidden />
          <p className="font-medium">Customer not found</p>
          <Button asChild variant="outline" className="mt-2">
            <Link href={CUSTOMERS}>Back to customers</Link>
          </Button>
        </div>
      </>
    );
  }
  if (query.isError) {
    return (
      <>
        <Crumbs current="Customer" />
        <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed p-10 text-center">
          <p className="font-medium">Couldn&apos;t load this customer</p>
          <Button variant="outline" onClick={() => query.refetch()} disabled={query.isFetching}>
            Retry
          </Button>
        </div>
      </>
    );
  }
  if (query.isPending) {
    return (
      <div className="grid gap-6" aria-busy="true">
        <Skeleton className="h-5 w-48" />
        <Skeleton className="h-8 w-72" />
        <Skeleton className="h-48 w-full" />
        <span className="sr-only">Loading customer</span>
      </div>
    );
  }

  const c = query.data;
  const active = c.status === "ACTIVE";
  const canEdit = canWrite(TenantPermission.CUSTOMERS_MANAGE) && active;
  const canAdmin = canWrite(TenantPermission.CUSTOMERS_ADMIN);
  const age = ageOn(c.dateOfBirth);

  const doReactivate = () =>
    reactivate.mutate(undefined, {
      onSuccess: () => toast.success(`${c.customerNumber} reactivated`),
      onError: (error) => {
        if (!isGloballyHandledError(error)) toast.error(getApiErrorMessage(error));
      },
    });

  return (
    <>
      <Crumbs current={c.customerNumber} />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-wrap items-start gap-4">
          <CustomerAvatar
            customerId={c.id}
            photo={c.profilePhoto}
            name={c.nameWithInitials}
            size="lg"
          />
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="text-xl font-semibold tracking-tight">{c.nameWithInitials}</h2>
              <CustomerStatusBadge status={c.status} />
              {c.requiresSpecialDrivingAssessment && <SpecialAssessmentBadge />}
            </div>
            <p className="text-muted-foreground text-sm">
              <span className="font-mono">{c.customerNumber}</span> · {c.otherNames}{" "}
              {c.lastName}
            </p>
            {canEdit && (
              <div className="flex flex-wrap gap-1">
                <Button size="sm" variant="outline" onClick={() => setDialog("photo")}>
                  <CameraIcon />
                  {c.profilePhoto ? "Change photo" : "Add photo"}
                </Button>
                {c.profilePhoto && (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-muted-foreground"
                    onClick={() => setDialog("removePhoto")}
                  >
                    Remove photo
                  </Button>
                )}
              </div>
            )}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {canEdit && (
            <Button asChild variant="outline">
              <Link href={customerUpdate(c.id)}>
                <PencilIcon />
                Edit
              </Link>
            </Button>
          )}
          {canAdmin &&
            (active ? (
              <Button
                variant="outline"
                className="text-destructive"
                onClick={() => setDialog("deactivate")}
              >
                <ArchiveIcon />
                Deactivate
              </Button>
            ) : (
              <Button variant="outline" onClick={doReactivate} disabled={reactivate.isPending}>
                <RotateCcwIcon />
                Reactivate
              </Button>
            ))}
        </div>
      </div>

      {!active && (
        <Alert>
          <InfoIcon />
          <AlertTitle>Inactive — read-only</AlertTitle>
          <AlertDescription>
            <p>
              Deactivated
              {c.deactivatedAt && ` on ${formatDateTime(c.deactivatedAt)}`}
              {c.deactivatedBy && ` by ${c.deactivatedBy.fullName}`}.
              {c.deactivationReason && ` Reason: ${c.deactivationReason}`}
            </p>
            {canAdmin && (
              <Button
                size="sm"
                variant="outline"
                className="mt-1"
                onClick={doReactivate}
                disabled={reactivate.isPending}
              >
                Reactivate
              </Button>
            )}
          </AlertDescription>
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
        <Card>
          <CardHeader>
            <CardTitle>Personal details</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-4 sm:grid-cols-2">
              <Field label="Last name">{c.lastName}</Field>
              <Field label="Other names">{c.otherNames}</Field>
              <Field label="Date of birth">
                {formatCalendarDate(c.dateOfBirth)}
                {age !== null && <span className="text-muted-foreground"> · {age} years</span>}
              </Field>
              <Field label="Gender">{GENDER_LABELS[c.gender]}</Field>
              <Field label="Nationality">{countryName(c.nationality)}</Field>
              <Field label="Preferred language">
                {c.preferredLanguage ? LANGUAGE_LABELS[c.preferredLanguage] : "—"}
              </Field>
              <Field label="Height">{c.heightCm ? `${c.heightCm} cm` : "—"}</Field>
              <Field label="Blood group">
                {c.bloodGroup ? BLOOD_GROUP_LABELS[c.bloodGroup] : "—"}
              </Field>
            </dl>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Identity &amp; contact</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-4 sm:grid-cols-2">
              <Field label="NIC">
                <span className="font-mono">{orDash(c.nicNumber)}</span>
              </Field>
              <Field label="Passport">
                {c.passportNumber ? (
                  <>
                    <span className="font-mono">{c.passportNumber}</span>
                    <span className="text-muted-foreground"> · {countryName(c.passportCountry)}</span>
                  </>
                ) : (
                  "—"
                )}
              </Field>
              <Field label="Phone">{formatCustomerPhone(c.phone)}</Field>
              <Field label="Email">{orDash(c.email)}</Field>
              <Field label="Address">
                {c.addressLine1}
                {c.addressLine2 && <div>{c.addressLine2}</div>}
                <div>
                  {c.city}
                  {c.postalCode && ` ${c.postalCode}`}
                </div>
              </Field>
              <Field label="District">{districtLabel(c.district)}</Field>
            </dl>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Driving conditions</CardTitle>
          <CardDescription>
            {c.requiresSpecialDrivingAssessment
              ? "Needs a special driving assessment."
              : "None recorded."}
          </CardDescription>
          {canEdit && (
            <CardAction>
              <Button variant="outline" size="sm" onClick={() => setDialog("conditions")}>
                <PencilIcon />
                Edit conditions
              </Button>
            </CardAction>
          )}
        </CardHeader>
        {c.drivingConditions.length > 0 && (
          <CardContent>
            <ul className="grid gap-2">
              {c.drivingConditions.map((d) => (
                <li key={d.type} className="rounded-lg border p-3 text-sm">
                  <span className="font-medium">{CONDITION_LABELS[d.type]}</span>
                  {d.note && <span className="text-muted-foreground"> · {d.note}</span>}
                </li>
              ))}
            </ul>
          </CardContent>
        )}
      </Card>

      <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
        <Card>
          <CardHeader>
            <CardTitle>Registration</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-4 sm:grid-cols-2">
              <Field label="Registered at">{c.registeredBranch.name}</Field>
              <Field label="Registered">
                {formatDateTime(c.createdAt)}
                <div className="text-muted-foreground font-normal">by {c.createdBy.fullName}</div>
              </Field>
              <Field label="Last updated">{formatDateTime(c.updatedAt)}</Field>
            </dl>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileTextIcon className="size-4" aria-hidden />
              Licence applications
            </CardTitle>
            <CardDescription>
              Applications for this customer will appear here once licence
              applications are available.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>

      <DrivingConditionsDialog
        customer={c}
        open={canEdit && dialog === "conditions"}
        onOpenChange={(open) => !open && setDialog(null)}
      />
      <CustomerPhotoDialog
        customer={c}
        open={canEdit && dialog === "photo"}
        onOpenChange={(open) => !open && setDialog(null)}
      />
      <RemovePhotoDialog
        customer={c}
        open={canEdit && Boolean(c.profilePhoto) && dialog === "removePhoto"}
        onOpenChange={(open) => !open && setDialog(null)}
      />
      <DeactivateCustomerDialog
        customer={c}
        open={canAdmin && active && dialog === "deactivate"}
        onOpenChange={(open) => !open && setDialog(null)}
      />
    </>
  );
};
