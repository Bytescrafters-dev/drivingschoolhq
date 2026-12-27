"use client";

import { useState } from "react";
import Link from "next/link";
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
import { Checkbox } from "@/components/ui/checkbox";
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
import { closingBalance, closingBalanceFromError } from "@/lib/licence-applications";
import { applicationPayments } from "@/shared/constants/pageUrls";
import { formatLKR } from "@/lib/utils";
import type { Application, CloseApplicationInput } from "@/types/licence-application";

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

// Shown next to their field.
const FIELD_CODES = new Set(["REASON_REQUIRED", "APPLICATION_FINANCIAL_CLOSURE_REASON_REQUIRED"]);
// The case can't close as it stands: say why and close the dialog.
const CLOSE_ON_CODES = new Set(["INVALID_APPLICATION_TRANSITION", "LICENCE_ISSUANCE_RECORDED", "APPLICATION_ALREADY_FINALIZED"]);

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
  const [waive, setWaive] = useState(false);
  const [financialReason, setFinancialReason] = useState("");
  const [financialError, setFinancialError] = useState<string>();
  const copy = COPY[mode];

  // From the summary, or (staff without finance view) from the refusal's details.
  const fromSummary = closingBalance(summary.data);
  const balance =
    fromSummary.kind === "none"
      ? closingBalanceFromError(getApiErrorCode(mutation.error), (mutation.error as ApiError | null)?.details)
      : fromSummary;
  const amount = balance.kind === "none" || !balance.amount ? null : formatLKR(balance.amount);
  // Strict settlement: credit must be refunded first; money owed is collected first or waived here.
  const blocked = balance.kind === "credit" || (balance.kind === "outstanding" && !(canWaive && waive));

  const submit = () => {
    const value = reason.trim();
    const money = financialReason.trim();
    setError(value ? undefined : "Give a reason");
    const waiving = balance.kind === "outstanding" && waive;
    setFinancialError(waiving && !money ? "Explain why the balance is waived" : undefined);
    if (!value || (waiving && !money) || blocked) return;
    const input: CloseApplicationInput = {
      reason: value,
      expectedFinancialSequence: summary.data?.financialSequence ?? application.financialSequence,
      ...(waiving ? { financialDisposition: "WAIVE_OUTSTANDING" as const, financialReason: money } : {}),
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
        else if (code && CLOSE_ON_CODES.has(code)) {
          toast.error(getApiErrorMessage(e));
          onDone();
        }
        // Balance errors: the summary reloads (the mutation invalidates it) and the
        // dialog shows what's owed.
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

          {balance.kind === "credit" && (
            <div className="grid gap-2 rounded-lg border p-3 text-sm">
              <p className="font-medium">The customer is owed {amount ?? "a refund"}</p>
              <p className="text-muted-foreground text-xs">
                Refund it first: an application can&apos;t close while money is owed back.
              </p>
              <Link href={applicationPayments(application.id)} className="text-xs underline underline-offset-4" onClick={onDone}>
                Go to Payments
              </Link>
            </div>
          )}

          {balance.kind === "outstanding" && (
            <div className="grid gap-3 rounded-lg border p-3">
              <p className="text-sm font-medium">{amount ?? "A balance"} is still owed</p>
              <p className="text-muted-foreground text-xs">
                Record the payment first
                {canWaive ? ", or waive it here (recorded as a waiver for the whole amount)." : ". Someone who can waive balances can also waive it here."}
              </p>
              <Link href={applicationPayments(application.id)} className="text-xs underline underline-offset-4" onClick={onDone}>
                Record the payment in Payments
              </Link>
              {canWaive && (
                <>
                  <div className="flex items-start gap-2">
                    <Checkbox
                      id="close-waive"
                      checked={waive}
                      onCheckedChange={(v) => setWaive(v === true)}
                      disabled={mutation.isPending}
                      className="mt-0.5"
                    />
                    <Label htmlFor="close-waive" className="font-normal">
                      Waive {amount ?? "the balance"} and close
                    </Label>
                  </div>
                  {waive && (
                    <div className="grid gap-2">
                      <Label htmlFor="close-financial-reason">Why is it waived?</Label>
                      <Textarea
                        id="close-financial-reason"
                        rows={2}
                        maxLength={500}
                        placeholder="e.g. Goodwill — customer moved abroad"
                        value={financialReason}
                        onChange={(e) => setFinancialReason(e.target.value)}
                        {...errorProps("close-financial-reason-error", financialError)}
                      />
                      <FieldError id="close-financial-reason-error" message={financialError} />
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          <FormErrorAlert
            error={
              FIELD_CODES.has(getApiErrorCode(mutation.error) ?? "") ||
              CLOSE_ON_CODES.has(getApiErrorCode(mutation.error) ?? "") ||
              // Shown as the balance box above.
              balance.kind !== "none"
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
          disabled={mutation.isPending || blocked || (canViewFinance && !summary.isSuccess) || summary.isFetching}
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
