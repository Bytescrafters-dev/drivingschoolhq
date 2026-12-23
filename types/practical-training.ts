import type { ApplicationStatus, ApplicationClassStatus, StageApplicability, StageProgress } from "@/types/licence-application";
import type { PermitValidity } from "@/types/learner-permit";
import type { PaginatedResponse } from "@/types/pagination";
import type { TransmissionType } from "@/types/vehicle";
import type { TrainingWarning, WarningAcknowledgement } from "@/lib/training-warnings";

// Practical (driving) training — Chunk 14. Completion is only the instructor's
// SUFFICIENT assessment; nothing here says anything about the official test.

type PersonRef = { id: string; fullName: string };

export type PracticalSessionStatus = "SCHEDULED" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED";

/** Derived for display; never a stored status. */
export type PracticalSessionLabel =
  | "AWAITING_VEHICLE"
  | "AWAITING_INSTRUCTOR"
  | "AWAITING_ACCEPTANCE"
  | "INSTRUCTOR_DECLINED"
  | "INSTRUCTOR_WITHDREW"
  | "OPEN_FOR_ENROLMENT"
  | "NEEDS_REVIEW"
  | "OVERDUE"
  | "IN_PROGRESS"
  | "COMPLETED"
  | "CANCELLED";

export type AssignmentStatus = "PENDING_ACCEPTANCE" | "ACCEPTED" | "DECLINED" | "WITHDRAWN";
export type PracticalAttendance = "PENDING" | "ATTENDED" | "ABSENT" | "CANCELLED";
export type MarkedAttendance = "ATTENDED" | "ABSENT";
export type PracticalOutcome = "SUFFICIENT" | "MORE_TRAINING_REQUIRED";
export type DrivingAuthorization = "LEARNER_PERMIT" | "EXISTING_LICENCE_CONFIRMED";

export type PracticalSummaryCode =
  | "NOT_SCHEDULED"
  | "REOPENED"
  | "SCHEDULED"
  | "IN_SESSION"
  | "AWAITING_FEEDBACK"
  | "FURTHER_TRAINING_REQUIRED"
  | "NEEDS_RESCHEDULING"
  | "COMPLETED";

export type OverallPracticalStatus = "NOT_REQUIRED" | "PENDING" | "IN_PROGRESS" | "COMPLETED";

// ── Sessions ───────────────────────────────────────────────────────────────

export type PracticalVehicle = {
  id: string;
  registrationNumber: string;
  make: string;
  model: string;
  transmission: TransmissionType | null;
  hasDualControls: boolean;
};

export type InstructorAssignment = {
  id: string;
  instructorProfileId: string;
  instructor: PersonRef;
  status: AssignmentStatus;
  /** The session revision this offer was for. */
  revision: number;
  assignedAt: string;
  assignedBy: PersonRef;
  note: string | null;
  acceptedAt: string | null;
  respondedAt: string | null;
  responseReason: string | null;
  supersededAt: string | null;
  supersededReason: string | null;
};

export type PracticalSessionCounts = {
  enrolled: number;
  pending: number;
  attended: number;
  absent: number;
  cancelled: number;
  openTurns: number;
  pendingFeedback: number;
};

export type PracticalSession = {
  id: string;
  status: PracticalSessionStatus;
  label: PracticalSessionLabel;
  revision: number;
  vehicleClass: { id: string; code: string; name: string };
  branch: { id: string; name: string };
  scheduledStartAt: string;
  scheduledEndAt: string;
  actualStartAt: string | null;
  actualEndAt: string | null;
  location: string | null;
  capacity: number | null;
  vehicle: PracticalVehicle | null;
  assignment: InstructorAssignment | null;
  counts: PracticalSessionCounts;
  canAcceptBookings: boolean;
  /** Why it doesn't take ordinary bookings (a booking or resource code). */
  bookingBlocker: string | null;
  isOverdue: boolean;
  isOverrunning: boolean;
  isFull: boolean;
  isOverCapacity: boolean;
};

export type PracticalSessionPage = PaginatedResponse<PracticalSession>;

/** UI hints only: every action re-checks on the server. */
export type SessionCapabilities = {
  canEdit: boolean;
  canSetVehicle: boolean;
  canSetInstructor: boolean;
  canCancel: boolean;
  canAccept: boolean;
  acceptBlocker: string | null;
  canDecline: boolean;
  canWithdrawAcceptance: boolean;
  canEnrol: boolean;
  canEnrolWalkIn: boolean;
  canStart: boolean;
  startBlocker: string | null;
  canRecordAttendance: boolean;
  canStartTurn: boolean;
  canComplete: boolean;
  canRecordOutcome: boolean;
  canCorrect: boolean;
};

export type DrivingTurn = {
  id: string;
  startedAt: string;
  endedAt: string | null;
  /** Whole seconds, once ended. */
  durationSeconds: number | null;
  authorization: DrivingAuthorization;
  existingLicenceNote: string | null;
  notes: string | null;
};

/** Fields of every booking (roster and history). */
type BookingFields = {
  id: string;
  sessionId: string;
  applicationId: string;
  applicationVehicleClassId: string;
  cycle: number;
  attendanceStatus: PracticalAttendance;
  attendanceSource: "QR" | "MANUAL" | null;
  attendedAt: string | null;
  absenceNotes: string | null;
  noDrivingReason: string | null;
  outcome: PracticalOutcome | null;
  feedback: string | null;
  outcomeRecordedAt: string | null;
  enrolmentSource: "STAFF" | "INSTRUCTOR";
  walkIn: boolean;
  /** Booked with open driving conditions. */
  conditional: boolean;
  enrolledAt: string;
  rescheduledFromParticipantId: string | null;
  activeTurn: { id: string; startedAt: string } | null;
  turns: DrivingTurn[];
  drivingSeconds: number;
  /** Drove and not assessed since. */
  feedbackDue: boolean;
  attendanceRecordedBy: PersonRef | null;
  outcomeRecordedBy: PersonRef | null;
  enrolledBy: PersonRef;
  cancellation: { at: string; by: PersonRef | null; reason: string | null } | null;
};

export type PracticalParticipant = BookingFields & {
  classStatus: ApplicationClassStatus;
  application: {
    id: string;
    applicationNumber: string;
    status: ApplicationStatus;
    nameWithInitials: string;
    hasPhoto: boolean;
  };
};

export type SessionOdometer = {
  currentKm: number | null;
  startKm: number | null;
  startException: string | null;
  endKm: number | null;
  endException: string | null;
  /** null: unknown (a reading missing, or the odometer corrected meanwhile). */
  distanceKm: number | null;
  corrected: boolean;
};

export type PracticalSessionDetail = PracticalSession & {
  notes: string | null;
  completionNotes: string | null;
  odometer: SessionOdometer;
  createdBy: PersonRef;
  createdAt: string;
  startedBy: PersonRef | null;
  completedBy: PersonRef | null;
  cancellation: { at: string; by: PersonRef | null; reason: string | null } | null;
  capabilities: SessionCapabilities;
  /** Every offer and answer, newest first. */
  assignments: InstructorAssignment[];
  participants: PracticalParticipant[];
};

export type PracticalSessionFilters = {
  page: number;
  pageSize: number;
  /** yyyy-MM-dd (local). */
  from: string | null;
  to: string | null;
  status: PracticalSessionStatus | null;
  vehicleClassCode: string | null;
  vehicleId: string | null;
  instructorProfileId: string | null;
  assignment: AssignmentStatus | "UNASSIGNED" | null;
  overdue: boolean;
  bookable: boolean;
};

export type PracticalSessionInput = {
  vehicleClassCode: string;
  scheduledStartAt: string;
  scheduledEndAt: string;
  vehicleId?: string | null;
  instructorProfileId?: string | null;
  instructorNote?: string | null;
  capacity?: number | null;
  location?: string | null;
  notes?: string | null;
  acknowledgement?: WarningAcknowledgement;
};

/** PATCH (SCHEDULED only); no vehicle or instructor. null clears an optional field. */
export type PracticalSessionPatch = {
  expectedRevision?: number;
  vehicleClassCode?: string;
  scheduledStartAt?: string;
  scheduledEndAt?: string;
  capacity?: number | null;
  location?: string | null;
  notes?: string | null;
  acknowledgement?: WarningAcknowledgement;
};

export type SetVehicleInput = {
  vehicleId: string | null;
  reason?: string;
  expectedRevision?: number;
  acknowledgement?: WarningAcknowledgement;
};

export type SetInstructorInput = {
  instructorProfileId: string | null;
  reason?: string;
  note?: string;
  expectedRevision?: number;
  acknowledgement?: WarningAcknowledgement;
};

export type ResourceQuery = {
  vehicleClassCode: string;
  startAt: string;
  endAt: string;
  sessionId?: string;
};

export type EligibleVehicle = PracticalVehicle & {
  isOwnVehicle: boolean;
  eligible: boolean;
  blocker: string | null;
};

export type EligibleInstructor = {
  instructorProfileId: string;
  fullName: string;
  tenantUserId: string;
  eligible: boolean;
  blocker: string | null;
  warnings: TrainingWarning[];
};

// ── Instructor ─────────────────────────────────────────────────────────────

export type PracticalMyScope = "today" | "awaiting" | "upcoming" | "ongoing" | "history" | "all";

export type AcceptInput = { revision: number; acknowledgement?: WarningAcknowledgement };
export type TurnDownInput = { revision: number; reason: string };

// ── Bookings ───────────────────────────────────────────────────────────────

export type PracticalEligibleApplication = {
  id: string;
  applicationNumber: string;
  status: ApplicationStatus;
  applicationType: { code: string; name: string } | null;
  applicant: { nameWithInitials: string };
};

export type PracticalEnrolInput = { requestId: string; applicationId: string; acknowledgement?: WarningAcknowledgement };
export type PracticalBulkEnrolInput = { applicationIds: string[]; acknowledgement?: WarningAcknowledgement };
export type PracticalRescheduleInput = {
  targetSessionId: string;
  reason: string;
  acknowledgement?: WarningAcknowledgement;
};

// ── Running a session ──────────────────────────────────────────────────────

/** What an instructor may know: conditions and restrictions, no records. */
export type DrivingReadiness = {
  evaluatedForDate: string;
  /** Nothing recorded stands in the way (never "eligible"). */
  clear: boolean;
  conditions: string[];
  permitRequirement: "REQUIRED" | "NOT_REQUIRED" | "UNRESOLVED" | "NO_STAGE";
  permitValidity: PermitValidity | "MISSING";
  permitValidUntil: string | null;
  officialRestrictions: string | null;
  medicalRestrictions: string[];
};

export type RosterReadiness = {
  items: { participantId: string; drivingReadiness: DrivingReadiness | null }[];
};

/** Exactly one of a reading and the reason there is none. */
export type OdometerInput = { odometerKm: number } | { odometerException: string };

export type StartPracticalInput = OdometerInput & { acknowledgement?: WarningAcknowledgement };

export type CompletePracticalInput = OdometerInput & {
  markRemainingAbsent?: boolean;
  noDrivingReasons?: { participantId: string; reason: string }[];
  notes?: string;
};

export type PracticalScanKind = "ENROLLED" | "CHECKED_IN" | "ALREADY_CHECKED_IN" | "MARKED_ABSENT" | "NOT_ENROLLED";

export type PracticalScanResult = {
  result: PracticalScanKind;
  participant: { id: string; attendanceStatus: PracticalAttendance; attendedAt: string | null } | null;
  application: {
    id: string;
    applicationNumber: string;
    status: ApplicationStatus;
    nameWithInitials: string;
    vehicleClasses?: unknown;
  };
  photo: { url: string; expiresAt: string } | null;
  drivingReadiness: DrivingReadiness | null;
  canWalkIn: boolean;
  walkInBlocker: string | null;
};

export type PracticalWalkInInput = {
  requestId: string;
  applicationId?: string;
  code?: string;
  markAttended?: boolean;
  acknowledgement?: WarningAcknowledgement;
};

export type PracticalBulkAttendanceInput = {
  participantIds: string[];
  status: MarkedAttendance;
  absenceNotes?: string;
};

export type StartTurnInput = {
  requestId: string;
  markAttended?: boolean;
  existingLicenceNote?: string;
  notes?: string;
};

export type PracticalOutcomeInput = { outcome: PracticalOutcome; feedback: string };
export type PracticalCorrectOutcomeInput = PracticalOutcomeInput & { reason: string };
export type PracticalCorrectAttendanceInput = { status: MarkedAttendance; reason: string };
export type CorrectTurnInput = { startedAt: string; endedAt: string; reason: string };

// ── Application → Stages ───────────────────────────────────────────────────

export type TrainingMetrics = {
  bookings: number;
  attended: number;
  absent: number;
  cancelled: number;
  attendedWithoutDriving: number;
  drivingTurns: number;
  drivingSeconds: number;
  pendingFeedback: number;
};

export type PracticalOverall = { status: OverallPracticalStatus; completed: number; total: number };

type ProgressFields = {
  progressStatus: StageProgress;
  summaryCode: PracticalSummaryCode;
  currentCycle: number;
  needsFurtherTraining: boolean;
  needsRescheduling: boolean;
  completedAt: string | null;
  completedByTenantUserId: string | null;
  latestOutcome: { outcome: PracticalOutcome; recordedAt: string } | null;
  nextSessionAt: string | null;
  currentCycleTotals: TrainingMetrics;
  lifetimeTotals: TrainingMetrics;
};

/** `practical` on a PRACTICAL_TRAINING stage item: the class's progress (when found) plus `overall`. */
export type PracticalStageSummary = { overall: PracticalOverall } & Partial<ProgressFields>;

export type PracticalClass = ProgressFields & {
  applicationVehicleClassId: string;
  vehicleClass: { code: string; name: string };
  classStatus: ApplicationClassStatus;
  stageId: string | null;
  applicability: StageApplicability | null;
  latestFeedback: string | null;
  upcoming: {
    participantId: string;
    sessionId: string;
    status: PracticalSessionStatus;
    scheduledStartAt: string;
    scheduledEndAt: string;
  }[];
  reopenings: { cycle: number; reason: string; at: string }[];
  /** Training only: says nothing about the official practical test. */
  drivingReadiness: DrivingReadiness | null;
  capabilities: { canSchedule: boolean; canReopen: boolean };
};

export type ApplicationPractical = {
  overall: PracticalOverall;
  totals: { drivingTurns: number; drivingSeconds: number };
  classes: PracticalClass[];
};

export type PracticalEventKind =
  | "ENROLLED"
  | "WALKED_IN"
  | "CANCELLED"
  | "ATTENDED"
  | "ABSENT"
  | "NO_DRIVING_RECORDED"
  | "TURN_STARTED"
  | "TURN_ENDED"
  | "TURN_CORRECTED"
  | "OUTCOME_RECORDED"
  | "ATTENDANCE_CORRECTED"
  | "OUTCOME_CORRECTED";

export type PracticalHistoryEvent = {
  id: string;
  kind: PracticalEventKind;
  activityId: string | null;
  fromAttendance: PracticalAttendance | null;
  toAttendance: PracticalAttendance | null;
  outcome: PracticalOutcome | null;
  feedback: string | null;
  notes: string | null;
  previousStartedAt: string | null;
  previousEndedAt: string | null;
  actor: PersonRef;
  createdAt: string;
};

export type PracticalHistoryItem = BookingFields & {
  vehicleClass: { code: string; name: string };
  session: {
    id: string;
    status: PracticalSessionStatus;
    scheduledStartAt: string;
    scheduledEndAt: string;
    actualStartAt: string | null;
    actualEndAt: string | null;
    location: string | null;
    instructor: PersonRef | null;
    vehicleRegistrationNumber: string | null;
  };
  events: PracticalHistoryEvent[];
};

export type PracticalHistoryPage = PaginatedResponse<PracticalHistoryItem>;

export type AvailablePracticalSession = PracticalSession & {
  alreadyBooked: boolean;
  overlapsOtherTraining: boolean;
};

export type AvailablePracticalSessions = { items: AvailablePracticalSession[]; hasMore: boolean };

export type SchedulePracticalInput = { requestId: string; sessionId: string; acknowledgement?: WarningAcknowledgement };

// ── Follow-ups ─────────────────────────────────────────────────────────────

export type PracticalFollowUpClass = {
  applicationVehicleClassId: string;
  vehicleClassCode: string;
  application: { id: string; applicationNumber: string; status: ApplicationStatus; nameWithInitials: string };
  metrics: TrainingMetrics;
};

export type PracticalFollowUps = {
  counts: {
    FURTHER_TRAINING: number;
    NEEDS_RESCHEDULING: number;
    PENDING_FEEDBACK: number;
    OVERDUE_SESSIONS: number;
    UNREADY_SESSIONS: number;
  };
  furtherTraining: PracticalFollowUpClass[];
  needsRescheduling: PracticalFollowUpClass[];
  pendingFeedback: PracticalFollowUpClass[];
  overdueSessions: PracticalSession[];
  unreadySessions: PracticalSession[];
};
