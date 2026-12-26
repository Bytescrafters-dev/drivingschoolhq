import type {
  ClassTestSummaryCode,
  FollowUpMode,
  PracticalTestAttendance,
  PracticalTestEventKind,
  PracticalTestOverallStatus,
  PracticalTestResult,
  PracticalTestStatus,
  ReviewReason,
  TrialVehicleSource,
  VehicleRestriction,
} from "@/types/practical-test";

/** The stage type (one PRACTICAL_TEST item per class). */
export const PRACTICAL_TEST_STAGE = "PRACTICAL_TEST";

export const PRACTICAL_TEST_STATUSES: PracticalTestStatus[] = [
  "SCHEDULED",
  "AWAITING_RESULT",
  "COMPLETED",
  "ABSENT",
  "NOT_CONDUCTED",
  "CANCELLED",
];

export const PRACTICAL_TEST_STATUS_LABELS: Record<PracticalTestStatus, string> = {
  SCHEDULED: "Scheduled",
  AWAITING_RESULT: "Awaiting result",
  COMPLETED: "Result recorded",
  ABSENT: "Absent",
  NOT_CONDUCTED: "Not examined",
  CANCELLED: "Cancelled",
};

export const PRACTICAL_TEST_RESULT_LABELS: Record<PracticalTestResult, string> = {
  PASSED: "Passed",
  FAILED: "Failed",
};

export const PRACTICAL_TEST_ATTENDANCE_LABELS: Record<PracticalTestAttendance, string> = {
  PENDING: "Not checked in",
  PRESENT: "Present",
  ABSENT: "Absent",
};

export const CLASS_TEST_SUMMARY_LABELS: Record<ClassTestSummaryCode, string> = {
  NOT_SCHEDULED: "Not scheduled",
  SCHEDULED: "Scheduled",
  OVERDUE: "Overdue: record what happened",
  AWAITING_RESULT: "Awaiting result",
  FOLLOW_UP: "Needs a reattempt",
  REVIEW_REQUIRED: "Pass under review",
  PASSED: "Passed",
  NOT_REQUIRED: "Not required",
  PENDING_CONFIRMATION: "Confirm with the DMT",
  WITHDRAWN: "Class withdrawn",
};

/** Summary codes that need someone to act. */
export const ATTENTION_SUMMARY_CODES = new Set<ClassTestSummaryCode>([
  "OVERDUE",
  "AWAITING_RESULT",
  "FOLLOW_UP",
  "REVIEW_REQUIRED",
  "PENDING_CONFIRMATION",
]);

export const OVERALL_TEST_LABELS: Record<PracticalTestOverallStatus, string> = {
  NOT_REQUIRED: "Not required",
  PENDING: "Not started",
  IN_PROGRESS: "In progress",
  COMPLETED: "All classes passed",
};

export const REVIEW_REASON_LABELS: Record<ReviewReason, string> = {
  VEHICLE_REQUIREMENT_UNMET: "The applicant's own vehicle was required",
  READINESS_NOT_MET: "Readiness wasn't met on the test date",
  APPLICATION_NOT_ACTIVE: "The application wasn't active",
  OTHER: "Other",
};

export const REVIEW_REASONS: ReviewReason[] = ["VEHICLE_REQUIREMENT_UNMET", "READINESS_NOT_MET", "APPLICATION_NOT_ACTIVE", "OTHER"];

export const VEHICLE_SOURCES: TrialVehicleSource[] = ["SCHOOL_MANAGED", "EXTERNAL", "CUSTOMER_OWNED", "NOT_RECORDED"];

export const VEHICLE_SOURCE_LABELS: Record<TrialVehicleSource, string> = {
  SCHOOL_MANAGED: "School vehicle",
  EXTERNAL: "Another vehicle",
  CUSTOMER_OWNED: "Applicant's own vehicle",
  NOT_RECORDED: "Not known",
};

export const VEHICLE_RESTRICTION_LABELS: Record<VehicleRestriction, string> = {
  APPLICANT_OWNED_VEHICLE_REQUIRED: "Applicant's own vehicle required",
  ADAPTED_VEHICLE_REQUIRED: "Adapted vehicle required",
  AUTOMATIC_TRANSMISSION_ONLY: "Automatic transmission only",
  CORRECTIVE_LENSES_REQUIRED: "Corrective lenses required",
  HEARING_ASSISTANCE_REQUIRED: "Hearing assistance required",
  FURTHER_AUTHORITY_APPROVAL_REQUIRED: "Further authority approval required",
  OTHER: "Other medical restriction",
};

/** Shown prominently: the only one acted on (a pass in another vehicle goes to review). */
export const OWN_VEHICLE_RESTRICTION: VehicleRestriction = "APPLICANT_OWNED_VEHICLE_REQUIRED";

export const FOLLOW_UP_MODES: FollowUpMode[] = ["OVERDUE", "AWAITING_RESULT", "NOT_SCHEDULED"];

export const FOLLOW_UP_LABELS: Record<FollowUpMode, string> = {
  OVERDUE: "Overdue",
  AWAITING_RESULT: "Awaiting result",
  NOT_SCHEDULED: "Not scheduled",
};

export const FOLLOW_UP_HINTS: Record<FollowUpMode, string> = {
  OVERDUE: "The date passed and nothing was recorded. Overdue tests are never marked absent automatically.",
  AWAITING_RESULT: "Examined; the DMT result isn't recorded yet.",
  NOT_SCHEDULED: "Active classes with a current learner permit, no open appointment and no pass.",
};

export const PRACTICAL_TEST_EVENT_LABELS: Record<PracticalTestEventKind, string> = {
  SCHEDULED: "Scheduled",
  RESCHEDULED: "Rescheduled",
  DETAILS_UPDATED: "Details changed",
  CANCELLED: "Cancelled",
  CHECKED_IN: "Checked in",
  ABSENT: "Marked absent",
  CONDUCTED: "Examined (result later)",
  NOT_CONDUCTED: "Not examined",
  VEHICLE_SELECTED: "Vehicle chosen",
  RESULT_RECORDED: "Result recorded",
  RESULT_CORRECTED: "Corrected",
  REVIEW_RAISED: "Review raised",
  REVIEW_RESOLVED: "Review resolved",
};

/** Readiness blockers and warnings (the backend sends a message too). */
export const TEST_CONDITION_LABELS: Record<string, string> = {
  PRACTICAL_TEST_NOT_APPLICABLE: "The practical test doesn't apply",
  PRACTICAL_TEST_REQUIREMENT_UNRESOLVED: "Confirm with the DMT first (Stages)",
  PRACTICAL_TEST_CLASS_WITHDRAWN: "Class withdrawn",
  PRACTICAL_TEST_ALREADY_PASSED: "Already passed",
  PRACTICAL_TEST_REVIEW_REQUIRED: "A pass is under review",
  PRACTICAL_TEST_UNRESOLVED_ATTEMPT_EXISTS: "Already has an open appointment",
  APPLICATION_NOT_ACTIVE: "The application isn't active",
  APPLICATION_CLOSED: "The application is closed",
  MISSING_ENTITLEMENT: "No learner permit for this class",
  PERMIT_EXPIRED: "Learner permit expired on this date",
  PERMIT_NOT_YET_VALID: "Learner permit not yet valid on this date",
  PERMIT_INVALIDATED: "Learner permit cancelled or revoked",
  PERMIT_VALIDITY_UNKNOWN: "Learner permit validity unknown",
  MEDICAL_NOT_FIT: "Medically not fit for this class",
  MEDICAL_NOT_CLEARED: "Medical not cleared",
  MINIMUM_LEARNER_PERIOD_NOT_MET: "Learner period not completed by this date",
  MINIMUM_AGE_NOT_MET: "Under the minimum age on this date",
  NO_QUALIFYING_DATE_IN_VALIDITY_WINDOW: "No qualifying date within the permit",
  OTHER_DRIVING_AUTHORIZATION_REQUIRED: "No learner permit applies: confirm they may drive",
  LEARNER_PERMIT_REQUIREMENT_UNRESOLVED: "Learner permit requirement not confirmed",
  ENTITLEMENT_RECONFIRMATION_REQUIRED: "Reconfirm the learner permit entitlement",
  PRACTICAL_TRAINING_INCOMPLETE: "Practical training not completed",
  WRITTEN_TEST_NOT_PASSED: "No written test pass recorded",
};

export const testConditionLabel = (code: string) => TEST_CONDITION_LABELS[code] ?? code.replace(/_/g, " ").toLowerCase();

export const PRACTICAL_TEST_PAGE_SIZES = [10, 20, 50, 100];
/** Classes per schedule request. */
export const MAX_SCHEDULE_CLASSES = 10;
/** Attempts per bulk details request. */
export const MAX_BULK_DETAILS = 100;
/** A range in the workspace. */
export const MAX_RANGE_DAYS = 31;
