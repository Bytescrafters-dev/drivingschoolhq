"use client";

import { useState } from "react";
import { Loader2Icon } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { FormErrorAlert } from "@/components/common/form-feedback";
import { PlanLimitDialog } from "@/components/common/plan-limit-dialog";
import {
  useReactivateVehicle,
  useRetireVehicle,
  useSetVehicleStatus,
} from "@/hooks/vehicles/useVehicleMutations";
import {
  getApiErrorCode,
  getApiErrorMessage,
  isGloballyHandledError,
} from "@/lib/api/error-messages";
import { VEHICLE_STATUS_LABELS } from "@/shared/constants/vehicles";
import type { SettableVehicleStatus, Vehicle } from "@/types/vehicle";
import { OdometerDialog, type OdometerDialogMode } from "./odometer-dialogs";

export const VEHICLE_PLAN_LIMIT = {
  title: "Vehicle limit reached",
  description:
    "Your plan's vehicle limit is reached. Retire a vehicle or upgrade the plan.",
};

const notify = (error: unknown) => {
  if (getApiErrorCode(error) === "BRANCH_CLOSED") {
    toast.error("Reopen the branch first.");
  } else if (!isGloballyHandledError(error)) {
    toast.error(getApiErrorMessage(error));
  }
};

const RetireBody = ({
  vehicle,
  onDone,
}: {
  vehicle: Vehicle;
  onDone: () => void;
}) => {
  const retire = useRetireVehicle();
  return (
    <>
      <AlertDialogHeader>
        <AlertDialogTitle>Retire {vehicle.registrationNumber}?</AlertDialogTitle>
        <AlertDialogDescription>
          It won&apos;t be usable and frees a vehicle seat. Its details and
          odometer history are kept, and it becomes read-only until you
          reactivate it.
        </AlertDialogDescription>
      </AlertDialogHeader>
      <FormErrorAlert error={retire.error} />
      <AlertDialogFooter>
        <AlertDialogCancel disabled={retire.isPending}>Cancel</AlertDialogCancel>
        <Button
          variant="destructive"
          disabled={retire.isPending}
          onClick={() =>
            retire.mutate(vehicle.id, {
              onSuccess: () => {
                toast.success(`${vehicle.registrationNumber} retired`);
                onDone();
              },
              onError: (error) => {
                if (isGloballyHandledError(error)) onDone();
              },
            })
          }
        >
          {retire.isPending && <Loader2Icon className="animate-spin" />}
          Retire
        </Button>
      </AlertDialogFooter>
    </>
  );
};

/**
 * Status, retire, reactivate and odometer actions, shared by the fleet list
 * and the vehicle page. The caller gates them with `canOperate`/`canManage`.
 */
export const useVehicleActions = () => {
  const [odometer, setOdometer] = useState<{
    vehicle: Vehicle;
    mode: OdometerDialogMode;
  } | null>(null);
  const [retiring, setRetiring] = useState<Vehicle | null>(null);
  const [planLimit, setPlanLimit] = useState<string | null>(null);
  const status = useSetVehicleStatus();
  const reactivateMutation = useReactivateVehicle();

  const setStatus = (vehicle: Vehicle, next: SettableVehicleStatus) =>
    status.mutate(
      { id: vehicle.id, status: next },
      {
        onSuccess: () =>
          toast.success(
            `${vehicle.registrationNumber}: ${VEHICLE_STATUS_LABELS[next]}`,
          ),
        onError: notify,
      },
    );

  const reactivate = (vehicle: Vehicle) =>
    reactivateMutation.mutate(vehicle.id, {
      onSuccess: () =>
        toast.success(`${vehicle.registrationNumber} reactivated`),
      onError: (error) => {
        if (getApiErrorCode(error) === "PLAN_LIMIT_REACHED") {
          setPlanLimit(error.message);
        } else {
          notify(error);
        }
      },
    });

  const busyId =
    (status.isPending && status.variables?.id) ||
    (reactivateMutation.isPending && reactivateMutation.variables) ||
    null;

  const dialogs = (
    <>
      <OdometerDialog
        vehicle={odometer?.vehicle ?? null}
        mode={odometer?.mode ?? null}
        onModeChange={(mode) =>
          setOdometer((prev) => (mode && prev ? { ...prev, mode } : null))
        }
      />
      <AlertDialog
        open={retiring !== null}
        onOpenChange={(open) => !open && setRetiring(null)}
      >
        <AlertDialogContent>
          {retiring && (
            <RetireBody
              key={retiring.id}
              vehicle={retiring}
              onDone={() => setRetiring(null)}
            />
          )}
        </AlertDialogContent>
      </AlertDialog>
      <PlanLimitDialog
        {...VEHICLE_PLAN_LIMIT}
        message={planLimit}
        onOpenChange={(open) => !open && setPlanLimit(null)}
      />
    </>
  );

  return {
    recordReading: (vehicle: Vehicle) =>
      setOdometer({ vehicle, mode: "record" }),
    correctReading: (vehicle: Vehicle) =>
      setOdometer({ vehicle, mode: "correct" }),
    setStatus,
    openRetire: setRetiring,
    reactivate,
    showPlanLimit: setPlanLimit,
    busyId,
    dialogs,
  };
};
