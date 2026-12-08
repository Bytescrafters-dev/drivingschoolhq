"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeftIcon, FilePlusIcon, SearchIcon, UserCheckIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CountryPicker } from "@/components/common/country-picker";
import { FieldError, errorProps } from "@/components/common/field-error";
import { NoPermissionState } from "@/components/common/no-permission-state";
import { useActiveBranch } from "@/components/branches/active-branch-provider";
import { usePermissions } from "@/hooks/auth/usePermissions";
import { useCustomerLookup } from "@/hooks/customers/useCustomers";
import { useCreateCustomer } from "@/hooks/customers/useCustomerMutations";
import { useUploadCustomerPhoto } from "@/hooks/customers/useCustomerPhoto";
import {
  getApiErrorCode,
  getApiErrorMessage,
} from "@/lib/api/error-messages";
import { formatCustomerPhone } from "@/lib/customers";
import {
  CUSTOMERS,
  LICENCE_APPLICATIONS_CREATE,
  REGISTER_NEXT_APPLICATION,
  applicationCreateFor,
  customerDetail,
} from "@/shared/constants/pageUrls";
import { TenantPermission } from "@/shared/constants/permissions";
import type { CustomerLookup, Gender } from "@/types/customer";
import {
  CustomerIdentity,
  CustomerStatusBadge,
  SpecialAssessmentBadge,
} from "@/components/customers/customer-badges";
import {
  CustomerFormView,
  applyCustomerFieldError,
  newCustomerValues,
  normalizePassport,
  toCreateInput,
} from "./customer-form";
import { CustomerAvatar } from "@/components/customers/customer-photo";
import { showCustomerWarnings } from "./customer-warnings";
import { PhotoPicker, type PickedPhoto } from "./photo-picker";

type Prefill = {
  nicNumber?: string;
  passportNumber?: string;
  passportCountry?: string;
  dateOfBirth?: string | null;
  gender?: Gender | null;
};

/** Prefill from the lookup: the NIC when valid (plus its birth date and
 *  gender), otherwise the passport and the country chosen. */
const prefillFrom = (lookup: CustomerLookup, country: string): Prefill =>
  lookup.nic
    ? {
        nicNumber: lookup.nic.number,
        dateOfBirth: lookup.nic.dateOfBirth,
        gender: lookup.nic.gender,
      }
    : {
        passportNumber: lookup.passportNumber ?? undefined,
        passportCountry: country || undefined,
      };

const LookupStep = ({
  onContinue,
  forApplication,
}: {
  onContinue: (prefill: Prefill) => void;
  /** Started from a new application: offer to continue with an existing match. */
  forApplication: boolean;
}) => {
  const [identity, setIdentity] = useState("");
  const [country, setCountry] = useState("");
  const [submitted, setSubmitted] = useState<{ identity: string; country: string } | null>(
    null,
  );
  const [localError, setLocalError] = useState<string | null>(null);
  const lookup = useCustomerLookup(
    submitted?.identity ?? null,
    submitted?.country || null,
  );

  const check = () => {
    const value = identity.trim();
    if (value.length < 5) {
      setLocalError("Enter the full NIC or passport number");
      return;
    }
    setLocalError(null);
    setSubmitted({ identity: value, country });
  };

  const fieldError =
    localError ??
    (getApiErrorCode(lookup.error) === "INVALID_CUSTOMER_IDENTITY"
      ? "Enter the full NIC or passport number (no partial values)"
      : null);
  const otherError =
    lookup.isError && !fieldError ? getApiErrorMessage(lookup.error) : null;
  const matches = lookup.data?.matches ?? [];

  return (
    <div className="grid gap-6">
      <Card>
        <CardHeader>
          <CardTitle>Check the customer&apos;s identity</CardTitle>
          <CardDescription>
            Enter their NIC or passport number first, so nobody is registered
            twice. It searches the whole school, including inactive customers.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_14rem_auto] sm:items-start"
            onSubmit={(e) => {
              e.preventDefault();
              check();
            }}
            noValidate
          >
            <div className="grid gap-2">
              <Label htmlFor="lookup-identity">NIC or passport number</Label>
              <Input
                id="lookup-identity"
                autoComplete="off"
                autoFocus
                className="uppercase placeholder:normal-case"
                placeholder="912345678V, 199123405678 or N1234567"
                value={identity}
                onChange={(e) => setIdentity(e.target.value)}
                {...errorProps("lookup-identity-error", fieldError ?? undefined)}
              />
              <FieldError id="lookup-identity-error" message={fieldError ?? undefined} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="lookup-country">Passport country (optional)</Label>
              <CountryPicker
                id="lookup-country"
                value={country}
                onChange={setCountry}
                allowClear
                placeholder="Any country"
              />
            </div>
            <Button type="submit" className="sm:mt-[1.375rem]" disabled={lookup.isFetching}>
              <SearchIcon />
              {lookup.isFetching ? "Checking…" : "Check"}
            </Button>
          </form>
          {otherError && <p className="text-destructive mt-3 text-sm">{otherError}</p>}
        </CardContent>
      </Card>

      {submitted && lookup.data && !lookup.isFetching && (
        matches.length > 0 ? (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <UserCheckIcon className="size-5" aria-hidden />
                Already a customer
              </CardTitle>
              <CardDescription>
                This identity is already registered. Open the existing customer
                instead of registering again.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-2">
              {matches.map((m) => (
                <div key={m.id} className="grid gap-2">
                <Link
                  href={customerDetail(m.id)}
                  className="hover:bg-accent/50 flex items-start gap-3 rounded-lg border p-3 transition-colors"
                >
                  <CustomerAvatar
                    customerId={m.id}
                    photo={m.profilePhoto}
                    name={m.nameWithInitials}
                  />
                  <span className="grid min-w-0 gap-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm">{m.customerNumber}</span>
                    <span className="font-medium">{m.nameWithInitials}</span>
                    <CustomerStatusBadge status={m.status} />
                    {m.requiresSpecialDrivingAssessment && <SpecialAssessmentBadge />}
                  </span>
                  <span className="text-muted-foreground flex flex-wrap gap-x-3 text-xs">
                    <CustomerIdentity
                      nicNumber={m.nicNumber}
                      passportNumber={m.passportNumber}
                      passportCountry={m.passportCountry}
                    />
                    <span>{formatCustomerPhone(m.phone)}</span>
                    <span>Registered at {m.registeredBranch.name}</span>
                  </span>
                  </span>
                </Link>
                {forApplication && m.status === "ACTIVE" && (
                  <Button asChild size="sm" className="justify-self-start">
                    <Link href={applicationCreateFor(m.id)}>
                      <FilePlusIcon />
                      Start application for {m.customerNumber}
                    </Link>
                  </Button>
                )}
                </div>
              ))}
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardHeader>
              <CardTitle>No existing customer</CardTitle>
              <CardDescription>
                {lookup.data.nic
                  ? "Nobody in your school has this NIC. Date of birth and gender will be filled in from it."
                  : lookup.data.passportNumber
                    ? "Nobody in your school has this passport number."
                    : "No match."}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button
                onClick={() =>
                  onContinue(prefillFrom(lookup.data as CustomerLookup, submitted.country))
                }
              >
                Continue to register
              </Button>
            </CardContent>
          </Card>
        )
      )}
    </div>
  );
};

export const RegisterCustomerFlow = () => {
  const router = useRouter();
  // Only this fixed value is honoured, so `next` can't redirect anywhere else.
  const forApplication =
    useSearchParams().get("next") === REGISTER_NEXT_APPLICATION;
  const { canWrite } = usePermissions();
  const { branch } = useActiveBranch();
  const create = useCreateCustomer();
  const upload = useUploadCustomerPhoto();
  const [prefill, setPrefill] = useState<Prefill | null>(null);
  // Optional; uploaded right after the customer is saved (attach needs the id).
  const [photo, setPhoto] = useState<PickedPhoto | null>(null);

  if (!canWrite(TenantPermission.CUSTOMERS_MANAGE)) {
    return (
      <NoPermissionState message="You can't register customers. Ask your school owner or admin, or check your school's access." />
    );
  }

  if (!prefill) {
    return <LookupStep onContinue={setPrefill} forApplication={forApplication} />;
  }

  return (
    <CustomerFormView
      // Fresh form for each identity.
      key={JSON.stringify(prefill)}
      mode="create"
      defaultValues={newCustomerValues({
        ...prefill,
        passportNumber: prefill.passportNumber
          ? normalizePassport(prefill.passportNumber)
          : undefined,
      })}
      pending={create.isPending || upload.isPending}
      error={create.error}
      submitLabel={
        upload.step === "uploading"
          ? "Uploading photo…"
          : upload.step === "saving"
            ? "Saving photo…"
            : "Register customer"
      }
      onCancel={() =>
        router.push(forApplication ? LICENCE_APPLICATIONS_CREATE : CUSTOMERS)
      }
      header={
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-muted-foreground text-sm">
              Registering at <span className="text-foreground font-medium">{branch?.name}</span>{" "}
              (your working branch). Any branch can serve this customer.
              {forApplication && " After saving, you'll continue the licence application."}
            </p>
            <Button type="button" variant="ghost" size="sm" onClick={() => setPrefill(null)}>
              <ArrowLeftIcon />
              Change identity
            </Button>
          </div>
          <Card>
            <CardHeader>
              <CardTitle>Photo (optional)</CardTitle>
              <CardDescription>
                A clear, front-facing photo. You can also add it later from the
                customer&apos;s page.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <PhotoPicker
                value={photo}
                onChange={setPhoto}
                disabled={create.isPending || upload.isPending}
              />
            </CardContent>
          </Card>
        </>
      }
      onSave={async (values, form) => {
        try {
          const { customer, warnings } = await create.mutateAsync(toCreateInput(values));
          toast.success(`${customer.customerNumber} registered`);
          showCustomerWarnings(warnings);
          if (photo) {
            // The customer exists now; a photo failure doesn't undo that.
            try {
              await upload.mutateAsync({
                customerId: customer.id,
                blob: photo.blob,
                fileName: photo.fileName,
              });
            } catch {
              toast.error("The photo wasn't saved", {
                description: "Add it again from the customer's page.",
                duration: 10_000,
              });
            }
          }
          router.push(
            forApplication
              ? applicationCreateFor(customer.id)
              : customerDetail(customer.id),
          );
        } catch (error) {
          applyCustomerFieldError(form, error);
          // Anything else shows in the form's alert (via `error`).
        }
      }}
    />
  );
};
