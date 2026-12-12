"use client";

import { Badge } from "@/components/ui/badge";
import { SignedPhotoAvatar } from "@/components/common/signed-photo-avatar";
import { useApplicantPhotoLink } from "@/hooks/licence-applications/useLicenceApplications";
import {
  APPLICATION_STATUS_LABELS,
  SETTLEMENT_LABELS,
} from "@/shared/constants/licence-applications";
import type {
  ApplicationStatus,
  FinancialSummary,
} from "@/types/licence-application";

export const ApplicationStatusBadge = ({
  status,
}: {
  status: ApplicationStatus;
}) => {
  const label = APPLICATION_STATUS_LABELS[status];
  switch (status) {
    case "DRAFT":
      return (
        <Badge className="border-transparent bg-gray-100 text-gray-900 dark:bg-gray-500/20 dark:text-gray-200">
          {label}
        </Badge>
      );
    case "ACTIVE":
      return (
        <Badge className="border-transparent bg-blue-100 text-blue-900 dark:bg-blue-500/20 dark:text-blue-200">
          {label}
        </Badge>
      );
    case "ON_HOLD":
      return (
        <Badge className="border-transparent bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200">
          {label}
        </Badge>
      );
    case "COMPLETED":
      return (
        <Badge className="border-transparent bg-emerald-100 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-200">
          {label}
        </Badge>
      );
    default:
      return (
        <Badge variant="outline" className="text-muted-foreground">
          {label}
        </Badge>
      );
  }
};

/** Class-code chips. */
export const ClassCodes = ({ codes }: { codes: string[] }) =>
  codes.length ? (
    <span className="flex flex-wrap gap-1">
      {codes.map((code) => (
        <Badge key={code} variant="outline" className="font-mono">
          {code}
        </Badge>
      ))}
    </span>
  ) : (
    <span className="text-muted-foreground">—</span>
  );

/** The applicant snapshot photo (not the customer's current one). */
export const ApplicantAvatar = ({
  applicationId,
  fileId,
  name,
  size = "sm",
}: {
  applicationId: string;
  fileId: string | null;
  name: string;
  size?: "sm" | "lg";
}) => {
  const link = useApplicantPhotoLink(applicationId, fileId);
  return (
    <SignedPhotoAvatar
      url={link.data?.url ?? null}
      hasPhoto={Boolean(fileId)}
      loading={link.isPending}
      name={name}
      size={size}
      onExpired={() => void link.refetch()}
    />
  );
};

const SETTLEMENT_TONES: Record<FinancialSummary["settlement"], string | null> =
  {
    UNINITIALIZED: null,
    UNPAID:
      "bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200",
    PARTIALLY_PAID:
      "bg-sky-100 text-sky-900 dark:bg-sky-500/20 dark:text-sky-200",
    SETTLED:
      "bg-emerald-100 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-200",
    CREDIT_DUE:
      "bg-violet-100 text-violet-900 dark:bg-violet-500/20 dark:text-violet-200",
  };

/** Unpaid / Part paid / Settled (· waived) / Refund due / No price agreed. */
export const SettlementBadge = ({ summary }: { summary: FinancialSummary }) => {
  const tone = SETTLEMENT_TONES[summary.settlement];
  const label = `${SETTLEMENT_LABELS[summary.settlement]}${
    summary.settlement === "SETTLED" && summary.hasWaiver ? " · waived" : ""
  }`;
  return tone ? (
    <Badge className={`border-transparent ${tone}`}>{label}</Badge>
  ) : (
    <Badge variant="secondary">{label}</Badge>
  );
};
