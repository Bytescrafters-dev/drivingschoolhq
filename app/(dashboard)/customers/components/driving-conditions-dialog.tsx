"use client";

import { useState } from "react";
import { Loader2Icon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FieldError, errorProps } from "@/components/common/field-error";
import { FormErrorAlert } from "@/components/common/form-feedback";
import { useSetDrivingConditions } from "@/hooks/customers/useCustomerMutations";
import {
  getApiErrorCode,
  getApiErrorMessage,
  isGloballyHandledError,
} from "@/lib/api/error-messages";
import {
  CONDITION_LABELS,
  CONDITION_TYPES,
} from "@/shared/constants/customers";
import type { Customer, DrivingConditionType } from "@/types/customer";

type Row = { selected: boolean; note: string };

const ConditionsForm = ({
  customer,
  onDone,
}: {
  customer: Customer;
  onDone: () => void;
}) => {
  const save = useSetDrivingConditions(customer.id);
  const [rows, setRows] = useState<Record<DrivingConditionType, Row>>(() => {
    const initial = {} as Record<DrivingConditionType, Row>;
    for (const type of CONDITION_TYPES) {
      const existing = customer.drivingConditions.find((c) => c.type === type);
      initial[type] = { selected: Boolean(existing), note: existing?.note ?? "" };
    }
    return initial;
  });
  const tooLong = CONDITION_TYPES.filter(
    (t) => rows[t].selected && rows[t].note.trim().length > 200,
  );

  const set = (type: DrivingConditionType, change: Partial<Row>) =>
    setRows((prev) => ({ ...prev, [type]: { ...prev[type], ...change } }));

  const submit = () => {
    if (tooLong.length > 0) return;
    const conditions = CONDITION_TYPES.filter((t) => rows[t].selected).map((type) => {
      const note = rows[type].note.trim();
      return note ? { type, note } : { type };
    });
    save.mutate(conditions, {
      onSuccess: () => {
        toast.success(
          conditions.length > 0 ? "Driving conditions saved" : "Driving conditions removed",
        );
        onDone();
      },
      onError: (error) => {
        if (isGloballyHandledError(error)) onDone();
        else if (getApiErrorCode(error) === "CUSTOMER_INACTIVE") {
          toast.error(getApiErrorMessage(error));
          onDone();
        }
      },
    });
  };

  return (
    <>
      <div className="grid gap-3">
        {CONDITION_TYPES.map((type) => {
          const id = `cond-${type}`;
          const noteError =
            rows[type].selected && rows[type].note.trim().length > 200
              ? "At most 200 characters"
              : undefined;
          return (
            <div key={type} className="grid gap-2 rounded-lg border p-3">
              <div className="flex items-center gap-3">
                <Checkbox
                  id={id}
                  checked={rows[type].selected}
                  onCheckedChange={(v) => set(type, { selected: v === true })}
                />
                <Label htmlFor={id} className="font-normal">
                  {CONDITION_LABELS[type]}
                </Label>
              </div>
              {rows[type].selected && (
                <div className="grid gap-1 pl-7">
                  <Label htmlFor={`${id}-note`} className="sr-only">
                    Note for {CONDITION_LABELS[type]}
                  </Label>
                  <Input
                    id={`${id}-note`}
                    maxLength={200}
                    placeholder="Short note (optional)"
                    value={rows[type].note}
                    onChange={(e) => set(type, { note: e.target.value })}
                    {...errorProps(`${id}-note-error`, noteError)}
                  />
                  <FieldError id={`${id}-note-error`} message={noteError} />
                </div>
              )}
            </div>
          );
        })}
      </div>
      <FormErrorAlert error={save.error} />
      <DialogFooter>
        <Button variant="outline" onClick={onDone} disabled={save.isPending}>
          Cancel
        </Button>
        <Button onClick={submit} disabled={save.isPending}>
          {save.isPending && <Loader2Icon className="animate-spin" />}
          Save conditions
        </Button>
      </DialogFooter>
    </>
  );
};

/** Replaces the whole set of driving conditions (an empty set is allowed). */
export const DrivingConditionsDialog = ({
  customer,
  open,
  onOpenChange,
}: {
  customer: Customer;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>Driving conditions</DialogTitle>
        <DialogDescription>
          Needs relevant to driving. Any condition means a special driving
          assessment. Short operational notes only — no medical detail.
        </DialogDescription>
      </DialogHeader>
      {open && (
        <ConditionsForm key={customer.id} customer={customer} onDone={() => onOpenChange(false)} />
      )}
    </DialogContent>
  </Dialog>
);
