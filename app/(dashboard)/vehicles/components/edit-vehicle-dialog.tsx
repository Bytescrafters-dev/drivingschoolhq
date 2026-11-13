"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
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
import { useBranchProfile } from "@/hooks/branches/useBranchProfile";
import { useUpdateVehicle } from "@/hooks/vehicles/useVehicleMutations";
import {
  getApiErrorCode,
  isGloballyHandledError,
} from "@/lib/api/error-messages";
import type { Vehicle } from "@/types/vehicle";
import {
  VEHICLE_FIELD_ERROR_CODES,
  VehicleFormFields,
  applyVehicleFieldError,
  toUpdateInput,
  vehicleSchema,
  vehicleToForm,
  type ClassOption,
  type VehicleForm,
} from "./vehicle-form";

// The edit no longer applies; the hooks refetch.
const CLOSING_CODES: Record<string, string> = {
  VEHICLE_RETIRED: "This vehicle is retired. Reactivate it first.",
  VEHICLE_NOT_FOUND: "Vehicle not found.",
  BRANCH_CLOSED: "Reopen the branch first.",
};

const EditForm = ({
  vehicle,
  classOptions,
  focusCompliance,
  onDone,
}: {
  vehicle: Vehicle;
  classOptions: ClassOption[];
  focusCompliance: boolean;
  onDone: () => void;
}) => {
  const update = useUpdateVehicle(vehicle.id);
  const [complianceOpen, setComplianceOpen] = useState(focusCompliance);
  const [initial] = useState(() => vehicleToForm(vehicle));
  const form = useForm<VehicleForm>({
    resolver: zodResolver(vehicleSchema),
    defaultValues: initial,
  });

  const onSubmit = form.handleSubmit(async (values) => {
    const patch = toUpdateInput(values, initial);
    if (Object.keys(patch).length === 0) {
      onDone();
      return;
    }
    try {
      await update.mutateAsync(patch);
      toast.success("Vehicle updated");
      onDone();
    } catch (error) {
      const code = getApiErrorCode(error);
      if (applyVehicleFieldError(form, code)) return;
      if (code === "INVALID_DATE") {
        setComplianceOpen(true);
      } else if (code && CLOSING_CODES[code]) {
        toast.error(CLOSING_CODES[code]);
        onDone();
      } else if (isGloballyHandledError(error)) {
        onDone();
      }
    }
  });

  const code = getApiErrorCode(update.error);
  const handled = [...VEHICLE_FIELD_ERROR_CODES, ...Object.keys(CLOSING_CODES)];

  return (
    <form onSubmit={onSubmit} className="grid gap-5" noValidate>
      <VehicleFormFields
        form={form}
        classOptions={classOptions}
        showInitialOdometer={false}
        complianceOpen={complianceOpen}
        onComplianceOpenChange={setComplianceOpen}
      />
      <FormErrorAlert error={handled.includes(code ?? "") ? null : update.error} />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <SubmitButton pending={update.isPending}>Save changes</SubmitButton>
      </DialogFooter>
    </form>
  );
};

/** Class options: the home branch's offered classes, plus the current one. */
const EditBody = ({
  vehicle,
  focusCompliance,
  onDone,
}: {
  vehicle: Vehicle;
  focusCompliance: boolean;
  onDone: () => void;
}) => {
  const homeBranchId = vehicle.homeBranch?.id ?? "";
  const profile = useBranchProfile(homeBranchId);

  if (homeBranchId && profile.isPending) {
    return (
      <div className="grid gap-4" aria-busy="true">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-9 w-full" />
        ))}
        <span className="sr-only">Loading</span>
      </div>
    );
  }

  const offered = profile.data?.offeredVehicleClasses ?? [];
  const options: ClassOption[] = offered.map((c) => ({
    code: c.code,
    label: `${c.code} — ${c.name}`,
  }));
  if (!offered.some((c) => c.code === vehicle.vehicleClass.code)) {
    // Rented (outside) vehicles have no home branch to offer classes.
    options.unshift({
      code: vehicle.vehicleClass.code,
      label: `${vehicle.vehicleClass.code} — ${vehicle.vehicleClass.name}${
        homeBranchId ? " (not offered)" : ""
      }`,
    });
  }

  return (
    <EditForm
      vehicle={vehicle}
      classOptions={options}
      focusCompliance={focusCompliance}
      onDone={onDone}
    />
  );
};

export const EditVehicleDialog = ({
  vehicle,
  focus,
  onOpenChange,
}: {
  /** Null while closed. */
  vehicle: Vehicle | null;
  /** "compliance" opens the revenue licence & insurance section. */
  focus?: "details" | "compliance";
  onOpenChange: (open: boolean) => void;
}) => (
  <Dialog open={vehicle !== null} onOpenChange={onOpenChange}>
    <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
      <DialogHeader>
        <DialogTitle>Edit {vehicle?.registrationNumber}</DialogTitle>
        <DialogDescription>
          Only the fields you change are saved.
        </DialogDescription>
      </DialogHeader>
      {vehicle && (
        <EditBody
          key={vehicle.id}
          vehicle={vehicle}
          focusCompliance={focus === "compliance"}
          onDone={() => onOpenChange(false)}
        />
      )}
    </DialogContent>
  </Dialog>
);
