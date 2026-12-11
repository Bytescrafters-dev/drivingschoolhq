import type {
  ExamLanguage,
  WrittenTestEventKind,
  WrittenTestMethod,
  WrittenTestQueue,
  WrittenTestResult,
  WrittenTestStatus,
} from "@/types/written-test";

export const WRITTEN_TEST_STATUS_LABELS: Record<WrittenTestStatus, string> = {
  SCHEDULED: "Scheduled",
  AWAITING_RESULT: "Awaiting result",
  COMPLETED: "Completed",
  ABSENT: "Absent",
  CANCELLED: "Cancelled",
};

export const WRITTEN_TEST_RESULT_LABELS: Record<WrittenTestResult, string> = {
  PASSED: "Passed",
  FAILED: "Failed",
};

export const WRITTEN_TEST_QUEUES: WrittenTestQueue[] = [
  "ALL",
  "NEEDS_CONFIRMATION",
  "AWAITING",
  "UPCOMING",
  "FOLLOW_UP",
  "NOT_SCHEDULED",
  "PASSED",
];

export const WRITTEN_TEST_QUEUE_LABELS: Record<WrittenTestQueue, string> = {
  ALL: "All",
  NEEDS_CONFIRMATION: "Needs confirmation",
  AWAITING: "Awaiting",
  UPCOMING: "Upcoming",
  FOLLOW_UP: "Follow-up",
  NOT_SCHEDULED: "Not scheduled",
  PASSED: "Passed",
};

export const WRITTEN_TEST_QUEUE_HINTS: Record<WrittenTestQueue, string> = {
  ALL: "Open applications whose written test is required, offered or awaiting confirmation.",
  NEEDS_CONFIRMATION: "Confirm with the DMT whether the written test is required.",
  AWAITING: "Attended and waiting for the result, or the date has passed with nothing recorded.",
  UPCOMING: "An appointment is ahead.",
  FOLLOW_UP: "The last exam was failed or missed, and nothing is booked.",
  NOT_SCHEDULED: "Nothing booked yet.",
  PASSED: "The written test is passed.",
};

export const EXAM_LANGUAGES: ExamLanguage[] = ["SINHALA", "TAMIL", "ENGLISH"];
export const EXAM_LANGUAGE_LABELS: Record<ExamLanguage, string> = {
  SINHALA: "Sinhala",
  TAMIL: "Tamil",
  ENGLISH: "English",
};

export const EXAM_METHODS: WrittenTestMethod[] = ["PAPER", "COMPUTER", "OTHER"];
export const EXAM_METHOD_LABELS: Record<WrittenTestMethod, string> = {
  PAPER: "Paper",
  COMPUTER: "Computer",
  OTHER: "Other",
};

export const WRITTEN_TEST_EVENT_LABELS: Record<WrittenTestEventKind, string> = {
  SCHEDULED: "Scheduled",
  RESCHEDULED: "Rescheduled",
  APPOINTMENT_CORRECTED: "Appointment corrected",
  CANCELLED: "Cancelled",
  ATTENDED: "Attended",
  ABSENT: "Marked absent",
  RESULT_RECORDED: "Result recorded",
  RESULT_CORRECTED: "Result corrected",
  HISTORICAL_RECORDED: "Recorded later",
};

/** Field names inside history `previous`/`next`. */
export const WRITTEN_TEST_FIELD_LABELS: Record<string, string> = {
  scheduledDate: "Date",
  scheduledTime: "Time",
  location: "Location",
  language: "Language",
  method: "Method",
  examReference: "DMT reference",
  appointmentNotes: "Notes",
  status: "Status",
  result: "Result",
  actualExamDate: "Exam date",
  score: "Score",
  maximumScore: "Out of",
  resultReference: "Result reference",
  resultNotes: "Result notes",
  absenceNotes: "Absence notes",
};

/** The price-revision reason the result/fee actions create (finances). */
export const REEXAMINATION_FEE_REASON = "WRITTEN_TEST_REEXAMINATION_FEE";

export const WRITTEN_TEST_STAGE = "WRITTEN_TEST";
