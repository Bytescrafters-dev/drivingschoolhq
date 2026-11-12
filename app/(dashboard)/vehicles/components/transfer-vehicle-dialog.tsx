"use client";

import { useState } from "react";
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
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Skeleton } from "@/components/ui/skeleton";
import { FormErrorAlert } from "@/components/common/form-feedback";
import { useActiveBranch } from "@/components/branches/active-branch-provider";
import { useBranches } from "@/hooks/branches/useBranches";
import { useTransferVehicle } from "@/hooks/vehicles/useVehicleMutations";
import {
  getApiErrorCode,
  isGloballyHandledError,
} from "@/lib/api/error-messages";
import { cn } from "@/lib/utils";
import type { Vehicle } from "@/types/vehicle";
import { Loader2Icon } from "lucide-react";

const TransferBody = ({
  vehicle,
  onDone,
}: {
  vehicle: Vehicle;
  onDone: () => void;
}) => {
  const branches = useBranches(false);
  const transfer = useTransferVehicle(vehicle.id);
  const { branches: workable, setActiveBranch } = useActiveBranch();
  const [targetId, setTargetId] = useState("");
  const code = vehicle.vehicleClass.code;

  if (branches.isPending) {
    return (
      <div className="grid gap-2" aria-busy="true">
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} className="h-12 w-full" />
        ))}
        <span className="sr-only">Loading branches</span>
      </div>
    );
  }
  if (branches.isError) {
    return (
      <div className="flex flex-col items-start gap-2 text-sm">
        <p className="text-muted-foreground">Couldn&apos;t load branches.</p>
        <Button
          variant="outline"
          size="sm"
          onClick={() => branches.refetch()}
          disabled={branches.isFetching}
        >
          Retry
        </Button>
      </div>
    );
  }

  // Your ACTIVE branches except the current home branch.
  const options = branches.data.items
    .filter((b) => b.status === "ACTIVE" && b.id !== vehicle.homeBranch?.id)
    .map((b) => {
      const reason = !b.profile.grade
        ? "No licence yet"
        : b.profile.offeredVehicleClasses.includes(code)
          ? null
          : `Doesn't offer class ${code}`;
      return { branch: b, reason };
    });
  const target = options.find((o) => o.branch.id === targetId && !o.reason);

  const submit = () => {
    if (!target) return;
    const name = target.branch.name;
    const id = target.branch.id;
    transfer.mutate(id, {
      onSuccess: () => {
        onDone();
        toast.success(`${vehicle.registrationNumber} moved to ${name}`, {
          action: workable.some((b) => b.id === id)
            ? { label: `Switch to ${name}`, onClick: () => setActiveBranch(id) }
            : undefined,
        });
      },
      onError: (error) => {
        if (isGloballyHandledError(error)) onDone();
        else if (
          ["VEHICLE_RETIRED", "VEHICLE_NOT_FOUND"].includes(
            getApiErrorCode(error) ?? "",
          )
        ) {
          onDone();
          toast.error("This vehicle changed. It has been reloaded.");
        }
        // Others (class not offered, no licence, branch gone): inline;
        // the hook refetches the branches so the options update.
      },
    });
  };

  return (
    <>
      {options.length === 0 ? (
        <p className="text-muted-foreground rounded-lg border border-dashed p-6 text-center text-sm">
          You have no other open branch to move it to.
        </p>
      ) : (
        <RadioGroup
          value={targetId}
          onValueChange={setTargetId}
          aria-label="Move to branch"
          className="max-h-72 gap-2 overflow-y-auto"
        >
          {options.map(({ branch, reason }) => (
            <Label
              key={branch.id}
              htmlFor={`transfer-${branch.id}`}
              className={cn(
                "flex items-start gap-3 rounded-lg border p-3 font-normal",
                reason
                  ? "cursor-not-allowed opacity-60"
                  : "has-data-[state=checked]:border-primary has-data-[state=checked]:bg-primary/5 cursor-pointer",
              )}
            >
              <RadioGroupItem
                id={`transfer-${branch.id}`}
                value={branch.id}
                disabled={Boolean(reason)}
                className="mt-0.5"
              />
              <span className="grid gap-0.5">
                <span className="font-medium">{branch.name}</span>
                {reason && (
                  <span className="text-muted-foreground text-xs">{reason}</span>
                )}
              </span>
            </Label>
          ))}
        </RadioGroup>
      )}
      <FormErrorAlert error={transfer.error} />
      <DialogFooter>
        <Button variant="outline" onClick={onDone} disabled={transfer.isPending}>
          Cancel
        </Button>
        <Button onClick={submit} disabled={!target || transfer.isPending}>
          {transfer.isPending && <Loader2Icon className="animate-spin" />}
          Move vehicle
        </Button>
      </DialogFooter>
    </>
  );
};

/** Permanently moves the vehicle's home branch. */
export const TransferVehicleDialog = ({
  vehicle,
  onOpenChange,
}: {
  vehicle: Vehicle | null;
  onOpenChange: (open: boolean) => void;
}) => (
  <Dialog open={vehicle !== null} onOpenChange={onOpenChange}>
    <DialogContent className="sm:max-w-md">
      <DialogHeader>
        <DialogTitle>Transfer {vehicle?.registrationNumber}</DialogTitle>
        <DialogDescription>
          This permanently moves the vehicle to another branch. The target
          branch must offer class {vehicle?.vehicleClass.code}.
        </DialogDescription>
      </DialogHeader>
      {vehicle && (
        <TransferBody
          key={vehicle.id}
          vehicle={vehicle}
          onDone={() => onOpenChange(false)}
        />
      )}
    </DialogContent>
  </Dialog>
);
