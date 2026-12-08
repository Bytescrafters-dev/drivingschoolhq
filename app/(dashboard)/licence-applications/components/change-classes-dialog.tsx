"use client";

import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircleIcon } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { Alert, AlertTitle } from "@/components/ui/alert";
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
import { Textarea } from "@/components/ui/textarea";
import { FieldError, errorProps } from "@/components/common/field-error";
import { FormErrorAlert, SubmitButton } from "@/components/common/form-feedback";
import { useBranchProfile } from "@/hooks/branches/useBranchProfile";
import { useAmendClasses } from "@/hooks/licence-applications/useApplicationMutations";
import { ApiError } from "@/lib/api/client";
import {
  getApiErrorCode,
  getApiErrorMessage,
  isGloballyHandledError,
} from "@/lib/api/error-messages";
import {
  amendmentDiff,
  amountIssue,
  compareAmounts,
  isZeroAmount,
} from "@/lib/licence-applications";
import { formatLKR } from "@/lib/utils";
import type {
  Application,
  ApplicationConfiguration,
  ClassAmendmentInput,
  ConfigVehicleClass,
  FinancialSummary,
} from "@/types/licence-application";
import { ClassChecklist } from "./class-checklist";
import { AmountInput, AmountPreview } from "./package-fields";

const schema = z
  .object({
    codes: z.array(z.string()).min(1, "Keep at least one class, or cancel the application instead"),
    priceMode: z.enum(["same", "new"]),
    newAmount: z.string(),
    priceNotes: z.string().max(1000, "Keep it under 1000 characters"),
    reason: z.string().trim().min(1, "Give a reason").max(1000, "Keep it under 1000 characters"),
    customerRequestNotes: z.string().max(1000, "Keep it under 1000 characters"),
  })
  .superRefine((v, ctx) => {
    if (v.priceMode !== "new") return;
    const issue = amountIssue(v.newAmount, { allowZero: true });
    if (issue) ctx.addIssue({ code: "custom", path: ["newAmount"], message: issue });
    else if (isZeroAmount(v.newAmount) && !v.priceNotes.trim()) {
      ctx.addIssue({ code: "custom", path: ["priceNotes"], message: "Say why the package is now free" });
    }
  });
type Values = z.infer<typeof schema>;

/** Shown on the classes field (the rest go to the form alert). */
const CLASS_ERROR_CODES = new Set([
  "VEHICLE_CLASS_NOT_ALLOWED_FOR_APPLICATION_TYPE",
  "VEHICLE_CLASS_NOT_OFFERED_BY_BRANCH",
  "BRANCH_PROFILE_INCOMPLETE",
  "DUPLICATE_VEHICLE_CLASS",
  "VEHICLE_CLASS_ALREADY_ON_APPLICATION",
  "VEHICLE_CLASS_NOT_ON_APPLICATION",
  "VEHICLE_CLASS_READD_NOT_SUPPORTED",
  "APPLICATION_CLASS_AMENDMENT_NOT_ALLOWED",
  "APPLICATION_LAST_CLASS_WITHDRAWAL",
  "INVALID_CLASS_AMENDMENT",
]);
const PRICE_FIELD_ERRORS: Record<string, "newAmount" | "priceNotes"> = {
  PRICE_UNCHANGED: "newAmount",
  CLASS_AMENDMENT_PRICE_REQUIRED: "newAmount",
  INVALID_AMOUNT: "newAmount",
  PRICE_BELOW_WAIVED_AMOUNT: "newAmount",
  PACKAGE_NOTES_REQUIRED_FOR_ZERO_PRICE: "priceNotes",
};
// The application changed underneath us: close and let the page reload.
const CLOSING_CODES = new Set(["INVALID_APPLICATION_TRANSITION", "APPLICATION_NOT_FOUND", "BRANCH_CLOSED"]);

const errorClassCodes = (error: unknown): string[] => {
  const details = error instanceof ApiError ? (error.details as { vehicleClassCodes?: unknown }) : null;
  return Array.isArray(details?.vehicleClassCodes)
    ? details.vehicleClassCodes.filter((c): c is string => typeof c === "string")
    : [];
};

const codesWith = (application: Application, status: string) =>
  application.vehicleClasses.filter((c) => c.status === status).map((c) => c.vehicleClass.code);

const AmendForm = ({
  application,
  configuration,
  summary,
  canRevisePrice,
  onDone,
}: {
  application: Application;
  configuration: ApplicationConfiguration;
  summary: FinancialSummary | undefined;
  canRevisePrice: boolean;
  onDone: () => void;
}) => {
  const amend = useAmendClasses(application.id);
  // Added classes must be offered by the APPLICATION's branch.
  const profile = useBranchProfile(application.branch.id);
  // Live values: after a conflict the page reloads and the diff follows it.
  const active = codesWith(application, "ACTIVE");
  const completed = codesWith(application, "COMPLETED");
  const withdrawn = codesWith(application, "WITHDRAWN");
  const draft = application.status === "DRAFT";

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      codes: [...active, ...completed],
      priceMode: "same",
      newAmount: "",
      priceNotes: "",
      reason: "",
      customerRequestNotes: "",
    },
  });
  const { register, control, watch, setValue, setError, formState } = form;
  const errors = formState.errors;
  const codes = watch("codes");
  const priceMode = watch("priceMode");
  const newAmount = watch("newAmount");

  if (profile.isPending) return <Skeleton className="h-48 w-full" />;

  const offered = new Set((profile.data?.offeredVehicleClasses ?? []).map((c) => c.code));
  const classes: ConfigVehicleClass[] = configuration.vehicleClasses.map((c) => ({
    ...c,
    available: offered.has(c.code),
    unavailableReason: offered.has(c.code)
      ? null
      : profile.data?.currentLicence
        ? "VEHICLE_CLASS_NOT_OFFERED"
        : "BRANCH_PROFILE_INCOMPLETE",
  }));
  const lockedReasons: Record<string, string> = {};
  for (const code of completed) lockedReasons[code] = "Completed — can't be changed";
  // Re-adding a withdrawn class is only possible while DRAFT.
  if (!draft) {
    for (const code of withdrawn) lockedReasons[code] = "Withdrawn — can't be added back once active";
  }

  const onSubmit = form.handleSubmit((v) => {
    const { add, withdraw } = amendmentDiff(
      active,
      v.codes.filter((code) => !completed.includes(code)),
    );
    if (add.length === 0 && withdraw.length === 0) {
      setError("codes", { message: "Nothing changed. Tick a class to add or untick one to withdraw." });
      return;
    }
    if (
      v.priceMode === "new" &&
      summary?.agreedPrice &&
      compareAmounts(v.newAmount, summary.agreedPrice) === 0
    ) {
      setError("newAmount", { message: "That's the current price. Choose \"Price stays the same\"." });
      return;
    }
    const priceNotes = v.priceNotes.trim();
    const requestNotes = v.customerRequestNotes.trim();
    const input: ClassAmendmentInput = {
      // The latest figures we showed; the backend refuses an out-of-date decision.
      expectedFinancialSequence: summary?.financialSequence ?? application.financialSequence,
      add,
      withdraw,
      reason: v.reason.trim(),
      ...(requestNotes ? { customerRequestNotes: requestNotes } : {}),
      price:
        v.priceMode === "new"
          ? { newAmount: v.newAmount.trim(), ...(priceNotes ? { notes: priceNotes } : {}) }
          : { unchanged: true },
    };
    amend.mutate(input, {
      onSuccess: () => {
        toast.success("Classes updated");
        onDone();
      },
      onError: (e) => {
        const code = getApiErrorCode(e) ?? "";
        const message = getApiErrorMessage(e) ?? undefined;
        if (CLASS_ERROR_CODES.has(code)) {
          const named = errorClassCodes(e);
          setError("codes", { message: `${message}${named.length ? ` (${named.join(", ")})` : ""}` });
        } else if (Object.hasOwn(PRICE_FIELD_ERRORS, code)) {
          setError(PRICE_FIELD_ERRORS[code], { message }, { shouldFocus: true });
        } else if (isGloballyHandledError(e)) {
          onDone();
        } else if (CLOSING_CODES.has(code)) {
          toast.error(message);
          onDone();
        }
        // Conflicts stay in the alert; the figures above reload meanwhile.
      },
    });
  });

  const code = getApiErrorCode(amend.error) ?? "";
  const shownElsewhere = CLASS_ERROR_CODES.has(code) || Object.hasOwn(PRICE_FIELD_ERRORS, code);

  return (
    <form onSubmit={onSubmit} className="grid gap-5" noValidate>
      <div className="grid gap-2">
        <span className="text-sm font-medium">Classes</span>
        <p className="text-muted-foreground text-xs">
          Untick to withdraw (it stays on record, struck through). Tick to add; new classes must be
          offered by {application.branch.name}.
        </p>
        <ClassChecklist
          classes={classes}
          value={codes}
          onChange={(next) => setValue("codes", next, { shouldValidate: formState.isSubmitted })}
          keepCodes={active}
          lockedReasons={lockedReasons}
          error={errors.codes?.message}
          disabled={amend.isPending}
        />
      </div>

      <div className="grid gap-3">
        <span className="text-sm font-medium" id="price-mode-label">
          Package price
          {summary?.agreedPrice && (
            <span className="text-muted-foreground font-normal"> · now {formatLKR(summary.agreedPrice)}</span>
          )}
        </span>
        <Controller
          control={control}
          name="priceMode"
          render={({ field }) => (
            <RadioGroup
              aria-labelledby="price-mode-label"
              value={field.value}
              onValueChange={field.onChange}
              disabled={amend.isPending}
              className="gap-2"
            >
              <div className="flex items-center gap-2">
                <RadioGroupItem id="price-same" value="same" />
                <Label htmlFor="price-same" className="font-normal">
                  Price stays the same
                </Label>
              </div>
              <div className="flex items-center gap-2">
                <RadioGroupItem id="price-new" value="new" disabled={!canRevisePrice} />
                <Label htmlFor="price-new" className="font-normal">
                  New total
                  {!canRevisePrice && (
                    <span className="text-muted-foreground"> (you can&apos;t change prices)</span>
                  )}
                </Label>
              </div>
            </RadioGroup>
          )}
        />
        <p className="text-muted-foreground text-xs">
          Confirm the price every time. It isn&apos;t worked out from the number of classes.
        </p>
        {priceMode === "new" && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid content-start gap-2">
              <Label htmlFor="amend-amount">New total</Label>
              <AmountInput
                id="amend-amount"
                disabled={amend.isPending}
                {...errorProps("amend-amount-error", errors.newAmount?.message)}
                {...register("newAmount")}
              />
              <FieldError id="amend-amount-error" message={errors.newAmount?.message} />
              {!errors.newAmount && <AmountPreview value={newAmount} />}
            </div>
            <div className="grid content-start gap-2">
              <Label htmlFor="amend-price-notes">Price notes (optional)</Label>
              <Textarea
                id="amend-price-notes"
                rows={2}
                maxLength={1000}
                placeholder="e.g. Motorcycle lessons dropped"
                disabled={amend.isPending}
                {...errorProps("amend-price-notes-error", errors.priceNotes?.message)}
                {...register("priceNotes")}
              />
              <FieldError id="amend-price-notes-error" message={errors.priceNotes?.message} />
            </div>
          </div>
        )}
      </div>

      <div className="grid gap-2">
        <Label htmlFor="amend-reason">Reason</Label>
        <Textarea
          id="amend-reason"
          rows={2}
          maxLength={1000}
          placeholder="e.g. Customer no longer wants the motorcycle class"
          disabled={amend.isPending}
          {...errorProps("amend-reason-error", errors.reason?.message)}
          {...register("reason")}
        />
        <FieldError id="amend-reason-error" message={errors.reason?.message} />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="amend-request">Customer&apos;s request (optional)</Label>
        <Textarea
          id="amend-request"
          rows={2}
          maxLength={1000}
          placeholder="e.g. Asked by phone on 7 Dec"
          disabled={amend.isPending}
          {...errorProps("amend-request-error", errors.customerRequestNotes?.message)}
          {...register("customerRequestNotes")}
        />
        <FieldError id="amend-request-error" message={errors.customerRequestNotes?.message} />
      </div>

      <FormErrorAlert error={shownElsewhere ? null : amend.error} />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone} disabled={amend.isPending}>
          Cancel
        </Button>
        <SubmitButton pending={amend.isPending}>Save changes</SubmitButton>
      </DialogFooter>
    </form>
  );
};

/** Every class change (drafts included); confirms the package price. */
export const ChangeClassesDialog = ({
  application,
  configuration,
  summary,
  canRevisePrice,
  open,
  onOpenChange,
}: {
  application: Application;
  configuration: ApplicationConfiguration;
  /** Absent without APPLICATION_FINANCE_VIEW. */
  summary: FinancialSummary | undefined;
  canRevisePrice: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
      <DialogHeader>
        <DialogTitle>Change classes</DialogTitle>
        <DialogDescription>
          The application type, number and requirements stay the same. Every change is recorded with
          its reason.
        </DialogDescription>
      </DialogHeader>
      {open &&
        (summary?.settlement === "UNINITIALIZED" ? (
          <>
            <Alert>
              <AlertCircleIcon />
              <AlertTitle>Agree the package price first, from the Package card.</AlertTitle>
            </Alert>
            <DialogFooter>
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Close
              </Button>
            </DialogFooter>
          </>
        ) : (
          <AmendForm
            key={application.id}
            application={application}
            configuration={configuration}
            summary={summary}
            canRevisePrice={canRevisePrice}
            onDone={() => onOpenChange(false)}
          />
        ))}
    </DialogContent>
  </Dialog>
);
