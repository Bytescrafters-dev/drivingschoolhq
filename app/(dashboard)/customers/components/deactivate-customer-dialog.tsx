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
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { FieldError, errorProps } from "@/components/common/field-error";
import { FormErrorAlert } from "@/components/common/form-feedback";
import { useDeactivateCustomer } from "@/hooks/customers/useCustomerMutations";
import { isGloballyHandledError } from "@/lib/api/error-messages";
import type { Customer } from "@/types/customer";

const DeactivateBody = ({
  customer,
  onDone,
}: {
  customer: Customer;
  onDone: () => void;
}) => {
  const deactivate = useDeactivateCustomer(customer.id);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | undefined>();

  const submit = () => {
    const value = reason.trim();
    if (!value) {
      setError("Give a reason");
      return;
    }
    setError(undefined);
    deactivate.mutate(value, {
      onSuccess: () => {
        toast.success(`${customer.customerNumber} deactivated`);
        onDone();
      },
      onError: (e) => {
        if (isGloballyHandledError(e)) onDone();
      },
    });
  };

  return (
    <>
      <AlertDialogHeader>
        <AlertDialogTitle>Deactivate {customer.customerNumber}?</AlertDialogTitle>
        <AlertDialogDescription>
          {customer.nameWithInitials} becomes read-only and is hidden from the
          default list. Nothing is deleted, and the identity lookup still finds
          them, so nobody registers them twice. You can reactivate them later.
        </AlertDialogDescription>
      </AlertDialogHeader>
      <div className="grid gap-2">
        <Label htmlFor="deactivate-reason">Reason</Label>
        <Textarea
          id="deactivate-reason"
          rows={2}
          maxLength={500}
          placeholder="e.g. Moved abroad"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          {...errorProps("deactivate-reason-error", error)}
        />
        <FieldError id="deactivate-reason-error" message={error} />
      </div>
      <FormErrorAlert error={deactivate.error} />
      <AlertDialogFooter>
        <AlertDialogCancel disabled={deactivate.isPending}>Cancel</AlertDialogCancel>
        <Button variant="destructive" onClick={submit} disabled={deactivate.isPending}>
          {deactivate.isPending && <Loader2Icon className="animate-spin" />}
          Deactivate
        </Button>
      </AlertDialogFooter>
    </>
  );
};

export const DeactivateCustomerDialog = ({
  customer,
  open,
  onOpenChange,
}: {
  customer: Customer;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) => (
  <AlertDialog open={open} onOpenChange={onOpenChange}>
    <AlertDialogContent>
      {open && (
        <DeactivateBody
          key={customer.id}
          customer={customer}
          onDone={() => onOpenChange(false)}
        />
      )}
    </AlertDialogContent>
  </AlertDialog>
);
