import type {
  ApplicationColorLabel,
  ApplicationSort,
  ApplicationStatus,
  ApplicationStatusFilter,
  ClassUnavailableReason,
  EvaluationPoint,
  FinancialDisposition,
  GuidelineOutcome,
  MedicalAssessmentStatus,
  MedicalHistoryKind,
  MedicalOutcome,
  RestrictionType,
  StageProgress,
  PaymentMethod,
  PriceReasonCode,
  RevisablePriceReason,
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

export const PAYMENT_METHOD_LABELS = Object.fromEntries(
  PAYMENT_METHODS.map((m) => [m.value, m.label]),
) as Record<PaymentMethod, string>;

export const PRICE_REASONS: { value: RevisablePriceReason; label: string }[] = [
  { value: "DISCOUNT", label: "Discount" },
  { value: "CORRECTION", label: "Correction" },
  { value: "OTHER", label: "Other" },
];
export const PRICE_REASON_LABELS: Record<PriceReasonCode, string> = {
  ...(Object.fromEntries(PRICE_REASONS.map((r) => [r.value, r.label])) as Record<RevisablePriceReason, string>),
  WRITTEN_TEST_REEXAMINATION_FEE: "Re-examination fee",
  LEARNER_PERMIT_FEE: "Learner permit fee",
  PRACTICAL_TEST_REEXAMINATION_FEE: "Practical test re-examination fee",
};

export const SETTLEMENT_LABELS: Record<Settlement, string> = {
  UNINITIALIZED: "No price agreed",
  UNPAID: "Unpaid",
  PARTIALLY_PAID: "Part paid",
  SETTLED: "Settled",
  CREDIT_DUE: "Refund due",
};

export const DISPOSITION_LABELS: Record<FinancialDisposition, string> = {
  NONE: "Settled",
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

/** Applicability on an application's stage list (9D wording). */
export const STAGE_APPLICABILITY_LABELS: Record<StageApplicability, string> = {
  REQUIRED: "Required",
  OPTIONAL: "Offered",
  EXEMPT: "Not needed",
  CONDITIONAL: "Confirm with DMT",
};

export const GUIDELINE_OUTCOME_LABELS: Record<GuidelineOutcome, string> = {
  MET: "Meets guideline",
  NOT_MET: "Below guideline",
  UNKNOWN: "Information missing",
  NOT_YET_APPLICABLE: "Checked later",
  NOT_EVALUATED: "For review",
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

// ── Medical assessment ─────────────────────────────────────────────────────
// Software categories, not official NTMI wording.

export const MEDICAL_OUTCOMES: MedicalOutcome[] = [
  "FIT",
  "FIT_WITH_RESTRICTIONS",
  "NOT_FIT",
  "FURTHER_ASSESSMENT_REQUIRED",
  "UNKNOWN",
];

export const MEDICAL_OUTCOME_LABELS: Record<MedicalOutcome, string> = {
  FIT: "Fit",
  FIT_WITH_RESTRICTIONS: "Fit with restrictions",
  NOT_FIT: "Not fit",
  FURTHER_ASSESSMENT_REQUIRED: "Further assessment required",
  UNKNOWN: "Outcome unknown",
};

export const RESTRICTION_TYPES: RestrictionType[] = [
  "CORRECTIVE_LENSES_REQUIRED",
  "HEARING_ASSISTANCE_REQUIRED",
  "AUTOMATIC_TRANSMISSION_ONLY",
  "ADAPTED_VEHICLE_REQUIRED",
  "APPLICANT_OWNED_VEHICLE_REQUIRED",
  "FURTHER_AUTHORITY_APPROVAL_REQUIRED",
  "OTHER",
];

export const RESTRICTION_TYPE_LABELS: Record<RestrictionType, string> = {
  CORRECTIVE_LENSES_REQUIRED: "Corrective lenses",
  HEARING_ASSISTANCE_REQUIRED: "Hearing aid",
  AUTOMATIC_TRANSMISSION_ONLY: "Automatic only",
  ADAPTED_VEHICLE_REQUIRED: "Adapted vehicle",
  APPLICANT_OWNED_VEHICLE_REQUIRED: "Own vehicle only",
  FURTHER_AUTHORITY_APPROVAL_REQUIRED: "Authority approval needed",
  OTHER: "Other",
};

export const MEDICAL_STATUS_LABELS: Record<MedicalAssessmentStatus, string> = {
  SCHEDULED: "Appointment",
  PENDING_RESULT: "Awaiting result",
  RESULT_RECORDED: "Result recorded",
  CANCELLED: "Cancelled",
};

export const MEDICAL_HISTORY_LABELS: Record<MedicalHistoryKind, string> = {
  SCHEDULED: "Scheduled",
  RESCHEDULED: "Rescheduled",
  DETAILS_UPDATED: "Details updated",
  MARKED_ATTENDED: "Attended",
  RESULT_RECORDED: "Result recorded",
  CANCELLED: "Cancelled",
  CORRECTED: "Corrected",
};

export const STAGE_PROGRESS_LABELS: Record<StageProgress, string> = {
  PENDING: "Pending",
  IN_PROGRESS: "In progress",
  COMPLETED: "Completed",
};

/** The checklist's configured medical certificate item. */
export const MEDICAL_CERTIFICATE_DOCUMENT_CODE = "MEDICAL_CERTIFICATE";

/**
 * Colour labels in their fixed order. Classes are full literals (Tailwind scans them):
 * `swatch` fills a toggle / bar, `ring` outlines the unselected toggle.
 */
export const APPLICATION_LABELS: { value: ApplicationColorLabel; name: string; swatch: string; ring: string }[] = [
  { value: "RED", name: "Red", swatch: "bg-red-500 dark:bg-red-400", ring: "border-red-500 dark:border-red-400" },
  { value: "GREEN", name: "Green", swatch: "bg-emerald-500 dark:bg-emerald-400", ring: "border-emerald-500 dark:border-emerald-400" },
  { value: "BLUE", name: "Blue", swatch: "bg-blue-500 dark:bg-blue-400", ring: "border-blue-500 dark:border-blue-400" },
  { value: "PURPLE", name: "Purple", swatch: "bg-purple-500 dark:bg-purple-400", ring: "border-purple-500 dark:border-purple-400" },
  { value: "YELLOW", name: "Yellow", swatch: "bg-yellow-400 dark:bg-yellow-300", ring: "border-yellow-400 dark:border-yellow-300" },
];
