import type {
  ApplicationSort,
  ApplicationStatus,
  ApplicationStatusFilter,
  ClassUnavailableReason,
  EvaluationPoint,
  FinancialDisposition,
  PaymentMethod,
  Settlement,
  StageApplicability,
} from "@/types/licence-application";

export const PAYMENT_METHODS: { value: PaymentMethod; label: string }[] = [
  { value: "CASH", label: "Cash" },
  { value: "BANK_TRANSFER", label: "Bank transfer" },
  { value: "CARD", label: "Card" },
  { value: "CHEQUE", label: "Cheque" },
  { value: "OTHER", label: "Other" },
];

export const SETTLEMENT_LABELS: Record<Settlement, string> = {
  UNINITIALIZED: "No price agreed",
  UNPAID: "Unpaid",
  PARTIALLY_PAID: "Part paid",
  SETTLED: "Settled",
  CREDIT_DUE: "Refund due",
};

export const DISPOSITION_LABELS: Record<FinancialDisposition, string> = {
  KEEP_RECEIVABLE: "Keep as owed",
  WAIVE_OUTSTANDING: "Waive",
  CREDIT_REFUND_PENDING: "Refund later",
};

export const APPLICATION_STATUS_LABELS: Record<ApplicationStatus, string> = {
  DRAFT: "Draft",
  ACTIVE: "Active",
  ON_HOLD: "On hold",
  COMPLETED: "Completed",
  REJECTED: "Rejected",
  CANCELLED: "Cancelled",
  ABANDONED: "Abandoned",
};

/** DRAFT, ACTIVE and ON_HOLD: the customer's one open application. */
export const OPEN_STATUSES: ApplicationStatus[] = ["DRAFT", "ACTIVE", "ON_HOLD"];

export const APPLICATION_STATUS_TABS: {
  value: ApplicationStatusFilter;
  label: string;
}[] = [
  { value: "ALL", label: "All" },
  { value: "OPEN", label: "Open" },
  { value: "DRAFT", label: "Draft" },
  { value: "ACTIVE", label: "Active" },
  { value: "ON_HOLD", label: "On hold" },
  { value: "CLOSED", label: "Closed" },
];

/** The list's default tab (the API's own default is ALL, so it's always sent). */
export const DEFAULT_APPLICATION_STATUS: ApplicationStatusFilter = "OPEN";

export const APPLICATION_SORTS: { value: ApplicationSort; label: string }[] = [
  { value: "createdAt", label: "Newest first" },
  { value: "applicationNumber", label: "Application number" },
  { value: "name", label: "Name" },
];

export const APPLICABILITY_LABELS: Record<StageApplicability, string> = {
  REQUIRED: "Required",
  OPTIONAL: "Optional",
  EXEMPT: "Not needed",
  CONDITIONAL: "To confirm with the DMT",
};

export const EVALUATION_POINT_LABELS: Record<EvaluationPoint, string> = {
  REGISTRATION: "At registration",
  DMT_APPLICATION: "When applying to the DMT",
  MEDICAL_ASSESSMENT: "At the medical assessment",
  WRITTEN_TEST: "At the written test",
  LEARNER_PERMIT: "For the learner permit",
  PRACTICAL_TEST: "At the practical test",
};

export const CLASS_UNAVAILABLE_LABELS: Record<ClassUnavailableReason, string> = {
  VEHICLE_CLASS_NOT_OFFERED: "This branch doesn't offer this class",
  BRANCH_PROFILE_INCOMPLETE: "Record this branch's driving-school licence first",
};
