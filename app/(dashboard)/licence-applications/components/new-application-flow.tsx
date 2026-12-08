"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircleIcon, BanknoteIcon, FileSearchIcon, RefreshCwIcon } from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { FormErrorAlert, SubmitButton } from "@/components/common/form-feedback";
import { NoPermissionState } from "@/components/common/no-permission-state";
import { useActiveBranch } from "@/components/branches/active-branch-provider";
import { CustomerAvatar } from "@/components/customers/customer-photo";
import { usePermissions } from "@/hooks/auth/usePermissions";
import { useCustomer } from "@/hooks/customers/useCustomers";
import { useCreateApplication } from "@/hooks/licence-applications/useApplicationMutations";
import {
  useApplicationOptions,
  useApplicationTypes,
} from "@/hooks/licence-applications/useLicenceApplications";
import { ApiError } from "@/lib/api/client";
import { getApiErrorCode, getApiErrorMessage } from "@/lib/api/error-messages";
import {
  advanceToInput,
  emptyExistingLicence,
  existingLicenceToInput,
  packageToInput,
} from "@/lib/licence-applications";
import { cn, formatLKR } from "@/lib/utils";
import {
  LICENCE_APPLICATIONS,
  applicationDetail,
  customerDetail,
  settingsBranchProfile,
} from "@/shared/constants/pageUrls";
import { TenantPermission } from "@/shared/constants/permissions";
import type { OpenApplicationDetails } from "@/types/licence-application";
import { ClassChecklist } from "./class-checklist";
import { CustomerPicker } from "./customer-picker";
import { draftFormSchema, type DraftFormValues } from "./draft-form-model";
import { ExistingLicenceFields } from "./existing-licence-fields";
import { PackageFields } from "./package-fields";
import {
  emptyPackage,
  packageFormSchema,
  type PackageFormValues,
} from "./package-form-model";
import { GuidelinesPanel, WhatYouNeedPanel } from "./requirements-panels";

/** The customer chosen in step 1 (from search, or `?customerId=`). */
type PickedCustomer = {
  id: string;
  customerNumber: string;
  nameWithInitials: string;
  profilePhoto: { fileId: string; uploadedAt: string } | null;
};

const CLASS_CODES = new Set([
  "VEHICLE_CLASS_NOT_ALLOWED_FOR_APPLICATION_TYPE",
  "VEHICLE_CLASS_NOT_OFFERED_BY_BRANCH",
  "DUPLICATE_VEHICLE_CLASS",
  "VEHICLE_CLASS_REQUIRED",
  "BRANCH_PROFILE_INCOMPLETE",
]);
/** Errors shown on a package field (the rest go to the form alert). */
const PACKAGE_FIELD_ERRORS: Record<string, "price" | "notes" | "advance.amount" | "advance.receivedAt"> = {
  INVALID_AMOUNT: "price",
  APPLICATION_PACKAGE_PRICE_REQUIRED: "price",
  PACKAGE_NOTES_REQUIRED_FOR_ZERO_PRICE: "notes",
  INVALID_PAYMENT_AMOUNT: "advance.amount",
  PAYMENT_EXCEEDS_OUTSTANDING: "advance.amount",
  PAYMENT_DATE_IN_FUTURE: "advance.receivedAt",
};

/** Generated when the form opens; the same one is sent on retry. */
const newRequestId = () => crypto.randomUUID();

const LICENCE_CODES = new Set([
  "INVALID_EXISTING_LICENCE",
  "UNKNOWN_VEHICLE_CLASS",
  "EXISTING_LICENCE_NOT_APPLICABLE",
]);

/** `details.vehicleClassCodes`, when the error names the classes. */
const errorClassCodes = (error: unknown): string[] => {
  const details = error instanceof ApiError ? (error.details as { vehicleClassCodes?: unknown }) : null;
  return Array.isArray(details?.vehicleClassCodes)
    ? details.vehicleClassCodes.filter((c): c is string => typeof c === "string")
    : [];
};

const openApplicationOf = (error: unknown): OpenApplicationDetails | null => {
  if (getApiErrorCode(error) !== "CUSTOMER_HAS_OPEN_APPLICATION") return null;
  const d = (error as ApiError).details as Partial<OpenApplicationDetails> | undefined;
  return d?.applicationId && d.applicationNumber
    ? { applicationId: d.applicationId, applicationNumber: d.applicationNumber, status: d.status! }
    : null;
};

/** Type → classes (→ existing licence) → package → save as draft, for one customer. */
const DraftStep = ({
  customer,
  onChangeCustomer,
}: {
  customer: PickedCustomer;
  onChangeCustomer: () => void;
}) => {
  const router = useRouter();
  const { branch, branchId } = useActiveBranch();
  const { canWrite } = usePermissions();
  const canManageBranches = canWrite(TenantPermission.BRANCHES_MANAGE);
  const canRecordAdvance = canWrite(TenantPermission.APPLICATION_PAYMENTS_RECORD);
  // Kept across retries so a resubmit never records the advance twice.
  const [requestId, setRequestId] = useState(newRequestId);
  const types = useApplicationTypes();
  const [typeId, setTypeId] = useState<string | null>(null);
  const options = useApplicationOptions(typeId);
  const create = useCreateApplication();
  const [staleNotice, setStaleNotice] = useState(false);

  const form = useForm<DraftFormValues>({
    resolver: zodResolver(draftFormSchema),
    defaultValues: { vehicleClassCodes: [], existingLicence: emptyExistingLicence() },
  });
  const selected = form.watch("vehicleClassCodes");
  const pkg = useForm<PackageFormValues>({
    resolver: zodResolver(packageFormSchema),
    defaultValues: emptyPackage(),
  });

  // New options (type picked, branch switched, version republished): keep
  // only the classes that are still allowed and available here.
  useEffect(() => {
    if (!options.data) return;
    const available = new Set(
      options.data.vehicleClasses.filter((c) => c.available !== false).map((c) => c.code),
    );
    const current = form.getValues("vehicleClassCodes");
    const kept = current.filter((code) => available.has(code));
    if (kept.length !== current.length) form.setValue("vehicleClassCodes", kept);
  }, [options.data, form]);

  const chooseType = (id: string) => {
    if (id === typeId) return;
    setTypeId(id);
    setStaleNotice(false);
    create.reset();
    form.reset({ vehicleClassCodes: [], existingLicence: emptyExistingLicence() });
    pkg.reset(emptyPackage());
    setRequestId(newRequestId());
  };

  const savePackage = form.handleSubmit(async (values) => {
    if (!options.data || !typeId) return;
    if (!(await pkg.trigger(undefined, { shouldFocus: true }))) return;
    const p = pkg.getValues();
    const existingLicence = options.data.collectsExistingLicence
      ? existingLicenceToInput(values.existingLicence)
      : null;
    const advancePayment =
      canRecordAdvance && p.hasAdvance ? advanceToInput(p.advance) : undefined;
    try {
      const { application, warnings, advancePayment: advance } = await create.mutateAsync({
        requestId,
        customerId: customer.id,
        applicationTypeId: typeId,
        expectedVersionId: options.data.id,
        vehicleClassCodes: values.vehicleClassCodes,
        ...(existingLicence ? { existingLicence } : {}),
        packagePrice: packageToInput(p.price, p.notes),
        ...(advancePayment ? { advancePayment } : {}),
      });
      const notes = [
        advance &&
          `Advance ${formatLKR(advance.amount)} received${
            advance.receiptNumber ? `, receipt ${advance.receiptNumber}` : ""
          }.`,
        warnings.length > 0 && "Check the notices on the application.",
      ].filter(Boolean);
      toast.success(`${application.applicationNumber} saved as a draft`, {
        description: notes.length ? notes.join(" ") : undefined,
        duration: advance ? 10_000 : undefined,
      });
      router.push(applicationDetail(application.id));
    } catch (error) {
      const code = getApiErrorCode(error);
      if (code && Object.hasOwn(PACKAGE_FIELD_ERRORS, code)) {
        const details = error instanceof ApiError ? (error.details as { outstanding?: unknown }) : null;
        pkg.setError(
          PACKAGE_FIELD_ERRORS[code],
          {
            message:
              code === "PAYMENT_EXCEEDS_OUTSTANDING" && typeof details?.outstanding === "string"
                ? `The advance can be at most ${formatLKR(details.outstanding)}`
                : (getApiErrorMessage(error) ?? undefined),
          },
          { shouldFocus: true },
        );
      } else if (code === "REQUEST_ID_REUSED") {
        setRequestId(newRequestId());
      } else if (code === "APPLICATION_TYPE_VERSION_STALE") {
        // Published while the form was open: show the updated requirements.
        setStaleNotice(true);
        toast.warning("Requirements were updated — please review");
        void options.refetch();
      } else if (code === "APPLICATION_TYPE_NOT_AVAILABLE") {
        setTypeId(null);
      } else if (code && CLASS_CODES.has(code)) {
        const named = errorClassCodes(error);
        form.setError("vehicleClassCodes", {
          message: `${getApiErrorMessage(error)}${named.length ? ` (${named.join(", ")})` : ""}`,
        });
        void options.refetch();
      }
    }
  });

  const code = getApiErrorCode(create.error);
  const openApplication = openApplicationOf(create.error);
  const licenceError = code && LICENCE_CODES.has(code) ? create.error : null;
  const generalError =
    code &&
    (CLASS_CODES.has(code) ||
      LICENCE_CODES.has(code) ||
      Object.hasOwn(PACKAGE_FIELD_ERRORS, code) ||
      code === "APPLICATION_TYPE_VERSION_STALE" ||
      openApplication)
      ? null
      : create.error;

  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    // Show the package errors alongside the class/licence ones; submitting it
    // also makes its fields re-validate as the user corrects them.
    if (typeId && options.data) void pkg.handleSubmit(() => undefined)();
    void savePackage(e);
  };

  return (
    <form onSubmit={onSubmit} className="grid gap-6" noValidate>
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <CustomerAvatar customerId={customer.id} photo={customer.profilePhoto} name={customer.nameWithInitials} />
            <div className="grid">
              <span className="font-medium">{customer.nameWithInitials}</span>
              <Link
                href={customerDetail(customer.id)}
                className="text-muted-foreground font-mono text-xs underline-offset-4 hover:underline"
              >
                {customer.customerNumber}
              </Link>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-muted-foreground text-sm">
              Opening at <span className="text-foreground font-medium">{branch?.name}</span>
            </span>
            <Button type="button" variant="ghost" size="sm" onClick={onChangeCustomer}>
              Change customer
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Application type</CardTitle>
          <CardDescription>The published requirements for the type you choose apply to this application.</CardDescription>
        </CardHeader>
        <CardContent>
          {types.isPending ? (
            <div className="grid gap-2 sm:grid-cols-2" aria-busy="true">
              {Array.from({ length: 4 }, (_, i) => (
                <Skeleton key={i} className="h-20 w-full" />
              ))}
            </div>
          ) : types.isError ? (
            <div className="flex items-center gap-3 text-sm">
              <span className="text-muted-foreground">Couldn&apos;t load application types.</span>
              <Button type="button" variant="outline" size="sm" onClick={() => types.refetch()} disabled={types.isFetching}>
                Retry
              </Button>
            </div>
          ) : types.data.length === 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed p-8 text-center">
              <FileSearchIcon className="text-muted-foreground size-6" aria-hidden />
              <p className="font-medium">Licence applications aren&apos;t available yet</p>
              <p className="text-muted-foreground text-sm">
                No application types have been published. Contact Driving School HQ support.
              </p>
            </div>
          ) : (
            <div role="radiogroup" aria-label="Application type" className="grid gap-2 sm:grid-cols-2">
              {types.data.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="radio"
                  aria-checked={t.id === typeId}
                  onClick={() => chooseType(t.id)}
                  className={cn(
                    "hover:bg-accent/50 focus-visible:ring-ring grid gap-1 rounded-lg border p-3 text-left transition-colors focus-visible:ring-2 focus-visible:outline-none",
                    t.id === typeId && "border-primary bg-primary/5",
                  )}
                >
                  <span className="font-medium">{t.name}</span>
                  {t.description && <span className="text-muted-foreground text-sm">{t.description}</span>}
                </button>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {typeId &&
        (options.isPending ? (
          <Skeleton className="h-64 w-full" />
        ) : options.isError ? (
          <Alert variant="destructive">
            <AlertCircleIcon />
            <AlertTitle>{getApiErrorMessage(options.error)}</AlertTitle>
            <AlertDescription>
              <Button type="button" size="sm" variant="outline" className="mt-1" onClick={() => options.refetch()}>
                Retry
              </Button>
            </AlertDescription>
          </Alert>
        ) : (
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
            <div className="grid gap-6">
              {staleNotice && (
                <Alert>
                  <RefreshCwIcon />
                  <AlertTitle>Requirements were updated — please review</AlertTitle>
                  <AlertDescription>
                    The checklist and guidelines below are the latest published version. Save again when ready.
                  </AlertDescription>
                </Alert>
              )}
              <Card>
                <CardHeader>
                  <CardTitle>Classes</CardTitle>
                  <CardDescription>
                    Classes this type allows. Some may not be offered at {branch?.name}.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <ClassChecklist
                    classes={options.data.vehicleClasses}
                    value={selected}
                    onChange={(codes) =>
                      form.setValue("vehicleClassCodes", codes, { shouldValidate: form.formState.isSubmitted })
                    }
                    branchProfileHref={canManageBranches && branchId ? settingsBranchProfile(branchId) : undefined}
                    error={form.formState.errors.vehicleClassCodes?.message}
                    disabled={create.isPending}
                  />
                </CardContent>
              </Card>

              {options.data.collectsExistingLicence && (
                <Card>
                  <CardHeader>
                    <CardTitle>Existing licence</CardTitle>
                    <CardDescription>The licence the applicant holds now. Everything is optional.</CardDescription>
                  </CardHeader>
                  <CardContent className="grid gap-4">
                    <ExistingLicenceFields form={form} disabled={create.isPending} />
                    <FormErrorAlert error={licenceError} />
                  </CardContent>
                </Card>
              )}

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <BanknoteIcon className="size-4" aria-hidden />
                    Package
                  </CardTitle>
                  <CardDescription>
                    The price agreed with the customer
                    {canRecordAdvance ? ", and any advance they paid now" : ""}. Required to save the draft.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <PackageFields form={pkg} canRecordAdvance={canRecordAdvance} disabled={create.isPending} />
                </CardContent>
              </Card>

              {openApplication ? (
                <Alert variant="destructive">
                  <AlertCircleIcon />
                  <AlertTitle>This customer already has an open application {openApplication.applicationNumber}</AlertTitle>
                  <AlertDescription>
                    <Button asChild size="sm" variant="outline" className="mt-1">
                      <Link href={applicationDetail(openApplication.applicationId)}>
                        Open {openApplication.applicationNumber}
                      </Link>
                    </Button>
                  </AlertDescription>
                </Alert>
              ) : (
                <FormErrorAlert error={generalError} />
              )}

              <div className="flex flex-wrap justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => router.push(LICENCE_APPLICATIONS)}>
                  Cancel
                </Button>
                <SubmitButton pending={create.isPending}>Save as draft</SubmitButton>
              </div>
            </div>
            <div className="grid gap-6">
              <GuidelinesPanel config={options.data} selectedCodes={selected} />
              <WhatYouNeedPanel config={options.data} />
            </div>
          </div>
        ))}
    </form>
  );
};

/** Loads `?customerId=` when the flow is started from a customer. */
const PresetCustomer = ({
  customerId,
  onReady,
  onClear,
}: {
  customerId: string;
  onReady: (customer: PickedCustomer) => void;
  onClear: () => void;
}) => {
  const query = useCustomer(customerId);
  useEffect(() => {
    if (query.data && query.data.status === "ACTIVE") onReady(query.data);
  }, [query.data, onReady]);

  if (query.isPending) return <Skeleton className="h-24 w-full" />;
  const message = query.isError
    ? "That customer couldn't be found."
    : query.data.status !== "ACTIVE"
      ? `${query.data.nameWithInitials} is inactive. Reactivate them before opening an application.`
      : null;
  if (!message) return <Skeleton className="h-24 w-full" />;
  return (
    <Alert>
      <AlertCircleIcon />
      <AlertTitle>{message}</AlertTitle>
      <AlertDescription>
        <Button type="button" size="sm" variant="outline" className="mt-1" onClick={onClear}>
          Choose another customer
        </Button>
      </AlertDescription>
    </Alert>
  );
};

export const NewApplicationFlow = () => {
  const searchParams = useSearchParams();
  const { canWrite } = usePermissions();
  const [presetId, setPresetId] = useState<string | null>(searchParams.get("customerId"));
  const [customer, setCustomer] = useState<PickedCustomer | null>(null);

  if (!canWrite(TenantPermission.APPLICATIONS_MANAGE)) {
    return (
      <NoPermissionState message="You can't open applications. Ask your school owner or admin, or check your school's access." />
    );
  }

  if (customer) {
    return (
      <DraftStep
        key={customer.id}
        customer={customer}
        onChangeCustomer={() => {
          setCustomer(null);
          setPresetId(null);
        }}
      />
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Customer</CardTitle>
        <CardDescription>Applications are opened for an existing customer.</CardDescription>
      </CardHeader>
      <CardContent>
        {presetId ? (
          <PresetCustomer customerId={presetId} onReady={setCustomer} onClear={() => setPresetId(null)} />
        ) : (
          <CustomerPicker onPick={setCustomer} />
        )}
      </CardContent>
    </Card>
  );
};
