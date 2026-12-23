import type { ApplicationStatus, StageApplicability, StageProgress } from "@/types/licence-application";
import type { PaginatedResponse } from "@/types/pagination";
import type { WarningAcknowledgement } from "@/lib/training-warnings";

type PersonRef = { id: string; fullName: string };

export type TheorySessionStatus = "SCHEDULED" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED";
export type TheoryLanguage = "SINHALA" | "TAMIL" | "ENGLISH";
export type AttendanceStatus = "PENDING" | "ATTENDED" | "ABSENT" | "CANCELLED";
export type TheoryOutcome = "SUFFICIENT" | "MORE_TRAINING_REQUIRED";

export type SessionCounts = {
  enrolled: number;
  pending: number;
  attended: number;
  absent: number;
  cancelled: number;
  pendingFeedback: number;
};

/** A list item (sessions, my-sessions, follow-ups). */
export type TheorySession = {
  id: string;
  title: string | null;
  status: TheorySessionStatus;
  scheduledStartAt: string;
  scheduledEndAt: string;
  actualStartAt: string | null;
  actualEndAt: string | null;
  branch: { id: string; name: string };
  trainer: PersonRef | null;
  capacity: number | null;
  language: TheoryLanguage | null;
  location: string | null;
  counts: SessionCounts;
  /** SCHEDULED and past its end: reschedule or cancel. */
  isOverdue: boolean;
  isFull: boolean;
  isOverCapacity: boolean;
};

export type TheorySessionPage = PaginatedResponse<TheorySession>;

export type StartBlocker = "SESSION_NOT_SCHEDULED" | "TRAINER_REQUIRED" | "ASSIGNED_TRAINER_ONLY";

/** Hints for the buttons; the server re-checks every action. */
export type SessionCapabilities = {
  canStart: boolean;
  startBlocker: StartBlocker | null;
  canComplete: boolean;
  canRecordAttendance: boolean;
  canRecordOutcome: boolean;
  canEnrol: boolean;
  canEnrolWalkIn: boolean;
  canAssignTrainer: boolean;
  canEdit: boolean;
  canCancel: boolean;
};

export type Participant = {
  id: string;
  sessionId: string;
  applicationId: string;
  cycle: number;
  attendanceStatus: AttendanceStatus;
  attendanceSource: "QR" | "MANUAL" | null;
  attendedAt: string | null;
  outcome: TheoryOutcome | null;
  feedback: string | null;
  outcomeRecordedAt: string | null;
  walkIn: boolean;
  enrolledAt: string;
  rescheduledFromParticipantId: string | null;
  application: {
    id: string;
    applicationNumber: string;
    status: ApplicationStatus;
    nameWithInitials: string;
    hasPhoto: boolean;
  };
  absenceNotes: string | null;
  attendanceRecordedBy: PersonRef | null;
  outcomeRecordedBy: PersonRef | null;
  enrolledBy: PersonRef | null;
  cancellation: { at: string; by: PersonRef; reason: string } | null;
};

export type TheorySessionDetail = TheorySession & {
  notes: string | null;
  createdBy: PersonRef | null;
  createdAt: string;
  startedBy: PersonRef | null;
  completedBy: PersonRef | null;
  cancellation: { at: string; by: PersonRef; reason: string } | null;
  capabilities: SessionCapabilities;
  participants: Participant[];
};

export type TheorySessionFilters = {
  /** YYYY-MM-DD (inclusive). */
  from: string | null;
  to: string | null;
  status: TheorySessionStatus | null;
  /** A trainer id, or "unassigned". */
  trainer: string | null;
  overdue: boolean;
  overCapacity: boolean;
  page: number;
  pageSize: number;
};

export type SessionInput = {
  title?: string;
  scheduledStartAt: string;
  scheduledEndAt: string;
  trainerTenantUserId?: string;
  capacity?: number;
  language?: TheoryLanguage;
  location?: string;
  notes?: string;
  acknowledgement?: WarningAcknowledgement;
};

/** PATCH (SCHEDULED only); no trainer. null clears an optional field. */
export type SessionPatch = {
  title?: string | null;
  scheduledStartAt?: string;
  scheduledEndAt?: string;
  capacity?: number | null;
  language?: TheoryLanguage | null;
  location?: string | null;
  notes?: string | null;
  acknowledgeCapacityBelowEnrolment?: boolean;
  acknowledgement?: WarningAcknowledgement;
};

export type AssignTrainerInput = {
  trainerTenantUserId: string | null;
  reason?: string;
  acknowledgement?: WarningAcknowledgement;
};

// ── Bookings and follow-ups (step 2) ───────────────────────────────────────

/** An open application of the branch that can be booked. */
export type EligibleApplication = {
  id: string;
  applicationNumber: string;
  nameWithInitials: string;
  status: ApplicationStatus;
  applicationType?: { code: string; name: string } | null;
};

export type EnrolInput = { requestId: string; applicationId: string; acknowledgeCapacityExceeded?: boolean; acknowledgement?: WarningAcknowledgement };
export type BulkEnrolInput = { applicationIds: string[]; acknowledgeCapacityExceeded?: boolean; acknowledgement?: WarningAcknowledgement };
export type RescheduleInput = { targetSessionId: string; reason: string; acknowledgeCapacityExceeded?: boolean; acknowledgement?: WarningAcknowledgement };

/** `details` of 409 SESSION_CAPACITY_EXCEEDED. */
export type CapacityDetails = {
  capacity: number;
  currentParticipants: number;
  resultingParticipants: number;
  acknowledgementRequired?: boolean;
};

export type FollowUpApplication = {
  id: string;
  applicationNumber: string;
  status: ApplicationStatus;
  nameWithInitials: string;
};

export type FollowUps = {
  counts: {
    FURTHER_TRAINING: number;
    NEEDS_RESCHEDULING: number;
    PENDING_FEEDBACK: number;
    OVERDUE_SESSIONS: number;
    UNASSIGNED_UPCOMING: number;
  };
  /** No upcoming booking. */
  furtherTraining: FollowUpApplication[];
  /** Absent, no upcoming booking. */
  needsRescheduling: FollowUpApplication[];
  pendingFeedback: {
    participantId: string;
    attendedAt: string | null;
    session: {
      id: string;
      title: string | null;
      status: TheorySessionStatus;
      scheduledStartAt: string;
      trainer: PersonRef | null;
    };
    application: FollowUpApplication;
  }[];
  overdueSessions: TheorySession[];
  unassignedUpcoming: TheorySession[];
};

// ── Application stage (step 3) ─────────────────────────────────────────────

export type TheorySummaryCode =
  | "NOT_SCHEDULED"
  | "SCHEDULED"
  | "AWAITING_FEEDBACK"
  | "FURTHER_TRAINING_REQUIRED"
  | "NEEDS_RESCHEDULING"
  | "COMPLETED"
  | "NOT_REQUIRED"
  | "PENDING_CONFIRMATION";

/** `theory` on the THEORY_TRAINING item of GET …/stages. Counts cover all cycles. */
export type TheorySummary = {
  applicability: StageApplicability;
  summaryCode: TheorySummaryCode;
  progressStatus: StageProgress;
  currentCycle: number;
  currentCycleOutcome: TheoryOutcome | null;
  needsFurtherTraining: boolean;
  needsRescheduling: boolean;
  counts: {
    enrolled: number;
    attended: number;
    absent: number;
    cancelled: number;
    pendingFeedback: number;
    upcoming: number;
  };
  nextSessionAt: string | null;
  completedAt: string | null;
};

export type TheoryEventType =
  | "ENROLLED"
  | "WALKED_IN"
  | "CANCELLED"
  | "ATTENDED"
  | "ABSENT"
  | "OUTCOME_RECORDED"
  | "ATTENDANCE_CORRECTED"
  | "OUTCOME_CORRECTED";

/** A booking event (oldest first). Reasons and absence notes are in `notes`. */
export type TheoryEvent = {
  id: string;
  kind: TheoryEventType | string;
  fromAttendance: AttendanceStatus | null;
  toAttendance: AttendanceStatus | null;
  outcome: TheoryOutcome | null;
  /** Outcome events only. */
  feedback: string | null;
  notes: string | null;
  actor: PersonRef | null;
  createdAt: string;
};

export type TheoryHistorySession = {
  id: string;
  title: string | null;
  status: TheorySessionStatus;
  scheduledStartAt: string;
  scheduledEndAt: string;
  actualStartAt: string | null;
  actualEndAt: string | null;
  location: string | null;
  trainer: PersonRef | null;
};

/** One booking of the application, newest first. */
export type TheoryHistoryItem = Pick<
  Participant,
  "id" | "cycle" | "attendanceStatus" | "attendanceSource" | "attendedAt" | "outcome" | "feedback" | "walkIn"
> &
  Partial<Pick<Participant, "absenceNotes" | "cancellation" | "rescheduledFromParticipantId" | "enrolledAt">> & {
    session: TheoryHistorySession;
    events: TheoryEvent[];
  };

/** GET /licence-applications/:id/theory-training. */
export type ApplicationTheory = {
  stageId: string;
  summary: TheorySummary & {
    completedByTenantUserId: string | null;
    nextSession: TheoryHistorySession | null;
  };
  capabilities: { canSchedule: boolean; canReopen: boolean };
  history: PaginatedResponse<TheoryHistoryItem>;
};

/** GET …/theory-training/available-sessions: upcoming sessions of the application's branch. */
export type AvailableSessions = { items: TheorySession[] };

export type ScheduleTheoryInput = { requestId: string; sessionId: string; acknowledgeCapacityExceeded?: boolean; acknowledgement?: WarningAcknowledgement };

// ── Running a session (step 4) ─────────────────────────────────────────────

export type MySessionsScope = "today" | "upcoming" | "ongoing" | "history" | "all";

export type ScanCheckInKind = "ATTENDED" | "ALREADY_ATTENDED" | "MARKED_ABSENT" | "NOT_ENROLLED";

/** POST /sessions/:id/scan. */
export type ScanCheckInResult = {
  result: ScanCheckInKind;
  participant: Participant | null;
  application: { id: string; applicationNumber: string; status: ApplicationStatus; nameWithInitials: string };
  photo: { url: string; expiresAt: string } | null;
  canWalkIn: boolean;
  walkInBlocker: string | null;
};

export type MarkedAttendance = "ATTENDED" | "ABSENT";

export type AttendanceInput = { status: MarkedAttendance; absenceNotes?: string };
export type BulkAttendanceInput = { participantIds: string[]; status: MarkedAttendance };

/** One of applicationId or code (the QR text). */
export type WalkInInput = {
  requestId: string;
  applicationId?: string;
  code?: string;
  markAttended?: boolean;
  acknowledgeCapacityExceeded?: boolean;
  acknowledgement?: WarningAcknowledgement;
};

export type CompleteInput = { markRemainingAbsent?: boolean };
/** `details` of 409 PENDING_ATTENDANCE. */
export type PendingAttendanceDetails = { count: number; participantIds: string[] };

export type OutcomeInput = { outcome: TheoryOutcome; feedback: string };
export type CorrectAttendanceInput = { status: MarkedAttendance; reason: string };
export type CorrectOutcomeInput = { outcome: TheoryOutcome; feedback: string; reason: string };
