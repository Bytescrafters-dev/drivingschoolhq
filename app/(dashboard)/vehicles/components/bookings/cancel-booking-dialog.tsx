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
import { FormErrorAlert } from "@/components/common/form-feedback";
import { useCancelBooking } from "@/hooks/vehicles/useBookingMutations";
import {
  getApiErrorMessage,
  isGloballyHandledError,
} from "@/lib/api/error-messages";
import type { AnyBooking, BookingKind } from "@/types/vehicle-booking";

const CancelBody = ({
  kind,
  booking,
  onDone,
}: {
  kind: BookingKind;
  booking: AnyBooking;
  onDone: () => void;
}) => {
  const cancel = useCancelBooking(kind, booking.id);
  const [reason, setReason] = useState("");

  return (
    <>
      <AlertDialogHeader>
        <AlertDialogTitle>Cancel this booking?</AlertDialogTitle>
        <AlertDialogDescription>
          It frees the vehicle for the period. The booking is kept in the
          history as cancelled.
        </AlertDialogDescription>
      </AlertDialogHeader>
      <div className="grid gap-2">
        <Label htmlFor="cancel-reason">Reason (optional)</Label>
        <Textarea
          id="cancel-reason"
          rows={2}
          maxLength={1000}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </div>
      <FormErrorAlert error={cancel.error} />
      <AlertDialogFooter>
        <AlertDialogCancel disabled={cancel.isPending}>Keep booking</AlertDialogCancel>
        <Button
          variant="destructive"
          disabled={cancel.isPending}
          onClick={() =>
            cancel.mutate(reason.trim() || undefined, {
              onSuccess: () => {
                toast.success("Booking cancelled");
                onDone();
              },
              onError: (error) => {
                if (isGloballyHandledError(error)) onDone();
                else if (getApiErrorMessage(error) && error.status === 409) {
                  // Handed over or closed meanwhile: the sheet refetches.
                  toast.error(getApiErrorMessage(error));
                  onDone();
                }
              },
            })
          }
        >
          {cancel.isPending && <Loader2Icon className="animate-spin" />}
          Cancel booking
        </Button>
      </AlertDialogFooter>
    </>
  );
};

export const CancelBookingDialog = ({
  kind,
  booking,
  open,
  onOpenChange,
}: {
  kind: BookingKind;
  booking: AnyBooking;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) => (
  <AlertDialog open={open} onOpenChange={onOpenChange}>
    <AlertDialogContent>
      {open && (
        <CancelBody
          key={booking.id}
          kind={kind}
          booking={booking}
          onDone={() => onOpenChange(false)}
        />
      )}
    </AlertDialogContent>
  </AlertDialog>
);
