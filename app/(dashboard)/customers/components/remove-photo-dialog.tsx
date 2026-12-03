"use client";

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
import { useRemoveCustomerPhoto } from "@/hooks/customers/useCustomerMutations";
import {
  getApiErrorCode,
  isGloballyHandledError,
} from "@/lib/api/error-messages";
import type { Customer } from "@/types/customer";

const RemoveBody = ({ customer, onDone }: { customer: Customer; onDone: () => void }) => {
  const remove = useRemoveCustomerPhoto(customer.id);
  return (
    <>
      <AlertDialogHeader>
        <AlertDialogTitle>Remove the photo?</AlertDialogTitle>
        <AlertDialogDescription>
          The photo is removed from {customer.nameWithInitials}&apos;s profile.
          Applications already created keep the photo they were made with.
        </AlertDialogDescription>
      </AlertDialogHeader>
      <FormErrorAlert error={remove.error} />
      <AlertDialogFooter>
        <AlertDialogCancel disabled={remove.isPending}>Cancel</AlertDialogCancel>
        <Button
          variant="destructive"
          disabled={remove.isPending}
          onClick={() =>
            remove.mutate(undefined, {
              onSuccess: () => {
                toast.success("Photo removed");
                onDone();
              },
              onError: (error) => {
                // Already gone, or the customer changed: the hooks refetched.
                if (
                  isGloballyHandledError(error) ||
                  getApiErrorCode(error) === "PROFILE_PHOTO_NOT_SET"
                ) {
                  onDone();
                }
              },
            })
          }
        >
          {remove.isPending && <Loader2Icon className="animate-spin" />}
          Remove photo
        </Button>
      </AlertDialogFooter>
    </>
  );
};

export const RemovePhotoDialog = ({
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
      {open && <RemoveBody key={customer.id} customer={customer} onDone={() => onOpenChange(false)} />}
    </AlertDialogContent>
  </AlertDialog>
);
