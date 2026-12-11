import type {
  AttendanceStatus,
  TheoryLanguage,
  TheoryOutcome,
  TheorySessionStatus,
} from "@/types/theory-training";

export const THEORY_SESSION_STATUSES: TheorySessionStatus[] = [
  "SCHEDULED",
  "IN_PROGRESS",
  "COMPLETED",
  "CANCELLED",
];

export const THEORY_SESSION_STATUS_LABELS: Record<TheorySessionStatus, string> = {
  SCHEDULED: "Scheduled",
  IN_PROGRESS: "In progress",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
};

export const THEORY_LANGUAGES: TheoryLanguage[] = ["SINHALA", "TAMIL", "ENGLISH"];

export const THEORY_LANGUAGE_LABELS: Record<TheoryLanguage, string> = {
  SINHALA: "Sinhala",
  TAMIL: "Tamil",
  ENGLISH: "English",
};

export const ATTENDANCE_LABELS: Record<AttendanceStatus, string> = {
  PENDING: "Booked",
  ATTENDED: "Present",
  ABSENT: "Absent",
  CANCELLED: "Cancelled",
};

export const THEORY_OUTCOME_LABELS: Record<TheoryOutcome, string> = {
  SUFFICIENT: "Sufficient",
  MORE_TRAINING_REQUIRED: "More training required",
};

/** The trainer filter value for sessions without a trainer. */
export const UNASSIGNED_TRAINER = "unassigned";

export const THEORY_EVENT_LABELS: Record<string, string> = {
  ENROLLED: "Booked",
  WALKED_IN: "Walked in",
  CANCELLED: "Booking cancelled",
  ATTENDED: "Marked present",
  ABSENT: "Marked absent",
  OUTCOME_RECORDED: "Outcome recorded",
  ATTENDANCE_CORRECTED: "Attendance corrected",
  OUTCOME_CORRECTED: "Outcome corrected",
};
