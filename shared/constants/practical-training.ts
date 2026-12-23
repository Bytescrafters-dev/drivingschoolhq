import type {
  AssignmentStatus,
  OverallPracticalStatus,
  PracticalAttendance,
  PracticalEventKind,
  PracticalMyScope,
  PracticalOutcome,
  PracticalScanKind,
  PracticalSessionLabel,
  PracticalSessionStatus,
  PracticalSummaryCode,
} from "@/types/practical-training";

export const PRACTICAL_TRAINING_STAGE = "PRACTICAL_TRAINING";

export const PRACTICAL_SESSION_STATUSES: PracticalSessionStatus[] = ["SCHEDULED", "IN_PROGRESS", "COMPLETED", "CANCELLED"];

export const PRACTICAL_STATUS_LABELS: Record<PracticalSessionStatus, string> = {
  SCHEDULED: "Scheduled",
  IN_PROGRESS: "In progress",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
};

export const SESSION_LABELS: Record<PracticalSessionLabel, string> = {
  AWAITING_VEHICLE: "Needs a vehicle",
  AWAITING_INSTRUCTOR: "Needs an instructor",
  AWAITING_ACCEPTANCE: "Awaiting instructor",
  INSTRUCTOR_DECLINED: "Instructor declined",
  INSTRUCTOR_WITHDREW: "Instructor withdrew",
  OPEN_FOR_ENROLMENT: "Open for booking",
  NEEDS_REVIEW: "Needs review",
  OVERDUE: "Overdue",
  IN_PROGRESS: "In progress",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
};

/** Labels that need someone to act. */
export const ATTENTION_LABELS = new Set<PracticalSessionLabel>([
  "AWAITING_VEHICLE",
  "AWAITING_INSTRUCTOR",
  "INSTRUCTOR_DECLINED",
  "INSTRUCTOR_WITHDREW",
  "NEEDS_REVIEW",
  "OVERDUE",
]);

export const ASSIGNMENT_STATUSES: AssignmentStatus[] = ["PENDING_ACCEPTANCE", "ACCEPTED", "DECLINED", "WITHDRAWN"];

export const ASSIGNMENT_LABELS: Record<AssignmentStatus, string> = {
  PENDING_ACCEPTANCE: "Awaiting answer",
  ACCEPTED: "Accepted",
  DECLINED: "Declined",
  WITHDRAWN: "Withdrew",
};

/** The assignment filter value for sessions without an instructor. */
export const UNASSIGNED = "UNASSIGNED";

export const PRACTICAL_ATTENDANCE_LABELS: Record<PracticalAttendance, string> = {
  PENDING: "Booked",
  ATTENDED: "Present",
  ABSENT: "Absent",
  CANCELLED: "Cancelled",
};

export const PRACTICAL_OUTCOME_LABELS: Record<PracticalOutcome, string> = {
  SUFFICIENT: "Sufficient",
  MORE_TRAINING_REQUIRED: "More training required",
};

export const PRACTICAL_SUMMARY_LABELS: Record<PracticalSummaryCode, string> = {
  NOT_SCHEDULED: "Not booked",
  REOPENED: "Reopened",
  SCHEDULED: "Booked",
  IN_SESSION: "In a session",
  AWAITING_FEEDBACK: "Awaiting assessment",
  FURTHER_TRAINING_REQUIRED: "More training required",
  NEEDS_RESCHEDULING: "Needs rebooking",
  COMPLETED: "Completed",
};

export const OVERALL_PRACTICAL_LABELS: Record<OverallPracticalStatus, string> = {
  NOT_REQUIRED: "Not required",
  PENDING: "Not started",
  IN_PROGRESS: "In progress",
  COMPLETED: "Completed",
};

export const PRACTICAL_SCOPES: PracticalMyScope[] = ["today", "awaiting", "upcoming", "ongoing", "history", "all"];

export const PRACTICAL_SCOPE_LABELS: Record<PracticalMyScope, string> = {
  today: "Today",
  awaiting: "To answer",
  upcoming: "Upcoming",
  ongoing: "Running",
  history: "History",
  all: "All",
};

export const PRACTICAL_SCAN_HEADLINES: Record<PracticalScanKind, string> = {
  ENROLLED: "Booked into this session",
  CHECKED_IN: "Checked in",
  ALREADY_CHECKED_IN: "Already checked in",
  MARKED_ABSENT: "Marked absent",
  NOT_ENROLLED: "Not booked into this session",
};

export const PRACTICAL_EVENT_LABELS: Record<PracticalEventKind, string> = {
  ENROLLED: "Booked",
  WALKED_IN: "Walked in",
  CANCELLED: "Booking cancelled",
  ATTENDED: "Marked present",
  ABSENT: "Marked absent",
  NO_DRIVING_RECORDED: "Didn't drive",
  TURN_STARTED: "Started driving",
  TURN_ENDED: "Stopped driving",
  TURN_CORRECTED: "Driving times corrected",
  OUTCOME_RECORDED: "Assessed",
  ATTENDANCE_CORRECTED: "Attendance corrected",
  OUTCOME_CORRECTED: "Assessment corrected",
};

/**
 * Why a session can't take bookings, a resource can't be used, or a start or
 * acceptance isn't possible (booking blockers, resource and start blockers).
 */
export const BLOCKER_LABELS: Record<string, string> = {
  SESSION_NOT_SCHEDULED: "The session has started, ended or been cancelled",
  SESSION_OVERDUE: "The session's time has passed",
  SESSION_START_PASSED: "The session has already started",
  VEHICLE_REQUIRED: "No vehicle assigned",
  INSTRUCTOR_REQUIRED: "No instructor assigned",
  INSTRUCTOR_ACCEPTANCE_PENDING: "The instructor hasn't accepted the current details",
  INSTRUCTOR_DECLINED: "The instructor declined",
  INSTRUCTOR_WITHDREW: "The instructor withdrew",
  ASSIGNMENT_NOT_PENDING: "There's nothing to answer",
  ASSIGNED_INSTRUCTOR_ONLY: "Only the session's instructor can do this",
  VEHICLE_NOT_USABLE: "The vehicle is out of service",
  VEHICLE_NOT_IN_BRANCH: "The vehicle isn't available to this branch",
  VEHICLE_CLASS_MISMATCH: "The vehicle isn't for this class",
  VEHICLE_CLASS_NOT_OFFERED: "The branch doesn't offer this class",
  VEHICLE_BOOKING_CONFLICT: "The vehicle is booked elsewhere then",
  VEHICLE_RESERVED_FOR_TRAINING: "The vehicle has another training session then",
  VEHICLE_IN_TRAINING: "The vehicle is in a running session",
  VEHICLE_IN_USE: "The vehicle is in use",
  VEHICLE_RENTED_OUT: "The vehicle is rented out then",
  INSTRUCTOR_NOT_ASSIGNABLE: "The instructor can't take sessions",
  INSTRUCTOR_NOT_IN_BRANCH: "The instructor doesn't work in this branch",
  INSTRUCTOR_NOT_QUALIFIED: "The instructor isn't qualified for this class",
};

export const blockerText = (code: string | null | undefined): string | null =>
  code ? (BLOCKER_LABELS[code] ?? code.replace(/_/g, " ").toLowerCase()) : null;

/** No learner permit is needed: the instructor checks the existing licence instead (never blocks). */
export const EXISTING_LICENCE_CONDITION = "OTHER_DRIVING_AUTHORIZATION_REQUIRED";

/** Vehicle-related conditions added to the learner-permit ones (shared/constants/learner-permits). */
export const DRIVING_CONDITION_LABELS: Record<string, string> = {
  CLASS_NOT_ON_APPLICATION: "The class is no longer on the application",
  OTHER_DRIVING_AUTHORIZATION_REQUIRED: "No learner permit needed: check their existing licence",
  AUTOMATIC_VEHICLE_REQUIRED: "Automatic vehicle required",
  ADAPTED_VEHICLE_REQUIRED: "Adapted vehicle required",
  APPLICANT_OWNED_VEHICLE_REQUIRED: "Must drive their own vehicle",
  FURTHER_AUTHORITY_APPROVAL_REQUIRED: "Authority approval needed",
};

export const PERMIT_REQUIREMENT_LABELS: Record<string, string> = {
  REQUIRED: "Learner permit required",
  NOT_REQUIRED: "No learner permit needed (existing licence)",
  UNRESOLVED: "Permit requirement not determined",
  NO_STAGE: "No learner permit stage",
};
