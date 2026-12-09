import { z } from "zod";
import { toDateTimeLocal } from "@/lib/dates";
import {
  amountIssue,
  compareAmounts,
  looksLikeCardNumber,
  type MoneyForm,
} from "@/lib/licence-applications";
import { formatLKR } from "@/lib/utils";

/** A few minutes of clock difference are tolerated by the backend too. */
const CLOCK_SKEW_MS = 2 * 60_000;

/**
 * Record payment / Refund. `max` is the outstanding amount (payments) or the
 * customer's credit (refunds); the backend has the final say.
 */
export const moneyFormSchema = ({
  max,
  overMaxMessage,
  reasonRequired,
}: {
  max: string | null;
  overMaxMessage: string;
  reasonRequired: boolean;
}) =>
  z
    .object({
      amount: z.string(),
      method: z.enum(["CASH", "BANK_TRANSFER", "CARD", "CHEQUE", "OTHER", ""]),
      occurredAt: z.string(),
      referenceNumber: z.string().max(100, "Keep it under 100 characters"),
      notes: z.string().max(1000, "Keep it under 1000 characters"),
      reason: z.string().max(1000, "Keep it under 1000 characters"),
    })
    .superRefine((v, ctx) => {
      const issue = amountIssue(v.amount, { allowZero: false });
      if (issue) ctx.addIssue({ code: "custom", path: ["amount"], message: issue });
      else if (max !== null && compareAmounts(v.amount, max) === 1) {
        ctx.addIssue({
          code: "custom",
          path: ["amount"],
          message: `${overMaxMessage} (at most ${formatLKR(max)})`,
        });
      }
      if (!v.method) ctx.addIssue({ code: "custom", path: ["method"], message: "Choose a method" });
      const at = new Date(v.occurredAt);
      if (!v.occurredAt || Number.isNaN(at.getTime())) {
        ctx.addIssue({ code: "custom", path: ["occurredAt"], message: "Enter the date and time" });
      } else if (at.getTime() > Date.now() + CLOCK_SKEW_MS) {
        ctx.addIssue({ code: "custom", path: ["occurredAt"], message: "Can't be in the future" });
      }
      if (looksLikeCardNumber(v.referenceNumber)) {
        ctx.addIssue({
          code: "custom",
          path: ["referenceNumber"],
          message: "Never record card numbers. Use the slip or approval reference.",
        });
      }
      if (reasonRequired && !v.reason.trim()) {
        ctx.addIssue({ code: "custom", path: ["reason"], message: "Give a reason" });
      }
    });

export const emptyMoneyForm = (amount = ""): MoneyForm => ({
  amount,
  method: "",
  occurredAt: toDateTimeLocal(new Date()),
  referenceNumber: "",
  notes: "",
  reason: "",
});
