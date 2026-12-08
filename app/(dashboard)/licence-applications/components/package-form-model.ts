import { z } from "zod";
import { toDateTimeLocal } from "@/lib/dates";
import {
  amountIssue,
  compareAmounts,
  isZeroAmount,
  looksLikeCardNumber,
} from "@/lib/licence-applications";

/** A few minutes of clock difference are tolerated by the backend too. */
const CLOCK_SKEW_MS = 2 * 60_000;

/** Step 2's package: the agreed price and, optionally, an advance paid now. */
export const packageFormSchema = z
  .object({
    price: z.string(),
    notes: z.string().max(1000, "Keep it under 1000 characters"),
    hasAdvance: z.boolean(),
    advance: z.object({
      amount: z.string(),
      method: z.enum(["CASH", "BANK_TRANSFER", "CARD", "CHEQUE", "OTHER", ""]),
      receivedAt: z.string(),
      referenceNumber: z.string().max(100, "Keep it under 100 characters"),
      notes: z.string().max(1000, "Keep it under 1000 characters"),
    }),
  })
  .superRefine((v, ctx) => {
    const priceIssue = amountIssue(v.price, { allowZero: true });
    if (priceIssue) ctx.addIssue({ code: "custom", path: ["price"], message: priceIssue });
    else if (isZeroAmount(v.price) && !v.notes.trim()) {
      ctx.addIssue({ code: "custom", path: ["notes"], message: "Say why the package is free" });
    }

    if (!v.hasAdvance) return;
    const a = v.advance;
    const amount = amountIssue(a.amount, { allowZero: false });
    if (amount) {
      ctx.addIssue({ code: "custom", path: ["advance", "amount"], message: amount });
    } else if (!priceIssue && compareAmounts(a.amount, v.price) === 1) {
      ctx.addIssue({
        code: "custom",
        path: ["advance", "amount"],
        message: "The advance can't be more than the package price",
      });
    }
    if (!a.method) {
      ctx.addIssue({ code: "custom", path: ["advance", "method"], message: "Choose how it was paid" });
    }
    const at = new Date(a.receivedAt);
    if (!a.receivedAt || Number.isNaN(at.getTime())) {
      ctx.addIssue({ code: "custom", path: ["advance", "receivedAt"], message: "Enter when it was received" });
    } else if (at.getTime() > Date.now() + CLOCK_SKEW_MS) {
      ctx.addIssue({ code: "custom", path: ["advance", "receivedAt"], message: "Can't be in the future" });
    }
    if (looksLikeCardNumber(a.referenceNumber)) {
      ctx.addIssue({
        code: "custom",
        path: ["advance", "referenceNumber"],
        message: "Never record card numbers. Use the slip or approval reference.",
      });
    }
  });

export type PackageFormValues = z.infer<typeof packageFormSchema>;

/** Never prefilled with 0: the user types the price. */
export const emptyPackage = (): PackageFormValues => ({
  price: "",
  notes: "",
  hasAdvance: false,
  advance: {
    amount: "",
    method: "",
    receivedAt: toDateTimeLocal(new Date()),
    referenceNumber: "",
    notes: "",
  },
});
