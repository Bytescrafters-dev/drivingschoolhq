"use client";

import type { ReactNode } from "react";
import {
  ArrowDownLeftIcon,
  ArrowUpRightIcon,
  BanIcon,
  FlagIcon,
  HandCoinsIcon,
  LayersIcon,
  LockIcon,
  TagIcon,
  Undo2Icon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formatDateTime } from "@/lib/dates";
import {
  canReverseRow,
  isPositiveAmount,
  type HistoryRow,
} from "@/lib/licence-applications";
import { formatLKR } from "@/lib/utils";
import {
  APPLICATION_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  PRICE_REASON_LABELS,
} from "@/shared/constants/licence-applications";
import type { FinancialPosition, HistoryItem } from "@/types/licence-application";
import { ENTRY_LABELS } from "./money-dialogs";

const ICONS: Record<HistoryItem["kind"], typeof TagIcon> = {
  PRICE_AGREED: TagIcon,
  PRICE_REVISED: TagIcon,
  PAYMENT: ArrowDownLeftIcon,
  REFUND: ArrowUpRightIcon,
  WAIVER: HandCoinsIcon,
  REVERSAL: Undo2Icon,
  CLASS_AMENDMENT: LayersIcon,
  CLOSURE: LockIcon,
};

/** "Outstanding LKR X" / "Credit LKR X" / "Settled": straight from `after`. */
const Position = ({ after }: { after: FinancialPosition }) =>
  after.agreedPrice === null ? (
    <span className="text-muted-foreground">—</span>
  ) : isPositiveAmount(after.credit) ? (
    <span>Credit {formatLKR(after.credit)}</span>
  ) : isPositiveAmount(after.outstanding) ? (
    <span>Outstanding {formatLKR(after.outstanding)}</span>
  ) : (
    <span className="text-muted-foreground">Settled</span>
  );

const Detail = ({ children }: { children: ReactNode }) => (
  <p className="text-muted-foreground text-xs wrap-break-word">{children}</p>
);

const codes = (classes: { code: string }[]) => classes.map((c) => c.code).join(", ");

/** The headline and details of one row. */
const RowBody = ({ row }: { row: HistoryRow }) => {
  const item = row.item;
  switch (item.kind) {
    case "PRICE_AGREED":
      return (
        <>
          <p className="font-medium">Price agreed: {formatLKR(item.agreedAmount)}</p>
          {item.notes && <Detail>{item.notes}</Detail>}
        </>
      );
    case "PRICE_REVISED":
      return (
        <>
          <p className="font-medium">
            Price changed{item.previousAmount ? ` from ${formatLKR(item.previousAmount)}` : ""} to{" "}
            {formatLKR(item.agreedAmount)}
            {item.reasonCode && (
              <span className="text-muted-foreground font-normal">
                {" "}
                · {PRICE_REASON_LABELS[item.reasonCode] ?? item.reasonCode}
                {item.writtenTestAttemptId && " (after a failed written test)"}
                {item.learnerPermitId && " (learner permit)"}
                {item.practicalTestAttemptId && " (after a failed practical test)"}
              </span>
            )}
          </p>
          {item.notes && <Detail>{item.notes}</Detail>}
        </>
      );
    case "PAYMENT":
    case "REFUND":
    case "WAIVER":
      return (
        <>
          <p className="flex flex-wrap items-center gap-2 font-medium">
            <span className={row.reversed ? "line-through" : undefined}>
              {ENTRY_LABELS[item.kind]} {formatLKR(item.amount)}
            </span>
            {item.receiptNumber && (
              <span className="text-muted-foreground font-mono text-xs font-normal">{item.receiptNumber}</span>
            )}
            {row.reversed && <Badge variant="secondary">Reversed</Badge>}
          </p>
          <Detail>
            {[
              item.method && PAYMENT_METHOD_LABELS[item.method],
              item.referenceNumber && `Ref ${item.referenceNumber}`,
              item.reason,
              item.notes,
            ]
              .filter(Boolean)
              .join(" · ") || null}
          </Detail>
        </>
      );
    case "REVERSAL":
      return (
        <>
          <p className="font-medium">
            Reversed {row.reverses ? ENTRY_LABELS[row.reverses.kind].toLowerCase() : "entry"}{" "}
            {formatLKR(item.amount)}
            {row.reverses?.receiptNumber && (
              <span className="text-muted-foreground font-mono text-xs font-normal"> {row.reverses.receiptNumber}</span>
            )}
          </p>
          {item.reason && <Detail>{item.reason}</Detail>}
        </>
      );
    case "CLASS_AMENDMENT":
      return (
        <>
          <p className="font-medium">
            Classes changed
            {item.added.length > 0 && ` · added ${codes(item.added)}`}
            {item.withdrawn.length > 0 && ` · withdrew ${codes(item.withdrawn)}`}
          </p>
          <Detail>
            {row.revision
              ? `New price ${formatLKR(row.revision.agreedAmount)}${
                  row.revision.previousAmount ? ` (was ${formatLKR(row.revision.previousAmount)})` : ""
                }`
              : item.priceConfirmedUnchanged
                ? "Price confirmed unchanged"
                : null}
          </Detail>
          {row.revision?.notes && <Detail>{row.revision.notes}</Detail>}
          <Detail>{item.reason}</Detail>
          {item.customerRequestNotes && <Detail>Customer: {item.customerRequestNotes}</Detail>}
        </>
      );
    case "CLOSURE": {
      const status = APPLICATION_STATUS_LABELS[item.terminalStatus] ?? "Closed";
      const outcome =
        item.disposition === "KEEP_RECEIVABLE"
          ? `${formatLKR(item.outstandingBefore)} kept as owed`
          : item.disposition === "WAIVE_OUTSTANDING"
            ? `${formatLKR(item.outstandingBefore)} waived`
            : item.disposition === "CREDIT_REFUND_PENDING"
              ? `${formatLKR(item.creditBefore)} refund pending`
              : "nothing due";
      return (
        <>
          <p className="font-medium">
            {status} with {outcome}
          </p>
          {item.reason && <Detail>{item.reason}</Detail>}
        </>
      );
    }
  }
};

/** Oldest first, as recorded. The running balance comes from the backend. */
export const FinancialHistoryList = ({
  rows,
  canCorrect,
  canWaive,
  onReverse,
}: {
  rows: HistoryRow[];
  canCorrect: boolean;
  canWaive: boolean;
  onReverse: (row: HistoryRow) => void;
}) => (
  <ol className="grid gap-0">
    {rows.map((row) => {
      const item = row.item;
      const Icon = item.kind === "CLOSURE" && item.terminalStatus === "CANCELLED" ? BanIcon : ICONS[item.kind];
      const recordedLater =
        Math.abs(new Date(item.recordedAt).getTime() - new Date(item.occurredAt).getTime()) > 5 * 60_000;
      return (
        <li key={item.sequence} className="flex gap-3 border-b py-3 last:border-b-0">
          <span className="bg-muted mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full">
            <Icon className="size-3.5" aria-hidden />
          </span>
          <div className="grid min-w-0 flex-1 gap-1 text-sm">
            <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
              <div className="grid min-w-0 gap-0.5">
                <RowBody row={row} />
              </div>
              <div className="flex shrink-0 items-center gap-2 text-xs tabular-nums">
                {item.sensitive && (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <span className="text-amber-600 dark:text-amber-400" aria-label="Sensitive change">
                        <FlagIcon className="size-3.5" aria-hidden />
                      </span>
                    </TooltipTrigger>
                    <TooltipContent>Price cut, refund, waiver or reversal</TooltipContent>
                  </Tooltip>
                )}
                <Position after={item.after} />
              </div>
            </div>
            <div className="text-muted-foreground flex flex-wrap items-center justify-between gap-2 text-xs">
              <span>
                {formatDateTime(item.occurredAt)} · {item.actor.fullName}
                {recordedLater && ` · recorded ${formatDateTime(item.recordedAt)}`}
              </span>
              {canReverseRow(row, { canCorrect, canWaive }) && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-destructive h-7"
                  onClick={() => onReverse(row)}
                >
                  <Undo2Icon />
                  Reverse
                </Button>
              )}
            </div>
          </div>
        </li>
      );
    })}
  </ol>
);
