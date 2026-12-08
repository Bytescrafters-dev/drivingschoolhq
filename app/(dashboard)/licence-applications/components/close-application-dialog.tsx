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
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { FieldError, errorProps } from "@/components/common/field-error";
import { FormErrorAlert } from "@/components/common/form-feedback";
import {
  useAbandonApplication,
  useCancelApplication,
} from "@/hooks/licence-applications/useApplicationMutations";
import { useFinancialSummary } from "@/hooks/licence-applications/useLicenceApplications";
import type { ApiError } from "@/lib/api/client";
import {
  getApiErrorCode,
  getApiErrorMessage,
  isGloballyHandledError,
} from "@/lib/api/error-messages";
import { closingBalance } from "@/lib/licence-applications";
import { formatLKR } from "@/lib/utils";
import type {
  Application,
  CloseApplicationInput,
  FinancialDisposition,
} from "@/types/licence-application";

export type CloseMode = "cancel" | "abandon";

const COPY: Record<CloseMode, { title: string; description: string; action: string; placeholder: string }> = {
  cancel: {
    title: "Cancel",
    description:
      "The application becomes read-only and the customer can open a new one. Nothing is deleted.",
    action: "Cancel application",
    placeholder: "e.g. Created by mistake",
  },
  abandon: {
    title: "Abandon",
    description:
      "Use this when the applicant stopped coming. The application becomes read-only and the customer can open a new one later.",
    action: "Abandon application",
    placeholder: "e.g. No contact for 6 months",
  },
};

/** Money choices offered at closing, from the summary or the backend's `details.allowed`. */
const DISPOSITIONS: FinancialDisposition[] = [
  "KEEP_RECEIVABLE",
  "WAIVE_OUTSTANDING",
  "CREDIT_REFUND_PENDING",
];
const allowedFromError = (error: unknown): FinancialDisposition[] => {
  if (getApiErrorCode(error) !== "APPLICATION_FINANCIAL_DISPOSITION_REQUIRED") return [];
  const allowed = (error as ApiError).details as { allowed?: unknown } | undefined;
  return Array.isArray(allowed?.allowed)
    ? DISPOSITIONS.filter((d) => (allowed.allowed as unknown[]).includes(d))
    : [];
};

const choiceLabel = (d: FinancialDisposition, amount: string | null) => {
  const money = amount ? formatLKR(amount) : "the balance";
  switch (d) {
    case "KEEP_RECEIVABLE":
      return `Keep ${money} as owed`;
    case "WAIVE_OUTSTANDING":
      return `Waive ${money}`;
    case "CREDIT_REFUND_PENDING":
      return `Refund ${money} later`;
  }
};
const CHOICE_HINTS: Record<FinancialDisposition, string> = {
  KEEP_RECEIVABLE: "It stays on record as owed and can still be paid after closing.",
  WAIVE_OUTSTANDING: "The school won't collect it. Recorded as a waiver for the whole amount.",
  CREDIT_REFUND_PENDING:
    "The customer is owed this. Record the refund when the money is returned (or before closing).",
};

// Shown next to their field, or handled by reloading the balance.
const FIELD_CODES = new Set(["REASON_REQUIRED", "APPLICATION_FINANCIAL_CLOSURE_REASON_REQUIRED"]);

const CloseBody = ({
  application,
  mode,
  canViewFinance,
  canWaive,
  onDone,
}: {
  application: Application;
  mode: CloseMode;
  canViewFinance: boolean;
  canWaive: boolean;
  onDone: () => void;
}) => {
  const cancel = useCancelApplication(application.id);
  const abandon = useAbandonApplication(application.id);
  const mutation = mode === "cancel" ? cancel : abandon;
  // Loaded fresh when the dialog opens: the decision is made on this balance.
  const summary = useFinancialSummary(application.id, canViewFinance);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string>();
  const [disposition, setDisposition] = useState<FinancialDisposition | null>(null);
  const [financialReason, setFinancialReason] = useState("");
  const [financialError, setFinancialError] = useState<string>();
  const copy = COPY[mode];

  const balance = closingBalance(summary.data);
  const choices = (
    balance.kind === "none" ? allowedFromError(mutation.error) : balance.choices
  ).filter((d) => d !== "WAIVE_OUTSTANDING" || canWaive);
  const amount = balance.kind === "none" ? null : balance.amount;
  // Default to keeping the receivable (the first choice).
  const chosen = disposition && choices.includes(disposition) ? disposition : (choices[0] ?? null);

  const submit = () => {
    const value = reason.trim();
    const money = financialReason.trim();
    setError(value ? undefined : "Give a reason");
    setFinancialError(chosen && !money ? "Explain the balance decision" : undefined);
    if (!value || (chosen && !money)) return;
    const input: CloseApplicationInput = {
      reason: value,
      expectedFinancialSequence: summary.data?.financialSequence ?? application.financialSequence,
      ...(chosen ? { financialDisposition: chosen, financialReason: money } : {}),
    };
    mutation.mutate(input, {
      onSuccess: () => {
        toast.success(`${application.applicationNumber} ${mode === "cancel" ? "cancelled" : "abandoned"}`);
        onDone();
      },
      onError: (e) => {
        const code = getApiErrorCode(e);
        if (code === "REASON_REQUIRED") setError(getApiErrorMessage(e) ?? undefined);
        else if (code === "APPLICATION_FINANCIAL_CLOSURE_REASON_REQUIRED") {
          setFinancialError(getApiErrorMessage(e) ?? undefined);
        } else if (isGloballyHandledError(e)) onDone();
        else if (code === "INVALID_APPLICATION_TRANSITION") {
          toast.error(getApiErrorMessage(e));
          onDone();
        }
        // Stale balance / disposition errors: the summary reloads (the
        // mutation invalidates it) and the alert asks to confirm again.
      },
    });
  };

  return (
    <>
      <AlertDialogHeader>
        <AlertDialogTitle>
          {copy.title} {application.applicationNumber}?
        </AlertDialogTitle>
        <AlertDialogDescription>{copy.description}</AlertDialogDescription>
      </AlertDialogHeader>

      {canViewFinance && summary.isPending ? (
        <div className="grid gap-2" aria-busy="true">
          <Skeleton className="h-16 w-full" />
          <span className="sr-only">Checking the balance</span>
        </div>
      ) : canViewFinance && summary.isError ? (
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <span className="text-muted-foreground">Couldn&apos;t check the balance.</span>
          <Button size="sm" variant="outline" onClick={() => summary.refetch()} disabled={summary.isFetching}>
            Retry
          </Button>
        </div>
      ) : (
        <>
          <div className="grid gap-2">
            <Label htmlFor="close-reason">Reason</Label>
            <Textarea
              id="close-reason"
              rows={2}
              maxLength={500}
              placeholder={copy.placeholder}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              {...errorProps("close-reason-error", error)}
            />
            <FieldError id="close-reason-error" message={error} />
          </div>

          {choices.length > 0 && (
            <div className="grid gap-3 rounded-lg border p-3">
              <p className="text-sm font-medium" id="close-balance-label">
                {balance.kind === "credit"
                  ? `The customer is owed ${amount ? formatLKR(amount) : "a refund"}`
                  : `${amount ? formatLKR(amount) : "A balance"} is still due`}
              </p>
              <RadioGroup
                aria-labelledby="close-balance-label"
                value={chosen ?? undefined}
                onValueChange={(v) => setDisposition(v as FinancialDisposition)}
                disabled={mutation.isPending}
                className="gap-2"
              >
                {choices.map((d) => (
                  <div key={d} className="flex items-start gap-2">
                    <RadioGroupItem id={`close-${d}`} value={d} className="mt-0.5" />
                    <Label htmlFor={`close-${d}`} className="grid gap-0.5 font-normal">
                      <span>{choiceLabel(d, amount)}</span>
                      <span className="text-muted-foreground text-xs">{CHOICE_HINTS[d]}</span>
                    </Label>
                  </div>
                ))}
              </RadioGroup>
              <div className="grid gap-2">
                <Label htmlFor="close-financial-reason">Why</Label>
                <Textarea
                  id="close-financial-reason"
                  rows={2}
                  maxLength={1000}
                  placeholder={
                    chosen === "WAIVE_OUTSTANDING"
                      ? "e.g. Goodwill — customer moved abroad"
                      : chosen === "CREDIT_REFUND_PENDING"
                        ? "e.g. Refund by bank transfer next week"
                        : "e.g. Will pay the balance next month"
                  }
                  value={financialReason}
                  onChange={(e) => setFinancialReason(e.target.value)}
                  {...errorProps("close-financial-reason-error", financialError)}
                />
                <FieldError id="close-financial-reason-error" message={financialError} />
              </div>
            </div>
          )}

          <FormErrorAlert
            error={
              FIELD_CODES.has(getApiErrorCode(mutation.error) ?? "") ||
              getApiErrorCode(mutation.error) === "INVALID_APPLICATION_TRANSITION"
                ? null
                : mutation.error
            }
          />
        </>
      )}

      <AlertDialogFooter>
        <AlertDialogCancel disabled={mutation.isPending}>Keep it</AlertDialogCancel>
        <Button
          variant="destructive"
          onClick={submit}
          disabled={mutation.isPending || (canViewFinance && !summary.isSuccess) || summary.isFetching}
        >
          {mutation.isPending && <Loader2Icon className="animate-spin" />}
          {copy.action}
        </Button>
      </AlertDialogFooter>
    </>
  );
};

export const CloseApplicationDialog = ({
  application,
  mode,
  canViewFinance,
  canWaive,
  onOpenChange,
}: {
  application: Application;
  /** APPLICATION_FINANCE_VIEW: show the balance and ask about it. */
  canViewFinance: boolean;
  /** APPLICATION_BALANCE_WAIVE. */
  canWaive: boolean;
  /** Null while closed. */
  mode: CloseMode | null;
  onOpenChange: (open: boolean) => void;
}) => (
  <AlertDialog open={mode !== null} onOpenChange={onOpenChange}>
    <AlertDialogContent className="max-h-[90vh] overflow-y-auto">
      {mode && (
        <CloseBody
          key={`${application.id}-${mode}`}
          application={application}
          mode={mode}
          canViewFinance={canViewFinance}
          canWaive={canWaive}
          onDone={() => onOpenChange(false)}
        />
      )}
    </AlertDialogContent>
  </AlertDialog>
);
