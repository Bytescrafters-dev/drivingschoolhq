"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangleIcon,
  ArchiveIcon,
  ArrowRightIcon,
  BadgeCheckIcon,
  PauseIcon,
  PlayIcon,
  RocketIcon,
  IdCardIcon,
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AMBER_ALERT } from "@/components/licences/expiry";
import { FieldError, errorProps } from "@/components/common/field-error";
import { NoPermissionState } from "@/components/common/no-permission-state";
import { useActiveBranch } from "@/components/branches/active-branch-provider";
import { SpecialAssessmentBadge } from "@/components/customers/customer-badges";
import { ApplicationLabelToggles } from "@/components/licence-applications/application-labels";
import { usePermissions } from "@/hooks/auth/usePermissions";
import {
  useRefreshApplicantSnapshot,
  useSetDmtLodgement,
} from "@/hooks/licence-applications/useApplicationMutations";
import {
  useApplication,
  useApplicationConfiguration,
  useApplicationStages,
  useEligibility,
} from "@/hooks/licence-applications/useLicenceApplications";
import { ApiError } from "@/lib/api/client";
import {
  getApiErrorCode,
  getApiErrorMessage,
  isGloballyHandledError,
} from "@/lib/api/error-messages";
import { ageOn, formatCustomerPhone } from "@/lib/customers";
import {
  formatCalendarDate,
  formatDate,
  formatDateTime,
  todayInColombo,
} from "@/lib/dates";
import {
  activationReadiness,
  closePermissions,
  dmtLodgementInput,
  dmtLodgementIssues,
  isOpenStatus,
  normalizeDmtBarcode,
  resolveDetailTab,
  stagesToConfirm,
  type DetailTab,
  type DmtLodgementForm,
  type DmtLodgementIssues,
} from "@/lib/licence-applications";
import { cn } from "@/lib/utils";
import { countryName } from "@/shared/constants/countries";
import { CONDITION_LABELS, GENDER_LABELS } from "@/shared/constants/customers";
import { districtLabel } from "@/shared/constants/districts";
import {
  LICENCE_APPLICATIONS,
  applicationStage,
  customerDetail,
} from "@/shared/constants/pageUrls";
import { TenantPermission } from "@/shared/constants/permissions";
import type { Application } from "@/types/licence-application";
import {
  ApplicantAvatar,
  ApplicationStatusBadge,
} from "@/components/licence-applications/application-badges";
import {
  CloseApplicationDialog,
  type CloseMode,
} from "./close-application-dialog";
import { ChangeClassesDialog } from "./change-classes-dialog";
import { EditLicenceDialog } from "./edit-draft-dialogs";
import { PackageCard } from "./package-card";
import { DocumentsTab } from "./documents-tab";
import { GuidelinesTab } from "./guidelines-tab";
import {
  ActivateDialog,
  HoldDialog,
  ReadinessCard,
  ResumeDialog,
} from "./lifecycle";
import { StudentIdDialog } from "./student-id-card";
import { PaymentsTab } from "./payments-tab";
import { StagesTab } from "./stages-tab";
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
      onSuccess: () =>
        toast.success("Applicant details refreshed from the customer"),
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
            <Link href={customerDetail(application.customer.id)}>
              {application.customer.customerNumber}
            </Link>
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="grid gap-4">
        {s.customerChangedSince && canRefresh && (
          <Alert className={AMBER_ALERT}>
            <AlertTriangleIcon />
            <AlertTitle>
              Customer details changed since this was captured
            </AlertTitle>
            <AlertDescription>
              <Button
                size="sm"
                variant="outline"
                className="mt-1"
                onClick={doRefresh}
                disabled={refresh.isPending}
              >
                <RefreshCwIcon
                  className={refresh.isPending ? "animate-spin" : undefined}
                />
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
            {age !== null && (
              <span className="text-muted-foreground font-normal">
                {" "}
                · {age} years
              </span>
            )}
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
                <span className="text-muted-foreground font-normal">
                  {" "}
                  · {countryName(s.passportCountry)}
                </span>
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
              {s.drivingConditionTypes
                .map((t) => CONDITION_LABELS[t])
                .join(", ")}
            </Field>
          )}
        </dl>
      </CardContent>
    </Card>
  );
};

const DMT_DATE_CODES = new Set(["DMT_APPLICATION_DATE_IN_FUTURE", "INVALID_DATE"]);
const DMT_BARCODE_CODES = new Set(["INVALID_DMT_BARCODE", "DMT_BARCODE_REQUIRES_DATE", "DMT_BARCODE_ALREADY_USED"]);

/** The DMT lodgement (date + barcode): editable while open with APPLICATIONS_MANAGE. */
const DmtLodgementCard = ({
  application,
  canEdit,
}: {
  application: Application;
  canEdit: boolean;
}) => {
  const save = useSetDmtLodgement(application.id);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<DmtLodgementForm>({ date: "", barcode: "" });
  const [issues, setIssues] = useState<DmtLodgementIssues>({});
  const [unchanged, setUnchanged] = useState(false);
  const today = todayInColombo();
  const hasAny = Boolean(application.dmtApplicationDate || application.dmtBarcode);

  const open = () => {
    setForm({ date: application.dmtApplicationDate ?? "", barcode: application.dmtBarcode ?? "" });
    setIssues({});
    setUnchanged(false);
    setEditing(true);
  };

  const send = (next: DmtLodgementForm) => {
    const found = dmtLodgementIssues(next, today);
    setIssues(found);
    if (Object.keys(found).length) return;
    const input = dmtLodgementInput(application, next);
    setUnchanged(!input);
    if (!input) return;
    save.mutate(input, {
      onSuccess: () => {
        toast.success(input.date ? "DMT lodgement saved" : "DMT lodgement cleared");
        setEditing(false);
      },
      onError: (e) => {
        const code = getApiErrorCode(e) ?? "";
        if (DMT_DATE_CODES.has(code)) setIssues({ date: getApiErrorMessage(e) ?? undefined });
        else if (code === "DMT_BARCODE_ALREADY_USED") {
          const other = (e as ApiError).details as { applicationNumber?: unknown } | undefined;
          setIssues({
            barcode:
              typeof other?.applicationNumber === "string"
                ? `Already recorded on ${other.applicationNumber}`
                : "Already recorded on another application in this school",
          });
        } else if (DMT_BARCODE_CODES.has(code)) setIssues({ barcode: getApiErrorMessage(e) ?? undefined });
        else if (!isGloballyHandledError(e)) {
          toast.error(getApiErrorMessage(e));
          setEditing(false);
        }
      },
    });
  };

  // A barcode is only issued at lodgement: it needs the date.
  const barcodeWithoutDate = !form.date && normalizeDmtBarcode(form.barcode) !== "";

  return (
    <Card>
      <CardHeader>
        <CardTitle>DMT lodgement</CardTitle>
        <CardDescription>
          When the application was lodged with the DMT, and the barcode the DMT issued. The date may be before the school
          registration.
        </CardDescription>
        {canEdit && !editing && (
          <CardAction>
            <Button variant="ghost" size="sm" onClick={open}>
              <PencilIcon />
              {hasAny ? "Edit" : "Add"}
            </Button>
          </CardAction>
        )}
      </CardHeader>
      <CardContent>
        {editing ? (
          <form
            className="grid gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              send(form);
            }}
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="grid gap-2">
                <Label htmlFor="dmt-date">Date lodged with DMT (if known)</Label>
                <Input
                  id="dmt-date"
                  type="date"
                  max={today}
                  value={form.date}
                  disabled={save.isPending}
                  onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
                  {...errorProps("dmt-date-error", issues.date)}
                />
                <FieldError
                  id="dmt-date-error"
                  message={issues.date ?? (barcodeWithoutDate ? "Clear the barcode first" : undefined)}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="dmt-barcode">DMT barcode</Label>
                <Input
                  id="dmt-barcode"
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={40}
                  className="font-mono"
                  placeholder={form.date ? "Scan or type" : "Enter the date first"}
                  value={form.barcode}
                  // Kept editable while it holds a value so it can be cleared without a date.
                  disabled={save.isPending || (!form.date && !form.barcode)}
                  onChange={(e) => setForm((f) => ({ ...f, barcode: e.target.value }))}
                  {...errorProps("dmt-barcode-error", issues.barcode)}
                />
                <FieldError id="dmt-barcode-error" message={issues.barcode} />
              </div>
            </div>
            {unchanged && <p className="text-muted-foreground text-sm">Nothing has changed.</p>}
            <div className="flex flex-wrap gap-2">
              <Button type="submit" size="sm" disabled={save.isPending || barcodeWithoutDate}>
                Save
              </Button>
              {hasAny && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => send({ date: "", barcode: "" })}
                  disabled={save.isPending}
                >
                  Clear both
                </Button>
              )}
              <Button type="button" size="sm" variant="outline" onClick={() => setEditing(false)} disabled={save.isPending}>
                Cancel
              </Button>
            </div>
          </form>
        ) : (
          <dl className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-0.5">
              <dt className="text-muted-foreground text-xs">Date lodged</dt>
              <dd className="text-sm font-medium">
                {application.dmtApplicationDate ? formatCalendarDate(application.dmtApplicationDate) : "Not recorded"}
              </dd>
            </div>
            <div className="grid gap-0.5">
              <dt className="text-muted-foreground text-xs">DMT barcode</dt>
              <dd className={cn("text-sm", application.dmtBarcode ? "font-mono font-medium" : "text-muted-foreground")}>
                {application.dmtBarcode ?? "No barcode"}
              </dd>
            </div>
          </dl>
        )}
      </CardContent>
    </Card>
  );
};

export const ApplicationDetailView = ({
  applicationId,
}: {
  applicationId: string;
}) => {
  const { hasPermission, canWrite } = usePermissions();
  const canView = hasPermission(TenantPermission.APPLICATIONS_VIEW);
  const { branchId } = useActiveBranch();
  const query = useApplication(canView ? applicationId : null);
  const configuration = useApplicationConfiguration(
    canView ? applicationId : null,
  );
  // Everyone may see stages; also drives the "confirm with the DMT" notice.
  const stages = useApplicationStages(applicationId, canView);
  // Readiness for activation: only drafts, only for those who can activate.
  const eligibility = useEligibility(
    applicationId,
    query.data?.application.status === "DRAFT" &&
      hasPermission(TenantPermission.APPLICATIONS_MANAGE),
  );
  const [lifecycle, setLifecycle] = useState<
    "activate" | "hold" | "resume" | null
  >(null);
  // Guidelines a refused activation named (highlighted on the Guidelines tab).
  const [requiredKeys, setRequiredKeys] = useState<Set<string>>(new Set());
  const [dialog, setDialog] = useState<"classes" | "licence" | null>(null);
  const [closeMode, setCloseMode] = useState<CloseMode | null>(null);
  const [printing, setPrinting] = useState(false);
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  /** The tab lives in `?tab=` (overview is the default, so it's omitted). */
  const showTab = (tab: DetailTab) => {
    const params = new URLSearchParams(searchParams.toString());
    if (tab === "overview") params.delete("tab");
    else params.set("tab", tab);
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, {
      scroll: false,
    });
  };

  if (!canView) {
    return (
      <NoPermissionState message="Ask your school owner or admin for access to licence applications." />
    );
  }
  if (query.error instanceof ApiError && query.error.status === 404) {
    return (
      <>
        <Crumbs current="Application" />
        <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed p-10 text-center">
          <SearchXIcon className="text-muted-foreground size-6" aria-hidden />
          <p className="font-medium">Application not found</p>
          <p className="text-muted-foreground text-sm">
            It doesn&apos;t exist, or it belongs to a branch you can&apos;t
            access.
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
          <Button
            variant="outline"
            onClick={() => query.refetch()}
            disabled={query.isFetching}
          >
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
  const canViewFinance = hasPermission(
    TenantPermission.APPLICATION_FINANCE_VIEW,
  );
  const canRevisePrice = canWrite(TenantPermission.APPLICATION_PRICE_REVISE);
  const canChangeClasses = open && canManage;
  // Only with finance access and when the backend sent the figures.
  const showPayments = canViewFinance && Boolean(financialSummary);
  // Guideline results show age and height evidence: managers and front desk only.
  const showGuidelines = hasPermission(TenantPermission.APPLICATIONS_MANAGE);
  const canViewPracticalTests = hasPermission(
    TenantPermission.PRACTICAL_TEST_VIEW,
  );
  const visibleTabs: DetailTab[] = [
    "overview",
    "stages",
    "documents",
    ...(showGuidelines ? (["guidelines"] as const) : []),
    ...(showPayments ? (["payments"] as const) : []),
  ];
  const tab = resolveDetailTab(searchParams.get("tab"), visibleTabs);
  const toConfirm = open && stages.data ? stagesToConfirm(stages.data) : 0;
  const canActivate = draft && canManage;
  const canHold = a.status === "ACTIVE" && canManage;
  const canResume = a.status === "ON_HOLD" && canManage;
  // A read: any status, and still allowed while the school is suspended.
  const canPrint = hasPermission(TenantPermission.STUDENT_ID_PRINT);
  const readiness = activationReadiness({
    settlement:
      showPayments && financialSummary ? financialSummary.settlement : null,
    hasPhoto: Boolean(a.applicantSnapshot.photo),
    acknowledgementsMissing: eligibility.data?.acknowledgementsMissing ?? null,
  });
  // The final step lives in Stages → Licence issuance (readiness and the dialog are there).
  const canComplete =
    a.status === "ACTIVE" && canWrite(TenantPermission.APPLICATIONS_COMPLETE);
  const { canCancel, canAbandon } = closePermissions(a.status, {
    canManage,
    canAdmin,
  });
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
            <h2 className="font-mono text-xl font-semibold tracking-tight">
              {a.applicationNumber}
            </h2>
            <ApplicationStatusBadge status={a.status} />
            <ApplicationLabelToggles
              key={a.id}
              applicationId={a.id}
              customerId={a.customer.id}
              labels={a.labels ?? []}
              canEdit={canManage}
            />
          </div>
          <p className="text-muted-foreground text-sm">
            {a.version.applicationType.name} · version {a.version.versionNumber}
          </p>
          <p className="text-muted-foreground text-xs">
            Created {formatDateTime(a.createdAt)} by {a.createdBy.fullName}
          </p>
        </div>
        {(canCancel ||
          canAbandon ||
          canComplete ||
          canActivate ||
          canHold ||
          canResume ||
          canPrint) && (
          <div className="flex flex-wrap gap-2">
            {canActivate && (
              <Button
                onClick={() => setLifecycle("activate")}
                disabled={readiness.blocked}
              >
                <RocketIcon />
                Activate
              </Button>
            )}
            {canHold && (
              <Button variant="outline" onClick={() => setLifecycle("hold")}>
                <PauseIcon />
                Put on hold
              </Button>
            )}
            {canResume && (
              <Button onClick={() => setLifecycle("resume")}>
                <PlayIcon />
                Resume
              </Button>
            )}
            {canComplete && (
              <Button variant="outline" asChild>
                <Link href={applicationStage(a.id, "LICENCE_ISSUANCE")}>
                  <BadgeCheckIcon />
                  Licence issued &amp; complete
                </Link>
              </Button>
            )}
            {canCancel && (
              <Button
                variant="outline"
                className="text-destructive"
                onClick={() => setCloseMode("cancel")}
              >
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
            {canPrint && (
              <Button variant="outline" onClick={() => setPrinting(true)}>
                <IdCardIcon />
                Print Student ID
              </Button>
            )}
          </div>
        )}
      </div>

      {a.status === "ON_HOLD" && (
        <Alert className={AMBER_ALERT}>
          <PauseIcon />
          <AlertTitle>
            On hold{a.heldAt ? ` since ${formatDateTime(a.heldAt)}` : ""}
          </AlertTitle>
          {a.holdReason && <AlertDescription>{a.holdReason}</AlertDescription>}
        </Alert>
      )}

      {a.branch.id !== branchId && (
        // Never switch the user's working branch for this.
        <Alert>
          <BuildingIcon />
          <AlertTitle>
            This application belongs to{" "}
            <span className="font-semibold">{a.branch.name}</span> branch
          </AlertTitle>
        </Alert>
      )}

      {!open && (
        <Alert>
          <InfoIcon />
          <AlertTitle>
            {a.status === "CANCELLED"
              ? "Cancelled"
              : a.status === "ABANDONED"
                ? "Abandoned"
                : "Closed"}{" "}
            — read-only
          </AlertTitle>
          <AlertDescription>
            {a.finalizedAt && `${formatDateTime(a.finalizedAt)}`}
            {a.finalizedBy && ` by ${a.finalizedBy.fullName}`}
            {a.finalizationReason && `. Reason: ${a.finalizationReason}`}
          </AlertDescription>
        </Alert>
      )}

      {warnings.map((w) => (
        <Alert
          key={`${w.code}-${w.vehicleClassCodes.join()}`}
          className={AMBER_ALERT}
        >
          <AlertTriangleIcon />
          <AlertTitle>{w.message}</AlertTitle>
          {w.vehicleClassCodes.length > 0 && (
            <AlertDescription>
              Classes: {w.vehicleClassCodes.join(", ")}
            </AlertDescription>
          )}
        </Alert>
      ))}

      <Tabs value={tab} onValueChange={(v) => showTab(v as DetailTab)}>
        {/* One row on every screen: compact triggers on mobile, and the list
            scrolls sideways if the tabs still don't fit. */}
        <TabsList className="w-full max-w-full justify-start overflow-x-auto scrollbar-none sm:w-fit *:data-[slot=tabs-trigger]:px-1.5 *:data-[slot=tabs-trigger]:text-xs sm:*:data-[slot=tabs-trigger]:px-2 sm:*:data-[slot=tabs-trigger]:text-sm">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          {showGuidelines && (
            <TabsTrigger value="guidelines">Guidelines</TabsTrigger>
          )}
          {showPayments && <TabsTrigger value="payments">Payments</TabsTrigger>}
          <TabsTrigger value="documents">Documents</TabsTrigger>
          <TabsTrigger value="stages">
            Stages
            {toConfirm > 0 && (
              <span className="rounded-full bg-amber-500 px-1.5 text-[0.65rem] leading-4 font-semibold text-white">
                {toConfirm}
              </span>
            )}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="mt-4 grid gap-6">
          {canActivate && (
            <ReadinessCard
              application={a}
              items={readiness.items}
              blocked={readiness.blocked}
              acknowledgementsMissing={
                eligibility.data?.acknowledgementsMissing ?? null
              }
              onShowGuidelines={() => showTab("guidelines")}
              onShowPayments={
                showPayments ? () => showTab("payments") : undefined
              }
              onActivate={() => setLifecycle("activate")}
            />
          )}
          {toConfirm > 0 && (
            <Alert className={AMBER_ALERT}>
              <AlertTriangleIcon />
              <AlertTitle>
                {toConfirm} stage{toConfirm === 1 ? "" : "s"} to confirm with
                the DMT
              </AlertTitle>
              <AlertDescription>
                <Button
                  variant="link"
                  size="sm"
                  className="h-auto p-0"
                  onClick={() => showTab("stages")}
                >
                  Open stages
                  <ArrowRightIcon />
                </Button>
              </AlertDescription>
            </Alert>
          )}
          <div className="grid gap-6">
            <div className="grid gap-6">
              <ApplicantCard application={a} canRefresh={canEditDraft} />

              {showPayments && financialSummary && (
                <PackageCard
                  application={a}
                  summary={financialSummary}
                  canAgreePrice={open && canRevisePrice}
                  footer={
                    <Button
                      variant="link"
                      size="sm"
                      className="h-auto p-0"
                      onClick={() => showTab("payments")}
                    >
                      Payments and history
                      <ArrowRightIcon />
                    </Button>
                  }
                />
              )}

              <Card>
                <CardHeader>
                  <CardTitle>Requested classes</CardTitle>
                  {canChangeClasses && config && (
                    <CardAction>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setDialog("classes")}
                      >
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
                          className={
                            c.status === "WITHDRAWN"
                              ? "text-muted-foreground"
                              : undefined
                          }
                          title={c.vehicleClass.name}
                        >
                          <span
                            className={
                              c.status === "WITHDRAWN"
                                ? "font-mono line-through"
                                : "font-mono"
                            }
                          >
                            {c.vehicleClass.code}
                          </span>
                          <span
                            className={
                              c.status === "WITHDRAWN"
                                ? "font-normal line-through"
                                : "font-normal"
                            }
                          >
                            {c.vehicleClass.name}
                          </span>
                          {c.status === "WITHDRAWN" ? (
                            <span className="font-normal">
                              · withdrawn
                              {c.withdrawnAt
                                ? ` ${formatDate(c.withdrawnAt)}`
                                : ""}
                            </span>
                          ) : (
                            c.status !== "ACTIVE" && (
                              <span className="text-muted-foreground font-normal">
                                · {c.status.toLowerCase()}
                              </span>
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
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setDialog("licence")}
                        >
                          <PencilIcon />
                          {a.existingLicence ? "Edit" : "Add"}
                        </Button>
                      </CardAction>
                    )}
                  </CardHeader>
                  <CardContent>
                    {a.existingLicence ? (
                      <dl className="grid gap-4 sm:grid-cols-3">
                        <Field label="Licence number">
                          {orDash(a.existingLicence.licenceNumber)}
                        </Field>
                        <Field label="Current card issued">
                          {a.existingLicence.currentCardIssuedAt
                            ? formatCalendarDate(
                                a.existingLicence.currentCardIssuedAt,
                              )
                            : "—"}
                        </Field>
                        <Field label="Expires">
                          {a.existingLicence.expiresAt
                            ? formatCalendarDate(a.existingLicence.expiresAt)
                            : "—"}
                        </Field>
                        <div className="sm:col-span-3">
                          <Field label="Classes held">
                            {a.existingLicence.classes.length === 0
                              ? "—"
                              : a.existingLicence.classes
                                  .map(
                                    (c) =>
                                      `${c.vehicleClass.code}${
                                        c.firstObtainedAt
                                          ? ` (since ${formatCalendarDate(c.firstObtainedAt)})`
                                          : ""
                                      }`,
                                  )
                                  .join(", ")}
                          </Field>
                        </div>
                      </dl>
                    ) : (
                      <p className="text-muted-foreground text-sm">
                        Not recorded.
                      </p>
                    )}
                  </CardContent>
                </Card>
              )}

              <DmtLodgementCard application={a} canEdit={open && canManage} />
            </div>

            {/* <div className="grid gap-6">
              {configuration.isPending ? (
                <Skeleton className="h-64 w-full" />
              ) : configuration.isError ? (
                <p className="text-muted-foreground text-sm">Couldn&apos;t load the requirements.</p>
              ) : (
                <>
                  <GuidelinesPanel config={configuration.data} selectedCodes={classCodes} />
                  <WhatYouNeedPanel
                    config={configuration.data}
                    documentsAction={
                      <Button
                        variant="link"
                        size="sm"
                        className="h-auto justify-self-start p-0"
                        onClick={() => showTab("documents")}
                      >
                        Track collection in Documents
                        <ArrowRightIcon />
                      </Button>
                    }
                  />
                </>
              )}
            </div> */}
          </div>
        </TabsContent>

        <TabsContent value="stages" className="mt-4">
          <StagesTab
            applicationId={a.id}
            canConfirm={open && canManage}
            canViewMedical={hasPermission(
              TenantPermission.MEDICAL_ASSESSMENTS_VIEW,
            )}
            canManageMedical={
              open && canWrite(TenantPermission.MEDICAL_ASSESSMENTS_MANAGE)
            }
            canViewScans={hasPermission(TenantPermission.APPLICATIONS_MANAGE)}
            theory={{
              branch: a.branch,
              canView: hasPermission(TenantPermission.THEORY_TRAINING_VIEW),
              canManage:
                open && canWrite(TenantPermission.THEORY_TRAINING_MANAGE),
              canCorrect:
                open && canWrite(TenantPermission.THEORY_TRAINING_CORRECT),
              canOpenSessions:
                hasPermission(TenantPermission.THEORY_TRAINING_VIEW) ||
                hasPermission(TenantPermission.THEORY_TRAINING_TRAIN),
            }}
            writtenTest={{
              canView: hasPermission(TenantPermission.WRITTEN_TEST_VIEW),
              // Capabilities decide per action (on-hold and closed rules); these hide while read-only.
              canManage: canWrite(TenantPermission.WRITTEN_TEST_MANAGE),
              canCorrect: canWrite(TenantPermission.WRITTEN_TEST_CORRECT),
              canAddFee:
                canWrite(TenantPermission.APPLICATION_PRICE_REVISE) &&
                hasPermission(TenantPermission.APPLICATION_FINANCE_VIEW),
              canReopenTheory: canWrite(
                TenantPermission.THEORY_TRAINING_CORRECT,
              ),
            }}
            learnerPermit={{
              canView: hasPermission(TenantPermission.LEARNER_PERMIT_VIEW),
              // Capabilities decide per action; these hide while read-only.
              canManage: canWrite(TenantPermission.LEARNER_PERMIT_MANAGE),
              canCorrect: canWrite(TenantPermission.LEARNER_PERMIT_CORRECT),
              canAddFee:
                canWrite(TenantPermission.APPLICATION_PRICE_REVISE) &&
                hasPermission(TenantPermission.APPLICATION_FINANCE_VIEW),
            }}
            canViewPracticalTests={canViewPracticalTests}
            canViewIssuanceCopy={hasPermission(
              TenantPermission.LICENCE_ISSUANCE_RECORD,
            )}
            practical={{
              canView: hasPermission(TenantPermission.PRACTICAL_TRAINING_VIEW),
              // The class capabilities decide (open application, active class); these hide while read-only.
              canManage: canWrite(TenantPermission.PRACTICAL_TRAINING_MANAGE),
              canCorrect: canWrite(TenantPermission.PRACTICAL_TRAINING_CORRECT),
              canOpenSessions:
                hasPermission(TenantPermission.PRACTICAL_TRAINING_VIEW) ||
                hasPermission(TenantPermission.PRACTICAL_TRAINING_TRAIN),
            }}
          />
        </TabsContent>

        <TabsContent value="documents" className="mt-4">
          <DocumentsTab
            applicationId={a.id}
            canEdit={open && canManage}
            canViewScans={hasPermission(TenantPermission.APPLICATIONS_MANAGE)}
          />
        </TabsContent>

        {showGuidelines && (
          <TabsContent value="guidelines" className="mt-4">
            <GuidelinesTab
              applicationId={a.id}
              customerId={a.customer.id}
              canAcknowledge={open && canManage}
              requiredKeys={requiredKeys}
              onShowOverview={() => showTab("overview")}
            />
          </TabsContent>
        )}

        {showPayments && financialSummary && (
          <TabsContent value="payments" className="mt-4">
            <PaymentsTab application={a} summary={financialSummary} />
          </TabsContent>
        )}
      </Tabs>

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
      <ActivateDialog
        application={a}
        open={canActivate && lifecycle === "activate"}
        onOpenChange={(o) => !o && setLifecycle(null)}
        onMissingAcknowledgements={(keys) => {
          setRequiredKeys(keys);
          showTab("guidelines");
        }}
      />
      <HoldDialog
        application={a}
        open={canHold && lifecycle === "hold"}
        onOpenChange={(o) => !o && setLifecycle(null)}
      />
      <ResumeDialog
        application={a}
        open={canResume && lifecycle === "resume"}
        onOpenChange={(o) => !o && setLifecycle(null)}
      />
      <StudentIdDialog
        applicationId={a.id}
        isDraft={draft}
        open={canPrint && printing}
        onOpenChange={setPrinting}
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
