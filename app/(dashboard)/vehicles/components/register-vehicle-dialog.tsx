"use client";

import { useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircleIcon } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import {
  FormErrorAlert,
  SubmitButton,
} from "@/components/common/form-feedback";
import { useActiveBranch } from "@/components/branches/active-branch-provider";
import { useBranchProfile } from "@/hooks/branches/useBranchProfile";
import { useRegisterVehicle } from "@/hooks/vehicles/useVehicleMutations";
import { getApiErrorCode } from "@/lib/api/error-messages";
import { settingsBranchProfile } from "@/shared/constants/pageUrls";
import type { Vehicle } from "@/types/vehicle";
import {
  VEHICLE_FIELD_ERROR_CODES,
  VehicleFormFields,
  applyVehicleFieldError,
  emptyVehicleForm,
  toCreateInput,
  vehicleSchema,
  type ClassOption,
  type VehicleForm,
} from "./vehicle-form";

const NeedsLicence = ({ branchId }: { branchId: string }) => (
  <div className="grid gap-3 text-sm">
    <p>
      This branch offers no vehicle classes yet, so vehicles can&apos;t be
      registered to it. Add the branch&apos;s licence and choose its classes
      in the branch profile first.
    </p>
    <Button asChild variant="outline" className="justify-self-start">
      <Link href={settingsBranchProfile(branchId)}>Open branch profile</Link>
    </Button>
  </div>
);

const RegisterForm = ({
  branchId,
  classOptions,
  onDone,
  onRegistered,
  onPlanLimit,
}: {
  branchId: string;
  classOptions: ClassOption[];
  onDone: () => void;
  onRegistered: (vehicle: Vehicle) => void;
  onPlanLimit: (message: string) => void;
}) => {
  const registerVehicle = useRegisterVehicle();
  const [complianceOpen, setComplianceOpen] = useState(false);
  const form = useForm<VehicleForm>({
    resolver: zodResolver(vehicleSchema),
    defaultValues: {
      ...emptyVehicleForm,
      // One class offered: nothing to choose.
      vehicleClass: classOptions.length === 1 ? classOptions[0].code : "",
    },
  });

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      const vehicle = await registerVehicle.mutateAsync(toCreateInput(values));
      onDone();
      onRegistered(vehicle);
    } catch (error) {
      const code = getApiErrorCode(error);
      if (applyVehicleFieldError(form, code)) return;
      if (code === "PLAN_LIMIT_REACHED") {
        onDone();
        onPlanLimit(error instanceof Error ? error.message : "");
      } else if (code === "INVALID_DATE") {
        setComplianceOpen(true);
      }
      // Anything else: the inline alert.
    }
  });

  const code = getApiErrorCode(registerVehicle.error);
  const handled = [...VEHICLE_FIELD_ERROR_CODES, "PLAN_LIMIT_REACHED"];

  return (
    <form onSubmit={onSubmit} className="grid gap-5" noValidate>
      <VehicleFormFields
        form={form}
        classOptions={classOptions}
        showInitialOdometer
        complianceOpen={complianceOpen}
        onComplianceOpenChange={setComplianceOpen}
      />
      {code === "BRANCH_PROFILE_INCOMPLETE" ? (
        <Alert variant="destructive">
          <AlertCircleIcon />
          <AlertTitle>Add this branch&apos;s licence first</AlertTitle>
          <AlertDescription>
            <Link
              href={settingsBranchProfile(branchId)}
              className="underline underline-offset-4"
            >
              Open the branch profile
            </Link>
          </AlertDescription>
        </Alert>
      ) : (
        <FormErrorAlert
          error={handled.includes(code ?? "") ? null : registerVehicle.error}
        />
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <SubmitButton pending={registerVehicle.isPending}>
          Register vehicle
        </SubmitButton>
      </DialogFooter>
    </form>
  );
};

/** Loads the branch's offered classes, then shows the form. */
const RegisterBody = (props: {
  onDone: () => void;
  onRegistered: (vehicle: Vehicle) => void;
  onPlanLimit: (message: string) => void;
}) => {
  const { branchId } = useActiveBranch();
  const profile = useBranchProfile(branchId ?? "");

  if (!branchId) return null;
  if (profile.isPending) {
    return (
      <div className="grid gap-4" aria-busy="true">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-9 w-full" />
        ))}
        <span className="sr-only">Loading</span>
      </div>
    );
  }
  if (profile.isError) {
    return (
      <div className="flex flex-col items-start gap-2 text-sm">
        <p className="text-muted-foreground">
          Couldn&apos;t load this branch&apos;s vehicle classes.
        </p>
        <Button
          variant="outline"
          size="sm"
          onClick={() => profile.refetch()}
          disabled={profile.isFetching}
        >
          Retry
        </Button>
      </div>
    );
  }

  const classOptions = profile.data.offeredVehicleClasses.map((c) => ({
    code: c.code,
    label: `${c.code} — ${c.name}`,
  }));
  if (classOptions.length === 0) return <NeedsLicence branchId={branchId} />;

  return (
    <RegisterForm branchId={branchId} classOptions={classOptions} {...props} />
  );
};

/** Registers a vehicle to the active branch (no branch picker). */
export const RegisterVehicleDialog = ({
  open,
  onOpenChange,
  branchName,
  onRegistered,
  onPlanLimit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  branchName: string;
  onRegistered: (vehicle: Vehicle) => void;
  onPlanLimit: (message: string) => void;
}) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
      <DialogHeader>
        <DialogTitle>Register vehicle</DialogTitle>
        <DialogDescription>
          The vehicle is registered to {branchName}. To register it to another
          branch, switch branch first.
        </DialogDescription>
      </DialogHeader>
      {open && (
        <RegisterBody
          onDone={() => onOpenChange(false)}
          onRegistered={onRegistered}
          onPlanLimit={onPlanLimit}
        />
      )}
    </DialogContent>
  </Dialog>
);
