"use client";

import { useState } from "react";
import { Loader2Icon } from "lucide-react";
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
import { FormErrorAlert } from "@/components/common/form-feedback";
import {
  useUploadCustomerPhoto,
  type PhotoUploadStep,
} from "@/hooks/customers/useCustomerPhoto";
import {
  getApiErrorCode,
  getApiErrorMessage,
  isGloballyHandledError,
} from "@/lib/api/error-messages";
import type { Customer } from "@/types/customer";
import { PhotoPicker, type PickedPhoto } from "./photo-picker";

const STEP_LABELS: Record<PhotoUploadStep, string> = {
  uploading: "Uploading…",
  saving: "Saving…",
};

// The customer changed meanwhile (the hooks refetch): close with a message.
const CLOSING_CODES = new Set(["CUSTOMER_INACTIVE", "CUSTOMER_NOT_FOUND"]);

const PhotoForm = ({
  customer,
  onDone,
  onBusyChange,
}: {
  customer: Customer;
  onDone: () => void;
  onBusyChange: (busy: boolean) => void;
}) => {
  const upload = useUploadCustomerPhoto();
  const [photo, setPhoto] = useState<PickedPhoto | null>(null);

  const save = () => {
    if (!photo) return;
    onBusyChange(true);
    upload.mutate(
      { customerId: customer.id, blob: photo.blob, fileName: photo.fileName },
      {
        onSuccess: () => {
          toast.success(customer.profilePhoto ? "Photo replaced" : "Photo added");
          onDone();
        },
        onError: (error) => {
          const code = getApiErrorCode(error);
          if (isGloballyHandledError(error)) onDone();
          else if (code && CLOSING_CODES.has(code)) {
            toast.error(getApiErrorMessage(error));
            onDone();
          }
          // Others: inline with a retry (the picked photo is kept).
        },
        onSettled: () => onBusyChange(false),
      },
    );
  };

  return (
    <>
      <PhotoPicker value={photo} onChange={setPhoto} disabled={upload.isPending} />
      <FormErrorAlert error={upload.error} />
      <DialogFooter>
        <Button variant="outline" onClick={onDone} disabled={upload.isPending}>
          Cancel
        </Button>
        <Button onClick={save} disabled={!photo || upload.isPending}>
          {upload.isPending && <Loader2Icon className="animate-spin" />}
          {upload.isPending && upload.step
            ? STEP_LABELS[upload.step]
            : upload.error
              ? "Try again"
              : "Save photo"}
        </Button>
      </DialogFooter>
    </>
  );
};

/** Add or replace the customer's photo. */
export const CustomerPhotoDialog = ({
  customer,
  open,
  onOpenChange,
}: {
  customer: Customer;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) => {
  // Don't close mid-upload (the attach would still complete unseen).
  const [busy, setBusy] = useState(false);
  return (
    <Dialog open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{customer.profilePhoto ? "Change photo" : "Add photo"}</DialogTitle>
          <DialogDescription>
            {customer.profilePhoto
              ? "The new photo becomes the current one. Applications already created keep the photo they were made with."
              : "A clear, front-facing photo of the customer."}
          </DialogDescription>
        </DialogHeader>
        {open && (
          <PhotoForm
            key={customer.id}
            customer={customer}
            onDone={() => onOpenChange(false)}
            onBusyChange={setBusy}
          />
        )}
      </DialogContent>
    </Dialog>
  );
};
