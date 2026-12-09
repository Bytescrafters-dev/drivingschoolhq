"use client";

import { useState, type ReactNode } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { BanknoteIcon, HandCoinsIcon } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { FieldError, errorProps } from "@/components/common/field-error";
import { FormErrorAlert, SubmitButton } from "@/components/common/form-feedback";
import { SettlementBadge } from "@/components/licence-applications/application-badges";
import { useAgreePackagePrice } from "@/hooks/licence-applications/useApplicationMutations";
import {
  getApiErrorCode,
  getApiErrorMessage,
  isGloballyHandledError,
} from "@/lib/api/error-messages";
import {
  amountIssue,
  compareAmounts,
  isPositiveAmount,
  isZeroAmount,
  packageToInput,
} from "@/lib/licence-applications";
import { formatLKR } from "@/lib/utils";
import type { Application, FinancialSummary } from "@/types/licence-application";
import { AmountInput, AmountPreview } from "./package-fields";

const Figure = ({
  label,
  value,
  note,
  emphasis = false,
}: {
  label: string;
  value: string;
  note?: string;
  emphasis?: boolean;
}) => (
  <div className="grid gap-1">
    <dt className="text-muted-foreground text-xs">{label}</dt>
    <dd className={emphasis ? "text-base font-semibold tabular-nums" : "text-sm font-medium tabular-nums"}>
      {value}
      {note && <div className="text-muted-foreground text-xs font-normal">{note}</div>}
    </dd>
  </div>
);

/** The money position. Every figure comes from the backend as-is. */
export const PackageCard = ({
  application,
  summary,
  canAgreePrice,
  footer,
}: {
  application: Application;
  summary: FinancialSummary;
  /** APPLICATION_PRICE_REVISE and the application is open. */
  canAgreePrice: boolean;
  /** Actions or links under the figures. */
  footer?: ReactNode;
}) => {
  const noPrice = summary.settlement === "UNINITIALIZED" || summary.agreedPrice === null;
  const owed = isPositiveAmount(summary.outstanding);
  const credit = isPositiveAmount(summary.credit);
  const priceChanged =
    summary.originalPrice !== null &&
    summary.agreedPrice !== null &&
    compareAmounts(summary.originalPrice, summary.agreedPrice) !== 0;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2">
          <BanknoteIcon className="size-4" aria-hidden />
          Package
          <SettlementBadge summary={summary} />
        </CardTitle>
        {noPrice && (
          <CardDescription>
            This draft was saved before package prices existed. Agree the price before taking
            payments or changing classes.
          </CardDescription>
        )}
        {noPrice && canAgreePrice && (
          <CardAction>
            <AgreePriceButton application={application} />
          </CardAction>
        )}
      </CardHeader>
      {!noPrice && summary.agreedPrice !== null && (
        <CardContent>
          <dl className="grid gap-4 sm:grid-cols-3">
            <Figure
              label="Agreed price"
              value={formatLKR(summary.agreedPrice)}
              note={priceChanged && summary.originalPrice ? `Originally ${formatLKR(summary.originalPrice)}` : undefined}
            />
            <Figure label="Collected" value={formatLKR(summary.netCollected)} />
            {credit ? (
              <Figure label="Refund due" value={formatLKR(summary.credit)} emphasis />
            ) : (
              <Figure label="Outstanding" value={formatLKR(summary.outstanding)} emphasis={owed} />
            )}
            {isPositiveAmount(summary.waived) && (
              <Figure label="Waived" value={formatLKR(summary.waived)} />
            )}
          </dl>
        </CardContent>
      )}
      {footer && <CardContent className="flex flex-wrap gap-2 border-t pt-4">{footer}</CardContent>}
    </Card>
  );
};

// ── Agree price (drafts saved before pricing) ──────────────────────────────

const agreeSchema = z
  .object({
    amount: z.string(),
    notes: z.string().max(1000, "Keep it under 1000 characters"),
  })
  .superRefine((v, ctx) => {
    const issue = amountIssue(v.amount, { allowZero: true });
    if (issue) ctx.addIssue({ code: "custom", path: ["amount"], message: issue });
    else if (isZeroAmount(v.amount) && !v.notes.trim()) {
      ctx.addIssue({ code: "custom", path: ["notes"], message: "Say why the package is free" });
    }
  });
type AgreeValues = z.infer<typeof agreeSchema>;

const AgreePriceForm = ({ application, onDone }: { application: Application; onDone: () => void }) => {
  const agree = useAgreePackagePrice(application.id);
  const form = useForm<AgreeValues>({
    resolver: zodResolver(agreeSchema),
    defaultValues: { amount: "", notes: "" },
  });
  const { register, watch, setError, formState } = form;
  const errors = formState.errors;
  const amount = watch("amount");

  const onSubmit = form.handleSubmit((v) =>
    agree.mutate(packageToInput(v.amount, v.notes), {
      onSuccess: () => {
        toast.success(`Package price agreed: ${formatLKR(v.amount.trim())}`);
        onDone();
      },
      onError: (e) => {
        const code = getApiErrorCode(e);
        const message = getApiErrorMessage(e) ?? undefined;
        if (code === "INVALID_AMOUNT") setError("amount", { message }, { shouldFocus: true });
        else if (code === "PACKAGE_NOTES_REQUIRED_FOR_ZERO_PRICE") {
          setError("notes", { message }, { shouldFocus: true });
        } else if (isGloballyHandledError(e)) onDone();
        else if (
          code === "APPLICATION_PACKAGE_PRICE_ALREADY_AGREED" ||
          code === "INVALID_APPLICATION_TRANSITION" ||
          code === "BRANCH_CLOSED"
        ) {
          toast.error(message);
          onDone();
        }
      },
    }),
  );

  const code = getApiErrorCode(agree.error);
  return (
    <form onSubmit={onSubmit} className="grid gap-5" noValidate>
      <div className="grid gap-2">
        <Label htmlFor="agree-amount">Agreed package price</Label>
        <AmountInput
          id="agree-amount"
          autoFocus
          disabled={agree.isPending}
          {...errorProps("agree-amount-error", errors.amount?.message)}
          {...register("amount")}
        />
        <FieldError id="agree-amount-error" message={errors.amount?.message} />
        {!errors.amount && <AmountPreview value={amount} />}
      </div>
      <div className="grid gap-2">
        <Label htmlFor="agree-notes">What&apos;s included (optional)</Label>
        <Textarea
          id="agree-notes"
          rows={3}
          maxLength={1000}
          placeholder="e.g. A + B, 20 lessons"
          disabled={agree.isPending}
          {...errorProps("agree-notes-error", errors.notes?.message)}
          {...register("notes")}
        />
        <FieldError id="agree-notes-error" message={errors.notes?.message} />
      </div>
      <FormErrorAlert
        error={code === "INVALID_AMOUNT" || code === "PACKAGE_NOTES_REQUIRED_FOR_ZERO_PRICE" ? null : agree.error}
      />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone} disabled={agree.isPending}>
          Cancel
        </Button>
        <SubmitButton pending={agree.isPending}>Agree price</SubmitButton>
      </DialogFooter>
    </form>
  );
};

const AgreePriceButton = ({ application }: { application: Application }) => {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        <HandCoinsIcon />
        Agree price
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Agree the package price</DialogTitle>
            <DialogDescription>
              The total agreed with the customer for {application.applicationNumber}. You&apos;re
              recorded as the person who agreed it.
            </DialogDescription>
          </DialogHeader>
          {open && <AgreePriceForm application={application} onDone={() => setOpen(false)} />}
        </DialogContent>
      </Dialog>
    </>
  );
};
