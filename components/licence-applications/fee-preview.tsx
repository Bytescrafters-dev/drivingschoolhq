"use client";

import { Skeleton } from "@/components/ui/skeleton";
import { useFinancialSummary } from "@/hooks/licence-applications/useLicenceApplications";
import { amountIssue } from "@/lib/licence-applications";
import { formatLKR } from "@/lib/utils";

/** "Current agreed price X; this adds Y." Totals come only from the backend. */
export const FeePreview = ({ applicationId, amount }: { applicationId: string; amount: string }) => {
  const summary = useFinancialSummary(applicationId, true);
  if (summary.isPending) return <Skeleton className="h-5 w-64" />;
  if (summary.isError) {
    return <p className="text-destructive text-xs">Couldn&apos;t load the current price. The fee can still be checked when you save.</p>;
  }
  if (!summary.data.agreedPrice) {
    return <p className="text-xs text-amber-700 dark:text-amber-400">No price is agreed yet, so a fee can&apos;t be added.</p>;
  }
  return (
    <p className="text-muted-foreground text-xs">
      Current agreed price {formatLKR(summary.data.agreedPrice)}
      {amount.trim() && !amountIssue(amount, { allowZero: false }) ? `; this adds ${formatLKR(amount.trim())}` : ""}.
      Collect it with Payments.
    </p>
  );
};
