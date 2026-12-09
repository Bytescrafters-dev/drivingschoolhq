"use client";

import { useMemo, useState } from "react";
import { ArrowDownLeftIcon, ArrowUpRightIcon, ReceiptIcon, TagIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { usePermissions } from "@/hooks/auth/usePermissions";
import { useFinancialHistory } from "@/hooks/licence-applications/useLicenceApplications";
import {
  groupHistory,
  isOpenStatus,
  isPositiveAmount,
  type HistoryRow,
} from "@/lib/licence-applications";
import { TenantPermission } from "@/shared/constants/permissions";
import type { Application, FinancialSummary } from "@/types/licence-application";
import { FinancialHistoryList } from "./financial-history";
import {
  ChangePriceDialog,
  RecordPaymentDialog,
  RefundDialog,
  ReverseEntryDialog,
} from "./money-dialogs";
import { PackageCard } from "./package-card";

type MoneyDialog = "payment" | "price" | "refund" | null;

/** Summary, money actions and the full financial history. */
export const PaymentsTab = ({
  application,
  summary,
}: {
  application: Application;
  summary: FinancialSummary;
}) => {
  const { canWrite } = usePermissions();
  const history = useFinancialHistory(application.id, true);
  const [dialog, setDialog] = useState<MoneyDialog>(null);
  const [reverseRow, setReverseRow] = useState<HistoryRow | null>(null);
  const rows = useMemo(() => groupHistory(history.data?.items ?? []), [history.data]);

  const open = isOpenStatus(application.status);
  const priced = summary.settlement !== "UNINITIALIZED" && summary.agreedPrice !== null;
  // Payments and refunds stay possible after closing; price changes don't.
  const canPay =
    canWrite(TenantPermission.APPLICATION_PAYMENTS_RECORD) && priced && isPositiveAmount(summary.outstanding);
  const canRevise = canWrite(TenantPermission.APPLICATION_PRICE_REVISE) && priced && open;
  const canCorrect = canWrite(TenantPermission.APPLICATION_PAYMENTS_CORRECT);
  const canRefund = canCorrect && isPositiveAmount(summary.credit);
  const canWaive = canWrite(TenantPermission.APPLICATION_BALANCE_WAIVE);
  const close = (o: boolean) => !o && setDialog(null);

  return (
    <div className="grid gap-6">
      <PackageCard
        application={application}
        summary={summary}
        canAgreePrice={open && canWrite(TenantPermission.APPLICATION_PRICE_REVISE)}
        footer={
          canPay || canRevise || canRefund ? (
            <>
              {canPay && (
                <Button size="sm" onClick={() => setDialog("payment")}>
                  <ArrowDownLeftIcon />
                  Record payment
                </Button>
              )}
              {canRefund && (
                <Button size="sm" variant="outline" onClick={() => setDialog("refund")}>
                  <ArrowUpRightIcon />
                  Refund
                </Button>
              )}
              {canRevise && (
                <Button size="sm" variant="outline" onClick={() => setDialog("price")}>
                  <TagIcon />
                  Change price
                </Button>
              )}
            </>
          ) : undefined
        }
      />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ReceiptIcon className="size-4" aria-hidden />
            History
          </CardTitle>
          <CardDescription>
            Every price, payment and class change, oldest first. Nothing is edited or deleted:
            mistakes are reversed.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {history.isPending ? (
            <div className="grid gap-2" aria-busy="true">
              {Array.from({ length: 3 }, (_, i) => (
                <Skeleton key={i} className="h-14 w-full" />
              ))}
              <span className="sr-only">Loading history</span>
            </div>
          ) : history.isError ? (
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <span className="text-muted-foreground">Couldn&apos;t load the history.</span>
              <Button
                size="sm"
                variant="outline"
                onClick={() => history.refetch()}
                disabled={history.isFetching}
              >
                Retry
              </Button>
            </div>
          ) : rows.length === 0 ? (
            <p className="text-muted-foreground text-sm">No payments or price changes yet.</p>
          ) : (
            <FinancialHistoryList
              rows={rows}
              canCorrect={canCorrect}
              canWaive={canWaive}
              onReverse={setReverseRow}
            />
          )}
        </CardContent>
      </Card>

      <RecordPaymentDialog
        application={application}
        summary={summary}
        open={canPay && dialog === "payment"}
        onOpenChange={close}
      />
      <RefundDialog
        application={application}
        summary={summary}
        open={canRefund && dialog === "refund"}
        onOpenChange={close}
      />
      <ChangePriceDialog
        application={application}
        summary={summary}
        open={canRevise && dialog === "price"}
        onOpenChange={close}
      />
      <ReverseEntryDialog
        application={application}
        row={canCorrect ? reverseRow : null}
        onOpenChange={(o) => !o && setReverseRow(null)}
      />
    </div>
  );
};
