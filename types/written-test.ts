import type { ApplicationStatus, StageApplicability, StageProgress } from "@/types/licence-application";
import type { TheorySummaryCode } from "@/types/theory-training";

/** The official DMT written exam (Chunk 12). The school records it; it never grades it. */

type PersonRef = { id: string; fullName: string };

export type WrittenTestStatus = "SCHEDULED" | "AWAITING_RESULT" | "COMPLETED" | "ABSENT" | "CANCELLED";
export type WrittenTestResult = "PASSED" | "FAILED";
export type WrittenTestMethod = "PAPER" | "COMPUTER" | "OTHER";
export type ExamLanguage = "SINHALA" | "TAMIL" | "ENGLISH";

export type WrittenTestSummaryCode =
  | "NOT_SCHEDULED"
  | "SCHEDULED"
  | "ATTENDANCE_OVERDUE"
  | "AWAITING_RESULT"
  | "FOLLOW_UP"
  | "PASSED"
  | "NOT_REQUIRED"
  | "PENDING_CONFIRMATION";

export type WrittenTestQueue =
  | "ALL"
  | "NEEDS_CONFIRMATION"
  | "PASSED"
  | "AWAITING"
  | "UPCOMING"
  | "FOLLOW_UP"
  | "NOT_SCHEDULED";

/** A compact appointment (summaries and list rows). Dates are YYYY-MM-DD. */
export type AppointmentBrief = {
  id: string;
  appointmentNumber: number;
  status: WrittenTestStatus;
  result: WrittenTestResult | null;
  scheduledDate: string;
  /** HH:mm. */
  scheduledTime: string | null;
  actualExamDate: string | null;
};

export type WrittenTestCounts = {
  appointments: number;
  attended: number;
  passed: number;
  failed: number;
  absent: number;
  cancelled: number;
};

/** `writtenTest` on the WRITTEN_TEST item of GET …/stages. */
export type WrittenTestSummary = {
  applicability: StageApplicability;
  summaryCode: WrittenTestSummaryCode;
  progressStatus: StageProgress;
  currentAppointment: AppointmentBrief | null;
  lastOutcome: AppointmentBrief | null;
  effectivePass: { attemptId: string; actualExamDate: string | null } | null;
  counts: WrittenTestCounts;
  /** A pass next to an open appointment. */
  needsReview: boolean;
};

export type WrittenTestEventKind =
  | "SCHEDULED"
  | "RESCHEDULED"
  | "APPOINTMENT_CORRECTED"
  | "CANCELLED"
  | "ATTENDED"
  | "ABSENT"
  | "RESULT_RECORDED"
  | "RESULT_CORRECTED"
  | "HISTORICAL_RECORDED";

/** An appointment's history entry (oldest first). `previous`/`next` hold the changed fields. */
export type WrittenTestEvent = {
  id: string;
  kind: WrittenTestEventKind | string;
  previous: Record<string, unknown> | null;
  next: Record<string, unknown> | null;
  notes: string | null;
  actor: PersonRef;
  createdAt: string;
};

export type WrittenTestAttempt = {
  id: string;
  applicationId: string;
  appointmentNumber: number;
  status: WrittenTestStatus;
  /** Recorded later (a past exam). */
  historical: boolean;
  /** Send back as `expectedVersion` on corrections. */
  version: number;
  appointment: {
    scheduledDate: string;
    scheduledTime: string | null;
    location: string | null;
    language: ExamLanguage | null;
    method: WrittenTestMethod | null;
    examReference: string | null;
    notes: string | null;
  };
  actualExamDate: string | null;
  absenceNotes: string | null;
  result: WrittenTestResult | null;
  score: number | null;
  maximumScore: number | null;
  resultReference: string | null;
  resultNotes: string | null;
  rescheduledFromAttemptId: string | null;
  scheduledBy: PersonRef;
  scheduledAt: string;
  attendance: { recordedAt: string; recordedBy: PersonRef | null } | null;
  resultRecorded: { recordedAt: string; recordedBy: PersonRef | null } | null;
  cancellation: { at: string; by: PersonRef | null; reason: string | null } | null;
  /** Readiness warnings acknowledged when it was scheduled. */
  acknowledgements: {
    id: string;
    warningCode: string;
    details: Record<string, unknown> | null;
    actor: PersonRef;
    createdAt: string;
  }[];
  history: WrittenTestEvent[];
  /** Only with APPLICATION_FINANCE_VIEW. */
  reExaminationFee?: {
    id: string;
    revisionNumber: number;
    previousAmount: string | null;
    agreedAmount: string;
    agreedAt: string;
    agreedBy: PersonRef;
  } | null;
};

export type WrittenTestCapabilities = {
  canSchedule: boolean;
  canRecordOutcome: boolean;
  canCorrect: boolean;
  canRecordHistorical: boolean;
  canAddFee: boolean;
};

/** GET /licence-applications/:id/written-tests (and every command's `writtenTests`). */
export type WrittenTestOverview = {
  stageId: string | null;
  applicationStatus: ApplicationStatus;
  summary: WrittenTestSummary & { onHold: boolean; closedWithOpenAppointment: boolean };
  capabilities: WrittenTestCapabilities;
  history: { items: WrittenTestAttempt[]; total: number; page: number; pageSize: number };
};

export type ReadinessWarning = {
  /** Present on GET readiness; error details carry the raw warning (derive it). */
  key?: string;
  code: string;
  message: string;
  acknowledgementRequired: boolean;
  details: Record<string, unknown>;
};

/** GET …/written-tests/readiness?date. Never an eligibility decision. */
export type ExamReadiness = {
  date?: string;
  blockers: { code: string; message: string }[];
  warnings: ReadinessWarning[];
  acknowledgementsRequired?: string[];
  fingerprint: string;
};

export type WrittenTestCommandResult = {
  attemptId: string;
  /** e.g. a failed exam with a fee corrected to passed: review the fee in Payments. */
  financialReviewRequired: boolean;
  theoryTraining: "REOPENED" | "ALREADY_INCOMPLETE" | null;
  writtenTests: WrittenTestOverview;
};

export type WrittenTestRow = {
  application: {
    id: string;
    applicationNumber: string;
    status: ApplicationStatus;
    nameWithInitials: string;
    hasPhoto: boolean;
    applicationType: { code: string; name: string };
  };
  applicability: StageApplicability;
  queue: Exclude<WrittenTestQueue, "ALL">;
  summaryCode: WrittenTestSummaryCode;
  progressStatus: StageProgress;
  currentAppointment: AppointmentBrief | null;
  lastOutcome: AppointmentBrief | null;
  counts: WrittenTestCounts;
  relevantDate: string | null;
  theory: { summaryCode: TheorySummaryCode; progressStatus: StageProgress } | null;
  onHold: boolean;
  needsReview: boolean;
  actions: { canSchedule: boolean; canRecordOutcome: boolean };
};

export type WrittenTestPage = {
  items: WrittenTestRow[];
  total: number;
  counts: Record<WrittenTestQueue, number>;
  /** More than 2,000 open applications: the oldest are left out. */
  truncated: boolean;
  page: number;
  pageSize: number;
};

export type WrittenTestFilters = {
  queue: WrittenTestQueue;
  search: string;
  from: string | null;
  to: string | null;
  page: number;
  pageSize: number;
};

// ── Inputs ─────────────────────────────────────────────────────────────────

export type AppointmentFields = {
  scheduledDate: string;
  scheduledTime?: string;
  location?: string;
  language?: ExamLanguage;
  method?: WrittenTestMethod;
  examReference?: string;
  notes?: string;
};

export type ReviewFields = {
  acknowledgedWarningCodes: string[];
  expectedReadinessFingerprint: string;
};

export type ScheduleInput = AppointmentFields & ReviewFields & { requestId: string };
export type RescheduleInput = ScheduleInput & { reason: string };

/** Only changed fields; a date/time change needs the review fields. */
export type CorrectAppointmentInput = Partial<AppointmentFields> &
  Partial<ReviewFields> & { expectedVersion: number; reason: string };

export type AttendanceInput =
  | { status: "ATTENDED"; actualExamDate: string }
  | { status: "ABSENT"; notes?: string };

export type FeeInput = { amount: string; expectedFinancialSequence: number; notes?: string };

export type ScoreFields = {
  score?: number | null;
  maximumScore?: number | null;
  resultReference?: string;
  notes?: string;
};

export type ResultInput = ScoreFields & {
  result: WrittenTestResult;
  actualExamDate?: string;
  /** FAILED only. */
  reExaminationFee?: FeeInput;
  /** FAILED only. */
  reopenTheoryTraining?: { reason: string };
};

export type CorrectResultInput = ScoreFields & {
  expectedVersion: number;
  reason: string;
  status: "COMPLETED" | "ABSENT";
  result?: WrittenTestResult;
  actualExamDate?: string;
};

export type HistoricalInput = ScoreFields & {
  requestId: string;
  reason: string;
  status: "COMPLETED" | "ABSENT";
  result?: WrittenTestResult;
  actualExamDate: string;
  scheduledDate?: string;
  location?: string;
  examReference?: string;
};
