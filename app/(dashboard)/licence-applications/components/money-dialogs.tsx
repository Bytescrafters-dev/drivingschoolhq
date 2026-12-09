"use client";

import { useRef, useState, type ReactNode } from "react";
import { Controller, useForm, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { z } from "zod";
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
import { Textarea } from "@/components/ui/textarea";
import { FieldError, errorProps } from "@/components/common/field-error";
import { FormErrorAlert, SubmitButton } from "@/components/common/form-feedback";
import {
  useRecordPayment,
  useRecordRefund,
  useReverseEntry,
  useRevisePrice,
} from "@/hooks/licence-applications/useApplicationMutations";
import { ApiError } from "@/lib/api/client";
import {
  getApiErrorCode,
  getApiErrorMessage,
  isGloballyHandledError,
} from "@/lib/api/error-messages";
import { formatDateTime } from "@/lib/dates";
import {
  amountIssue,
  compareAmounts,
  isZeroAmount,
  moneyFields,
  type HistoryRow,
  type MoneyForm,
} from "@/lib/licence-applications";
import { formatLKR } from "@/lib/utils";
import {
  PAYMENT_METHOD_LABELS,
  PRICE_REASONS,
} from "@/shared/constants/licence-applications";
import type {
  Application,
  FinancialSummary,
  LedgerHistoryItem,
} from "@/types/licence-application";
import { MoneyFields } from "./money-fields";
import { emptyMoneyForm, moneyFormSchema } from "./money-form-model";
import { AmountInput, AmountPreview } from "./package-fields";

// The application changed underneath (closed, gone, branch closed): close.
const CLOSING_CODES = new Set(["INVALID_APPLICATION_TRANSITION", "APPLICATION_NOT_FOUND", "BRANCH_CLOSED"]);

/** Closes on errors handled elsewhere; returns true when it did. */
const closeIfHandled = (error: unknown, onDone: () => void) => {
  if (isGloballyHandledError(error)) {
    onDone();
    return true;
  }
  if (CLOSING_CODES.has(getApiErrorCode(error) ?? "")) {
    toast.error(getApiErrorMessage(error));
    onDone();
    return true;
  }
  return false;
};

const detail = (error: unknown, key: string): string | null => {
  const value = error instanceof ApiError ? (error.details as Record<string, unknown> | undefined)?.[key] : null;
  return typeof value === "string" ? value : null;
};

const newRequestId = () => crypto.randomUUID();

const DialogShell = ({
  open,
  onOpenChange,
  title,
  description,
  wide = false,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: ReactNode;
  wide?: boolean;
  children: ReactNode;
}) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className={`max-h-[90vh] overflow-y-auto ${wide ? "sm:max-w-2xl" : "sm:max-w-md"}`}>
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
      </DialogHeader>
      {/* Mounted per opening: a fresh form and requestId each time. */}
      {open && children}
    </DialogContent>
  </Dialog>
);

/** The limit can change while the dialog is open (after a reload), so read it live. */
const useMoneyResolver = (opts: { max: string | null; overMaxMessage: string; reasonRequired: boolean }) => {
  const latest = useRef(opts);
  latest.current = opts;
  const resolver: Resolver<MoneyForm> = (values, context, options) =>
    zodResolver(moneyFormSchema(latest.current))(values, context, options);
  return resolver;
};

// ── Record payment ─────────────────────────────────────────────────────────

const PaymentForm = ({
  application,
  summary,
  onDone,
}: {
  application: Application;
  summary: FinancialSummary;
  onDone: () => void;
}) => {
  const record = useRecordPayment(application.id);
  // Kept across retries: a resubmit returns the same payment.
  const [requestId, setRequestId] = useState(newRequestId);
  const form = useForm<MoneyForm>({
    resolver: useMoneyResolver({
      max: summary.outstanding,
      overMaxMessage: "More than is still due",
      reasonRequired: false,
    }),
    defaultValues: emptyMoneyForm(),
  });

  const onSubmit = form.handleSubmit((v) => {
    const fields = moneyFields(v);
    if (!fields) return;
    const { at, ...rest } = fields;
    record.mutate(
      { requestId, ...rest, receivedAt: at },
      {
        onSuccess: ({ entry }) => {
          toast.success(`Payment ${formatLKR(entry?.amount ?? rest.amount)} received`, {
            description: entry?.receiptNumber ? `Receipt ${entry.receiptNumber}` : undefined,
            duration: 10_000,
          });
          onDone();
        },
        onError: (e) => {
          const code = getApiErrorCode(e);
          const message = getApiErrorMessage(e) ?? undefined;
          if (code === "PAYMENT_EXCEEDS_OUTSTANDING") {
            const max = detail(e, "outstanding");
            form.setError("amount", {
              message: max ? `More than is still due (at most ${formatLKR(max)})` : message,
            });
          } else if (code === "INVALID_PAYMENT_AMOUNT" || code === "INVALID_AMOUNT") {
            form.setError("amount", { message });
          } else if (code === "PAYMENT_DATE_IN_FUTURE") {
            form.setError("occurredAt", { message });
          } else if (code === "REQUEST_ID_REUSED") {
            setRequestId(newRequestId());
          } else closeIfHandled(e, onDone);
        },
      },
    );
  });

  const code = getApiErrorCode(record.error);
  const onField = ["PAYMENT_EXCEEDS_OUTSTANDING", "INVALID_PAYMENT_AMOUNT", "INVALID_AMOUNT", "PAYMENT_DATE_IN_FUTURE"];
  return (
    <form onSubmit={onSubmit} className="grid gap-5" noValidate>
      <MoneyFields
        form={form}
        idPrefix="pay"
        fill={{ label: "Pay remaining", amount: summary.outstanding }}
        occurredLabel="Received at"
        disabled={record.isPending}
      />
      <FormErrorAlert error={code && onField.includes(code) ? null : record.error} />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone} disabled={record.isPending}>
          Cancel
        </Button>
        <SubmitButton pending={record.isPending}>Record payment</SubmitButton>
      </DialogFooter>
    </form>
  );
};

export const RecordPaymentDialog = ({
  application,
  summary,
  open,
  onOpenChange,
}: {
  application: Application;
  summary: FinancialSummary;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) => (
  <DialogShell
    open={open}
    onOpenChange={onOpenChange}
    wide
    title="Record payment"
    description={`Money actually received for ${application.applicationNumber}. ${formatLKR(summary.outstanding)} is still due.`}
  >
    <PaymentForm application={application} summary={summary} onDone={() => onOpenChange(false)} />
  </DialogShell>
);

// ── Refund ─────────────────────────────────────────────────────────────────

const RefundForm = ({
  application,
  summary,
  onDone,
}: {
  application: Application;
  summary: FinancialSummary;
  onDone: () => void;
}) => {
  const refund = useRecordRefund(application.id);
  const [requestId, setRequestId] = useState(newRequestId);
  const form = useForm<MoneyForm>({
    resolver: useMoneyResolver({
      max: summary.credit,
      overMaxMessage: "More than the customer is owed",
      reasonRequired: true,
    }),
    defaultValues: emptyMoneyForm(),
  });

  const onSubmit = form.handleSubmit((v) => {
    const fields = moneyFields(v);
    if (!fields) return;
    const { at, ...rest } = fields;
    refund.mutate(
      { requestId, ...rest, refundedAt: at, reason: v.reason.trim() },
      {
        onSuccess: ({ entry }) => {
          toast.success(`Refund ${formatLKR(entry?.amount ?? rest.amount)} recorded`);
          onDone();
        },
        onError: (e) => {
          const code = getApiErrorCode(e);
          const message = getApiErrorMessage(e) ?? undefined;
          if (code === "REFUND_EXCEEDS_CREDIT") {
            const max = detail(e, "credit");
            form.setError("amount", {
              message: max ? `More than the customer is owed (at most ${formatLKR(max)})` : message,
            });
          } else if (code === "INVALID_AMOUNT" || code === "INVALID_PAYMENT_AMOUNT") {
            form.setError("amount", { message });
          } else if (code === "PAYMENT_DATE_IN_FUTURE") {
            form.setError("occurredAt", { message });
          } else if (code === "REASON_REQUIRED") {
            form.setError("reason", { message });
          } else if (code === "REQUEST_ID_REUSED") {
            setRequestId(newRequestId());
          } else closeIfHandled(e, onDone);
        },
      },
    );
  });

  const code = getApiErrorCode(refund.error);
  const onField = ["REFUND_EXCEEDS_CREDIT", "INVALID_AMOUNT", "INVALID_PAYMENT_AMOUNT", "PAYMENT_DATE_IN_FUTURE", "REASON_REQUIRED"];
  return (
    <form onSubmit={onSubmit} className="grid gap-5" noValidate>
      <MoneyFields
        form={form}
        idPrefix="refund"
        fill={{ label: "Refund all", amount: summary.credit }}
        occurredLabel="Refunded at"
        reasonLabel="Reason"
        disabled={refund.isPending}
      />
      <FormErrorAlert error={code && onField.includes(code) ? null : refund.error} />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone} disabled={refund.isPending}>
          Cancel
        </Button>
        <SubmitButton pending={refund.isPending}>Record refund</SubmitButton>
      </DialogFooter>
    </form>
  );
};

export const RefundDialog = ({
  application,
  summary,
  open,
  onOpenChange,
}: {
  application: Application;
  summary: FinancialSummary;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) => (
  <DialogShell
    open={open}
    onOpenChange={onOpenChange}
    wide
    title="Refund"
    description={`Money returned to the customer. They're owed ${formatLKR(summary.credit)}.`}
  >
    <RefundForm application={application} summary={summary} onDone={() => onOpenChange(false)} />
  </DialogShell>
);

// ── Change price ───────────────────────────────────────────────────────────

const priceSchema = z
  .object({
    amount: z.string(),
    reasonCode: z.enum(["DISCOUNT", "CORRECTION", "OTHER"]),
    notes: z.string().trim().min(1, "Explain the change").max(1000, "Keep it under 1000 characters"),
  })
  .superRefine((v, ctx) => {
    const issue = amountIssue(v.amount, { allowZero: true });
    if (issue) ctx.addIssue({ code: "custom", path: ["amount"], message: issue });
  });
type PriceValues = z.infer<typeof priceSchema>;

const PriceForm = ({
  application,
  summary,
  onDone,
}: {
  application: Application;
  summary: FinancialSummary;
  onDone: () => void;
}) => {
  const revise = useRevisePrice(application.id);
  const form = useForm<PriceValues>({
    resolver: zodResolver(priceSchema),
    defaultValues: { amount: "", reasonCode: "DISCOUNT", notes: "" },
  });
  const { register, control, watch, setError, formState } = form;
  const errors = formState.errors;
  const amount = watch("amount");
  const valid = !amountIssue(amount, { allowZero: true });
  // Display only: the backend works out the credit.
  const belowCollected = valid && compareAmounts(amount, summary.netCollected) === -1;

  const onSubmit = form.handleSubmit((v) => {
    if (summary.agreedPrice && compareAmounts(v.amount, summary.agreedPrice) === 0) {
      setError("amount", { message: "That's the current price" });
      return;
    }
    revise.mutate(
      {
        // The figures this decision was made on.
        expectedFinancialSequence: summary.financialSequence,
        amount: v.amount.trim(),
        reasonCode: v.reasonCode,
        notes: v.notes.trim(),
      },
      {
        onSuccess: () => {
          toast.success(`Price changed to ${formatLKR(v.amount.trim())}`);
          onDone();
        },
        onError: (e) => {
          const code = getApiErrorCode(e);
          const message = getApiErrorMessage(e) ?? undefined;
          if (code === "PRICE_UNCHANGED" || code === "INVALID_AMOUNT") setError("amount", { message });
          else if (code === "PRICE_BELOW_WAIVED_AMOUNT") {
            const waived = detail(e, "waived");
            setError("amount", {
              message: waived ? `Can't go below the ${formatLKR(waived)} already waived` : message,
            });
          } else if (code === "PACKAGE_NOTES_REQUIRED_FOR_ZERO_PRICE") setError("notes", { message });
          else closeIfHandled(e, onDone);
          // A conflict stays in the alert while the figures reload.
        },
      },
    );
  });

  const code = getApiErrorCode(revise.error);
  const onField = ["PRICE_UNCHANGED", "INVALID_AMOUNT", "PRICE_BELOW_WAIVED_AMOUNT", "PACKAGE_NOTES_REQUIRED_FOR_ZERO_PRICE"];
  return (
    <form onSubmit={onSubmit} className="grid gap-5" noValidate>
      <div className="grid gap-2">
        <Label htmlFor="price-amount">New total</Label>
        <AmountInput
          id="price-amount"
          autoFocus
          disabled={revise.isPending}
          {...errorProps("price-amount-error", errors.amount?.message)}
          {...register("amount")}
        />
        <FieldError id="price-amount-error" message={errors.amount?.message} />
        {!errors.amount && <AmountPreview value={amount} />}
        {belowCollected && (
          <p className="text-xs text-amber-700 dark:text-amber-300">
            Below the {formatLKR(summary.netCollected)} already collected: the customer will be owed
            the difference. Record a refund when the money is returned.
          </p>
        )}
        {valid && isZeroAmount(amount) && (
          <p className="text-muted-foreground text-xs">A free package: say why in the notes.</p>
        )}
      </div>
      <div className="grid gap-2">
        <span className="text-sm font-medium" id="price-reason-label">
          Reason
        </span>
        <Controller
          control={control}
          name="reasonCode"
          render={({ field }) => (
            <RadioGroup
              aria-labelledby="price-reason-label"
              value={field.value}
              onValueChange={field.onChange}
              disabled={revise.isPending}
              className="flex flex-wrap gap-4"
            >
              {PRICE_REASONS.map((r) => (
                <div key={r.value} className="flex items-center gap-2">
                  <RadioGroupItem id={`price-reason-${r.value}`} value={r.value} />
                  <Label htmlFor={`price-reason-${r.value}`} className="font-normal">
                    {r.label}
                  </Label>
                </div>
              ))}
            </RadioGroup>
          )}
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="price-notes">Notes</Label>
        <Textarea
          id="price-notes"
          rows={3}
          maxLength={1000}
          placeholder="e.g. Loyalty discount agreed by the manager"
          disabled={revise.isPending}
          {...errorProps("price-notes-error", errors.notes?.message)}
          {...register("notes")}
        />
        <FieldError id="price-notes-error" message={errors.notes?.message} />
      </div>
      <FormErrorAlert error={code && onField.includes(code) ? null : revise.error} />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone} disabled={revise.isPending}>
          Cancel
        </Button>
        <SubmitButton pending={revise.isPending}>Change price</SubmitButton>
      </DialogFooter>
    </form>
  );
};

export const ChangePriceDialog = ({
  application,
  summary,
  open,
  onOpenChange,
}: {
  application: Application;
  summary: FinancialSummary;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) => (
  <DialogShell
    open={open}
    onOpenChange={onOpenChange}
    title="Change price"
    description={
      <>
        Enter the new total{summary.agreedPrice ? ` (now ${formatLKR(summary.agreedPrice)})` : ""}. No
        money moves; payments and refunds are recorded separately.
      </>
    }
  >
    <PriceForm application={application} summary={summary} onDone={() => onOpenChange(false)} />
  </DialogShell>
);

// ── Reverse an entry ───────────────────────────────────────────────────────

export const ENTRY_LABELS: Record<LedgerHistoryItem["kind"], string> = {
  PAYMENT: "Payment",
  REFUND: "Refund",
  WAIVER: "Waiver",
  REVERSAL: "Reversal",
};

const ReverseForm = ({
  application,
  entry,
  onDone,
}: {
  application: Application;
  entry: LedgerHistoryItem;
  onDone: () => void;
}) => {
  const reverse = useReverseEntry(application.id);
  const [requestId] = useState(newRequestId);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string>();

  const submit = () => {
    const value = reason.trim();
    if (!value) {
      setError("Give a reason");
      return;
    }
    setError(undefined);
    reverse.mutate(
      { entryId: entry.id, requestId, reason: value },
      {
        onSuccess: () => {
          toast.success(`${ENTRY_LABELS[entry.kind]} of ${formatLKR(entry.amount)} reversed`);
          onDone();
        },
        onError: (e) => {
          const code = getApiErrorCode(e);
          if (code === "REASON_REQUIRED") setError(getApiErrorMessage(e) ?? undefined);
          else if (
            code === "LEDGER_ENTRY_ALREADY_REVERSED" ||
            code === "LEDGER_ENTRY_NOT_REVERSIBLE" ||
            code === "LEDGER_ENTRY_NOT_FOUND"
          ) {
            toast.error(getApiErrorMessage(e));
            onDone();
          } else closeIfHandled(e, onDone);
        },
      },
    );
  };

  return (
    <div className="grid gap-5">
      <dl className="bg-muted/50 grid gap-1 rounded-lg p-3 text-sm">
        <div className="flex flex-wrap justify-between gap-2">
          <dt className="font-medium">
            {ENTRY_LABELS[entry.kind]}
            {entry.receiptNumber && <span className="text-muted-foreground font-mono"> · {entry.receiptNumber}</span>}
          </dt>
          <dd className="font-semibold tabular-nums">{formatLKR(entry.amount)}</dd>
        </div>
        <dd className="text-muted-foreground text-xs">
          {entry.method && `${PAYMENT_METHOD_LABELS[entry.method]} · `}
          {formatDateTime(entry.occurredAt)} · recorded by {entry.recordedBy.fullName}
        </dd>
      </dl>
      <p className="text-muted-foreground text-sm">
        For mistakes only (wrong amount, wrong application, entered twice). Money returned to the
        customer is a refund. To fix an amount, reverse it, then record the right one.
      </p>
      <div className="grid gap-2">
        <Label htmlFor="reverse-reason">Reason</Label>
        <Textarea
          id="reverse-reason"
          rows={2}
          maxLength={1000}
          placeholder="e.g. Entered twice"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          disabled={reverse.isPending}
          {...errorProps("reverse-reason-error", error)}
        />
        <FieldError id="reverse-reason-error" message={error} />
      </div>
      <FormErrorAlert error={getApiErrorCode(reverse.error) === "REASON_REQUIRED" ? null : reverse.error} />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone} disabled={reverse.isPending}>
          Keep it
        </Button>
        <Button variant="destructive" onClick={submit} disabled={reverse.isPending}>
          Reverse {formatLKR(entry.amount)}
        </Button>
      </DialogFooter>
    </div>
  );
};

export const ReverseEntryDialog = ({
  application,
  row,
  onOpenChange,
}: {
  application: Application;
  /** Null while closed. */
  row: HistoryRow | null;
  onOpenChange: (open: boolean) => void;
}) => {
  const entry = row?.item as LedgerHistoryItem | undefined;
  return (
    <DialogShell
      open={Boolean(entry)}
      onOpenChange={onOpenChange}
      title={entry ? `Reverse this ${ENTRY_LABELS[entry.kind].toLowerCase()}?` : "Reverse"}
      description="The entry stays on record, cancelled by a reversal for its full amount."
    >
      {entry && <ReverseForm application={application} entry={entry} onDone={() => onOpenChange(false)} />}
    </DialogShell>
  );
};
