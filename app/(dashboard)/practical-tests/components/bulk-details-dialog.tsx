"use client";

import { useState } from "react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { FormErrorAlert, SubmitButton } from "@/components/common/form-feedback";
import { DetailsFields } from "@/components/practical-tests/practical-test-fields";
import { useUpdatePracticalTestDetailsMany } from "@/hooks/practical-tests/usePracticalTestMutations";
import { EMPTY_DETAILS, detailsInput, detailsIssues, type DetailsForm } from "@/lib/practical-tests";

/** The same details on the selected open attempts (empty fields are kept). */
const BulkForm = ({ attemptIds, onDone }: { attemptIds: string[]; onDone: (saved: boolean) => void }) => {
  const update = useUpdatePracticalTestDetailsMany();
  const [form, setForm] = useState<DetailsForm>(EMPTY_DETAILS);
  const [errors, setErrors] = useState<Partial<Record<keyof DetailsForm, string>>>({});
  const [empty, setEmpty] = useState(false);
  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const issues = detailsIssues(form);
        setErrors(issues);
        const input = detailsInput(form);
        setEmpty(Object.keys(input).length === 0);
        if (Object.keys(issues).length || Object.keys(input).length === 0) return;
        update.mutate(
          { attemptIds, ...input },
          {
            onSuccess: (r) => {
              toast.success(`Details saved on ${r.attemptIds.length} appointment${r.attemptIds.length === 1 ? "" : "s"}`);
              onDone(true);
            },
          },
        );
      }}
    >
      <DetailsFields idPrefix="ptbulk" value={form} onChange={setForm} errors={errors} disabled={update.isPending} placeholderKeep />
      {empty && (
        <p role="alert" className="text-destructive text-sm">
          Enter at least one detail to set.
        </p>
      )}
      <FormErrorAlert error={update.error} />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => onDone(false)} disabled={update.isPending}>
          Cancel
        </Button>
        <SubmitButton pending={update.isPending}>Save on {attemptIds.length}</SubmitButton>
      </DialogFooter>
    </form>
  );
};

export const BulkDetailsDialog = ({
  attemptIds,
  open,
  onDone,
}: {
  attemptIds: string[];
  open: boolean;
  /** `saved`: clear the selection. */
  onDone: (saved: boolean) => void;
}) => (
  <Dialog open={open} onOpenChange={(o) => !o && onDone(false)}>
    <DialogContent className="sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>Update details</DialogTitle>
        <DialogDescription>
          Sets the entered details on {attemptIds.length} selected appointment{attemptIds.length === 1 ? "" : "s"} (scheduled or
          awaiting result only). Empty fields are left as they are.
        </DialogDescription>
      </DialogHeader>
      {open && <BulkForm attemptIds={attemptIds} onDone={onDone} />}
    </DialogContent>
  </Dialog>
);
