"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import {
  AlertTriangleIcon,
  ArchiveIcon,
  BuildingIcon,
  InfoIcon,
  PencilIcon,
  RefreshCwIcon,
  SearchXIcon,
  XCircleIcon,
} from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { AMBER_ALERT } from "@/components/licences/expiry";
import { FieldError, errorProps } from "@/components/common/field-error";
import { NoPermissionState } from "@/components/common/no-permission-state";
import { useActiveBranch } from "@/components/branches/active-branch-provider";
import { SpecialAssessmentBadge } from "@/components/customers/customer-badges";
import { usePermissions } from "@/hooks/auth/usePermissions";
import {
  useRefreshApplicantSnapshot,
  useSetDmtApplicationDate,
} from "@/hooks/licence-applications/useApplicationMutations";
import {
  useApplication,
  useApplicationConfiguration,
} from "@/hooks/licence-applications/useLicenceApplications";
import { ApiError } from "@/lib/api/client";
import {
  getApiErrorCode,
  getApiErrorMessage,
  isGloballyHandledError,
} from "@/lib/api/error-messages";
import { ageOn, formatCustomerPhone } from "@/lib/customers";
import {
  dateToCalendarDate,
  formatCalendarDate,
  formatDate,
  formatDateTime,
  isValidCalendarDate,
} from "@/lib/dates";
import { closePermissions, isOpenStatus } from "@/lib/licence-applications";
import { countryName } from "@/shared/constants/countries";
import { CONDITION_LABELS, GENDER_LABELS } from "@/shared/constants/customers";
import { districtLabel } from "@/shared/constants/districts";
import { LICENCE_APPLICATIONS, customerDetail } from "@/shared/constants/pageUrls";
import { TenantPermission } from "@/shared/constants/permissions";
import type { Application } from "@/types/licence-application";
import {
  ApplicantAvatar,
  ApplicationStatusBadge,
} from "@/components/licence-applications/application-badges";
import { CloseApplicationDialog, type CloseMode } from "./close-application-dialog";
import { ChangeClassesDialog } from "./change-classes-dialog";
import { EditLicenceDialog } from "./edit-draft-dialogs";
import { PackageCard } from "./package-card";
import { GuidelinesPanel, WhatYouNeedPanel } from "./requirements-panels";

const Crumbs = ({ current }: { current: string }) => (
  <Breadcrumb>
    <BreadcrumbList>
      <BreadcrumbItem>
        <BreadcrumbLink asChild>
          <Link href={LICENCE_APPLICATIONS}>Licence applications</Link>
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

/** The applicant as captured for THIS application (not the live customer). */
const ApplicantCard = ({
  application,
  canRefresh,
}: {
  application: Application;
  canRefresh: boolean;
}) => {
  const s = application.applicantSnapshot;
  const refresh = useRefreshApplicantSnapshot(application.id);
  const age = ageOn(s.dateOfBirth);

  const doRefresh = () =>
    refresh.mutate(undefined, {
      onSuccess: () => toast.success("Applicant details refreshed from the customer"),
      onError: (e) => {
        if (!isGloballyHandledError(e)) toast.error(getApiErrorMessage(e));
      },
    });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Applicant</CardTitle>
        <CardDescription>
          {s.lockedAt
            ? `Locked ${formatDateTime(s.lockedAt)}`
            : `Captured ${formatDateTime(s.capturedAt)} from the customer record`}
        </CardDescription>
        <CardAction>
          <Button asChild variant="ghost" size="sm">
            <Link href={customerDetail(application.customer.id)}>{application.customer.customerNumber}</Link>
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="grid gap-4">
        {s.customerChangedSince && canRefresh && (
          <Alert className={AMBER_ALERT}>
            <AlertTriangleIcon />
            <AlertTitle>Customer details changed since this was captured</AlertTitle>
            <AlertDescription>
              <Button size="sm" variant="outline" className="mt-1" onClick={doRefresh} disabled={refresh.isPending}>
                <RefreshCwIcon className={refresh.isPending ? "animate-spin" : undefined} />
                Refresh from customer
              </Button>
            </AlertDescription>
          </Alert>
        )}
        <div className="flex flex-wrap items-start gap-4">
          <ApplicantAvatar
            applicationId={application.id}
            fileId={s.photo?.fileId ?? null}
            name={s.nameWithInitials}
            size="lg"
          />
          <div className="grid gap-1">
            <span className="text-lg font-semibold">{s.nameWithInitials}</span>
            <span className="text-muted-foreground text-sm">
              {s.otherNames} {s.lastName}
            </span>
            {s.requiresSpecialAssessment && (
              <span>
                <SpecialAssessmentBadge />
              </span>
            )}
          </div>
        </div>
        <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Date of birth">
            {formatCalendarDate(s.dateOfBirth)}
            {age !== null && <span className="text-muted-foreground font-normal"> · {age} years</span>}
          </Field>
          <Field label="Gender">{GENDER_LABELS[s.gender]}</Field>
          <Field label="Nationality">{countryName(s.nationality)}</Field>
          <Field label="NIC">
            <span className="font-mono">{orDash(s.nicNumber)}</span>
          </Field>
          <Field label="Passport">
            {s.passportNumber ? (
              <>
                <span className="font-mono">{s.passportNumber}</span>
                <span className="text-muted-foreground font-normal"> · {countryName(s.passportCountry)}</span>
              </>
            ) : (
              "—"
            )}
          </Field>
          <Field label="Height">{s.heightCm ? `${s.heightCm} cm` : "—"}</Field>
          <Field label="Phone">{formatCustomerPhone(s.phone)}</Field>
          <Field label="Email">{orDash(s.email)}</Field>
          <Field label="Address">
            {s.addressLine1}
            {s.addressLine2 && <div>{s.addressLine2}</div>}
            <div>
              {s.city}
              {s.postalCode && ` ${s.postalCode}`} · {districtLabel(s.district)}
            </div>
          </Field>
          {s.drivingConditionTypes.length > 0 && (
            <Field label="Driving conditions">
              {s.drivingConditionTypes.map((t) => CONDITION_LABELS[t]).join(", ")}
            </Field>
          )}
        </dl>
      </CardContent>
    </Card>
  );
};

/** "Date lodged with DMT (if known)": editable while open. */
const DmtDateCard = ({
  application,
  canEdit,
}: {
  application: Application;
  canEdit: boolean;
}) => {
  const setDate = useSetDmtApplicationDate(application.id);
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(application.dmtApplicationDate ?? "");
  const [error, setError] = useState<string>();
  const today = dateToCalendarDate(new Date());

  const save = (date: string | null) => {
    if (date && !isValidCalendarDate(date)) {
      setError("Enter a valid date");
      return;
    }
    if (date && date > today) {
      setError("Can't be in the future");
      return;
    }
    setError(undefined);
    setDate.mutate(date, {
      onSuccess: () => {
        toast.success(date ? "DMT date saved" : "DMT date cleared");
        setEditing(false);
      },
      onError: (e) => {
        const code = getApiErrorCode(e);
        if (code === "DMT_APPLICATION_DATE_IN_FUTURE" || code === "INVALID_DATE") {
          setError(getApiErrorMessage(e) ?? undefined);
        } else if (!isGloballyHandledError(e)) {
          toast.error(getApiErrorMessage(e));
          setEditing(false);
        }
      },
    });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Date lodged with DMT</CardTitle>
        <CardDescription>If known. It may be before the school registration.</CardDescription>
        {canEdit && !editing && (
          <CardAction>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setValue(application.dmtApplicationDate ?? "");
                setEditing(true);
              }}
            >
              <PencilIcon />
              {application.dmtApplicationDate ? "Edit" : "Add"}
            </Button>
          </CardAction>
        )}
      </CardHeader>
      <CardContent>
        {editing ? (
          <div className="grid gap-3">
            <div className="grid gap-2 sm:max-w-xs">
              <Label htmlFor="dmt-date">Date lodged with DMT (if known)</Label>
              <Input
                id="dmt-date"
                type="date"
                max={today}
                value={value}
                onChange={(e) => setValue(e.target.value)}
                {...errorProps("dmt-date-error", error)}
              />
              <FieldError id="dmt-date-error" message={error} />
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={() => save(value || null)} disabled={setDate.isPending}>
                Save
              </Button>
              {application.dmtApplicationDate && (
                <Button size="sm" variant="ghost" onClick={() => save(null)} disabled={setDate.isPending}>
                  Clear date
                </Button>
              )}
              <Button size="sm" variant="outline" onClick={() => setEditing(false)} disabled={setDate.isPending}>
                Cancel
              </Button>
            </div>
          </div>
        ) : (
          <p className="text-sm font-medium">
            {application.dmtApplicationDate ? formatCalendarDate(application.dmtApplicationDate) : "Not recorded"}
          </p>
        )}
      </CardContent>
    </Card>
  );
};

export const ApplicationDetailView = ({ applicationId }: { applicationId: string }) => {
  const { hasPermission, canWrite } = usePermissions();
  const canView = hasPermission(TenantPermission.APPLICATIONS_VIEW);
  const { branchId } = useActiveBranch();
  const query = useApplication(canView ? applicationId : null);
  const configuration = useApplicationConfiguration(canView ? applicationId : null);
  const [dialog, setDialog] = useState<"classes" | "licence" | null>(null);
  const [closeMode, setCloseMode] = useState<CloseMode | null>(null);

  if (!canView) {
    return <NoPermissionState message="Ask your school owner or admin for access to licence applications." />;
  }
  if (query.error instanceof ApiError && query.error.status === 404) {
    return (
      <>
        <Crumbs current="Application" />
        <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed p-10 text-center">
          <SearchXIcon className="text-muted-foreground size-6" aria-hidden />
          <p className="font-medium">Application not found</p>
          <p className="text-muted-foreground text-sm">
            It doesn&apos;t exist, or it belongs to a branch you can&apos;t access.
          </p>
          <Button asChild variant="outline" className="mt-2">
            <Link href={LICENCE_APPLICATIONS}>Back to applications</Link>
          </Button>
        </div>
      </>
    );
  }
  if (query.isError) {
    return (
      <>
        <Crumbs current="Application" />
        <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed p-10 text-center">
          <p className="font-medium">Couldn&apos;t load this application</p>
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
        <Skeleton className="h-5 w-56" />
        <Skeleton className="h-8 w-72" />
        <Skeleton className="h-64 w-full" />
        <span className="sr-only">Loading application</span>
      </div>
    );
  }

  const { application: a, warnings, financialSummary } = query.data;
  const open = isOpenStatus(a.status);
  const draft = a.status === "DRAFT";
  const canManage = canWrite(TenantPermission.APPLICATIONS_MANAGE);
  const canAdmin = canWrite(TenantPermission.APPLICATIONS_ADMIN);
  const canEditDraft = draft && canManage;
  // Money is hidden entirely without finance access (e.g. instructors).
  const canViewFinance = hasPermission(TenantPermission.APPLICATION_FINANCE_VIEW);
  const canRevisePrice = canWrite(TenantPermission.APPLICATION_PRICE_REVISE);
  const canChangeClasses = open && canManage;
  const { canCancel, canAbandon } = closePermissions(a.status, { canManage, canAdmin });
  const config = configuration.data;
  const classCodes = a.vehicleClasses
    .filter((c) => c.status !== "WITHDRAWN")
    .map((c) => c.vehicleClass.code);

  return (
    <>
      <Crumbs current={a.applicationNumber} />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="font-mono text-xl font-semibold tracking-tight">{a.applicationNumber}</h2>
            <ApplicationStatusBadge status={a.status} />
          </div>
          <p className="text-muted-foreground text-sm">
            {a.version.applicationType.name} · version {a.version.versionNumber}
          </p>
          <p className="text-muted-foreground text-xs">
            Created {formatDateTime(a.createdAt)} by {a.createdBy.fullName}
          </p>
        </div>
        {(canCancel || canAbandon) && (
          <div className="flex flex-wrap gap-2">
            {canCancel && (
              <Button variant="outline" className="text-destructive" onClick={() => setCloseMode("cancel")}>
                <XCircleIcon />
                Cancel application
              </Button>
            )}
            {canAbandon && (
              <Button variant="outline" onClick={() => setCloseMode("abandon")}>
                <ArchiveIcon />
                Abandon
              </Button>
            )}
          </div>
        )}
      </div>

      {a.branch.id !== branchId && (
        // Never switch the user's working branch for this.
        <Alert>
          <BuildingIcon />
          <AlertTitle>
            This application belongs to <span className="font-semibold">{a.branch.name}</span> branch
          </AlertTitle>
        </Alert>
      )}

      {!open && (
        <Alert>
          <InfoIcon />
          <AlertTitle>
            {a.status === "CANCELLED" ? "Cancelled" : a.status === "ABANDONED" ? "Abandoned" : "Closed"} — read-only
          </AlertTitle>
          <AlertDescription>
            {a.finalizedAt && `${formatDateTime(a.finalizedAt)}`}
            {a.finalizedBy && ` by ${a.finalizedBy.fullName}`}
            {a.finalizationReason && `. Reason: ${a.finalizationReason}`}
          </AlertDescription>
        </Alert>
      )}

      {warnings.map((w) => (
        <Alert key={`${w.code}-${w.vehicleClassCodes.join()}`} className={AMBER_ALERT}>
          <AlertTriangleIcon />
          <AlertTitle>{w.message}</AlertTitle>
          {w.vehicleClassCodes.length > 0 && (
            <AlertDescription>Classes: {w.vehicleClassCodes.join(", ")}</AlertDescription>
          )}
        </Alert>
      ))}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
        <div className="grid gap-6">
          <ApplicantCard application={a} canRefresh={canEditDraft} />

          {canViewFinance && financialSummary && (
            <PackageCard
              application={a}
              summary={financialSummary}
              canAgreePrice={open && canRevisePrice}
            />
          )}

          <Card>
            <CardHeader>
              <CardTitle>Requested classes</CardTitle>
              {canChangeClasses && config && (
                <CardAction>
                  <Button variant="ghost" size="sm" onClick={() => setDialog("classes")}>
                    <PencilIcon />
                    Change classes
                  </Button>
                </CardAction>
              )}
            </CardHeader>
            <CardContent>
              <ul className="flex flex-wrap gap-2">
                {a.vehicleClasses.map((c) => (
                  <li key={c.id}>
                    <Badge
                      variant="outline"
                      className={c.status === "WITHDRAWN" ? "text-muted-foreground" : undefined}
                      title={c.vehicleClass.name}
                    >
                      <span className={c.status === "WITHDRAWN" ? "font-mono line-through" : "font-mono"}>
                        {c.vehicleClass.code}
                      </span>
                      <span className={c.status === "WITHDRAWN" ? "font-normal line-through" : "font-normal"}>
                        {c.vehicleClass.name}
                      </span>
                      {c.status === "WITHDRAWN" ? (
                        <span className="font-normal">
                          · withdrawn{c.withdrawnAt ? ` ${formatDate(c.withdrawnAt)}` : ""}
                        </span>
                      ) : (
                        c.status !== "ACTIVE" && (
                          <span className="text-muted-foreground font-normal">· {c.status.toLowerCase()}</span>
                        )
                      )}
                    </Badge>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>

          {config?.collectsExistingLicence && (
            <Card>
              <CardHeader>
                <CardTitle>Existing licence</CardTitle>
                {canEditDraft && (
                  <CardAction>
                    <Button variant="ghost" size="sm" onClick={() => setDialog("licence")}>
                      <PencilIcon />
                      {a.existingLicence ? "Edit" : "Add"}
                    </Button>
                  </CardAction>
                )}
              </CardHeader>
              <CardContent>
                {a.existingLicence ? (
                  <dl className="grid gap-4 sm:grid-cols-3">
                    <Field label="Licence number">{orDash(a.existingLicence.licenceNumber)}</Field>
                    <Field label="Current card issued">
                      {a.existingLicence.currentCardIssuedAt
                        ? formatCalendarDate(a.existingLicence.currentCardIssuedAt)
                        : "—"}
                    </Field>
                    <Field label="Expires">
                      {a.existingLicence.expiresAt ? formatCalendarDate(a.existingLicence.expiresAt) : "—"}
                    </Field>
                    <div className="sm:col-span-3">
                      <Field label="Classes held">
                        {a.existingLicence.classes.length === 0
                          ? "—"
                          : a.existingLicence.classes
                              .map(
                                (c) =>
                                  `${c.vehicleClass.code}${
                                    c.firstObtainedAt ? ` (since ${formatCalendarDate(c.firstObtainedAt)})` : ""
                                  }`,
                              )
                              .join(", ")}
                      </Field>
                    </div>
                  </dl>
                ) : (
                  <p className="text-muted-foreground text-sm">Not recorded.</p>
                )}
              </CardContent>
            </Card>
          )}

          <DmtDateCard application={a} canEdit={open && canManage} />
        </div>

        <div className="grid gap-6">
          {configuration.isPending ? (
            <Skeleton className="h-64 w-full" />
          ) : configuration.isError ? (
            <p className="text-muted-foreground text-sm">Couldn&apos;t load the requirements.</p>
          ) : (
            <>
              <GuidelinesPanel config={configuration.data} selectedCodes={classCodes} />
              <WhatYouNeedPanel config={configuration.data} />
            </>
          )}
        </div>
      </div>

      {config && (
        <ChangeClassesDialog
          application={a}
          configuration={config}
          summary={canViewFinance ? financialSummary : undefined}
          canRevisePrice={canRevisePrice}
          open={canChangeClasses && dialog === "classes"}
          onOpenChange={(o) => !o && setDialog(null)}
        />
      )}
      <EditLicenceDialog
        application={a}
        open={canEditDraft && dialog === "licence"}
        onOpenChange={(o) => !o && setDialog(null)}
      />
      <CloseApplicationDialog
        application={a}
        mode={closeMode}
        canViewFinance={canViewFinance}
        canWaive={canWrite(TenantPermission.APPLICATION_BALANCE_WAIVE)}
        onOpenChange={(o) => !o && setCloseMode(null)}
      />
    </>
  );
};
