import type { ApplicationStatus, StageApplicability } from "@/types/licence-application";
import type { PermitValidity, ReadinessStatus, SignedLink } from "@/types/learner-permit";
import type { WarningAcknowledgement } from "@/lib/training-warnings";

/** The official DMT practical test (trial), per class (Chunk 15). */

type PersonRef = { id: string; fullName: string };

export type PracticalTestStatus =
  | "SCHEDULED"
  | "AWAITING_RESULT"
  | "COMPLETED"
  | "ABSENT"
  | "NOT_CONDUCTED"
  | "CANCELLED";
export type PracticalTestResult = "PASSED" | "FAILED";
export type PracticalTestAttendance = "PENDING" | "PRESENT" | "ABSENT";
export type TrialVehicleSource = "SCHOOL_MANAGED" | "EXTERNAL" | "CUSTOMER_OWNED" | "NOT_RECORDED";
export type ReviewReason = "VEHICLE_REQUIREMENT_UNMET" | "READINESS_NOT_MET" | "APPLICATION_NOT_ACTIVE" | "OTHER";
export type PracticalTestEventKind =
  | "SCHEDULED"
  | "RESCHEDULED"
  | "DETAILS_UPDATED"
  | "CANCELLED"
  | "CHECKED_IN"
  | "ABSENT"
  | "CONDUCTED"
  | "NOT_CONDUCTED"
  | "VEHICLE_SELECTED"
  | "RESULT_RECORDED"
  | "RESULT_CORRECTED"
  | "REVIEW_RAISED"
  | "REVIEW_RESOLVED";
export type ClassTestSummaryCode =
  | "NOT_SCHEDULED"
  | "SCHEDULED"
  | "OVERDUE"
  | "AWAITING_RESULT"
  | "FOLLOW_UP"
  | "REVIEW_REQUIRED"
  | "PASSED"
  | "NOT_REQUIRED"
  | "PENDING_CONFIRMATION"
  | "WITHDRAWN";
export type PracticalTestOverallStatus = "NOT_REQUIRED" | "PENDING" | "IN_PROGRESS" | "COMPLETED";
export type VehicleRestriction =
  | "CORRECTIVE_LENSES_REQUIRED"
  | "HEARING_ASSISTANCE_REQUIRED"
  | "AUTOMATIC_TRANSMISSION_ONLY"
  | "ADAPTED_VEHICLE_REQUIRED"
  | "APPLICANT_OWNED_VEHICLE_REQUIRED"
  | "FURTHER_AUTHORITY_APPROVAL_REQUIRED"
  | "OTHER";

export type TrialVehicle = {
  source: TrialVehicleSource;
  vehicleId: string | null;
  registrationNumber: string | null;
  notes: string | null;
  /** Confirmed with the result (otherwise only preselected). */
  confirmed: boolean;
};

export type AttemptActions = {
  canReschedule: boolean;
  canCancel: boolean;
  canUpdateDetails: boolean;
  canSelectVehicle: boolean;
  canCheckIn: boolean;
  canMarkAbsent: boolean;
  canMarkConducted: boolean;
  canMarkNotConducted: boolean;
  canRecordResult: boolean;
  canCorrect: boolean;
  canRaiseReview: boolean;
  canResolveReview: boolean;
  canAddFee: boolean;
};

/** An attempt as listed (workspace, candidate card). */
export type PracticalTestAttempt = {
  id: string;
  applicationId: string;
  applicationVehicleClassId: string;
  vehicleClassCode: string;
  /** The school's history number (not an official DMT count). */
  appointmentNumber: number;
  version: number;
  status: PracticalTestStatus;
  attendance: PracticalTestAttendance;
  scheduledDate: string;
  reportingTime: string | null;
  location: string | null;
  examinerName: string | null;
  examReference: string | null;
  notes: string | null;
  actualTestDate: string | null;
  result: PracticalTestResult | null;
  notConductedReason: string | null;
  absenceNotes: string | null;
  vehicle: TrialVehicle | null;
  review: { reason: ReviewReason; notes: string | null; raisedAt: string } | null;
  resultRecordedAt: string | null;
  rescheduledFromAttemptId: string | null;
  actions: AttemptActions;
};

type At = { at: string; by: PersonRef | null };

export type PracticalTestEvent = {
  id: string;
  kind: PracticalTestEventKind;
  previous: unknown;
  next: unknown;
  notes: string | null;
  actor: PersonRef;
  createdAt: string;
};

export type ReExaminationFee = {
  id: string;
  revisionNumber: number;
  previousAmount: string | null;
  agreedAmount: string;
  agreedAt: string;
  agreedBy: PersonRef;
};

/** An attempt with its people, events and fee (history rows, detail). */
export type PracticalTestAttemptDetail = PracticalTestAttempt & {
  resultReference: string | null;
  resultNotes: string | null;
  scheduledBy: PersonRef;
  scheduledAt: string;
  checkedIn: At | null;
  outcomeRecorded: At | null;
  /** Who entered it (never the examiner). */
  resultRecorded: At | null;
  lastCorrected: At | null;
  cancellation: (At & { reason: string | null }) | null;
  history: PracticalTestEvent[];
  /** Only with APPLICATION_FINANCE_VIEW. */
  reExaminationFee?: ReExaminationFee | null;
};

export type AttemptBrief = {
  id: string;
  appointmentNumber: number;
  status: PracticalTestStatus;
  result: PracticalTestResult | null;
  scheduledDate: string;
  actualTestDate: string | null;
  reviewReason: ReviewReason | null;
};

export type PracticalTestClassRow = {
  applicationVehicleClassId: string;
  vehicleClassCode: string;
  classStatus: "ACTIVE" | "COMPLETED" | "WITHDRAWN";
  stageId: string | null;
  applicability: StageApplicability | null;
  summaryCode: ClassTestSummaryCode;
  progressStatus: "PENDING" | "IN_PROGRESS" | "COMPLETED";
  currentAppointment: AttemptBrief | null;
  lastOutcome: AttemptBrief | null;
  effectivePass: { attemptId: string; actualTestDate: string | null } | null;
  passUnderReview: AttemptBrief | null;
  counts: {
    appointments: number;
    examined: number;
    passed: number;
    failed: number;
    absent: number;
    notConducted: number;
    cancelled: number;
  };
};

export type PracticalTestSummary = {
  status: PracticalTestOverallStatus;
  requiredClasses: number;
  passedClasses: number;
  /** Passes under review (they don't count). */
  reviewBlockedClasses: number;
  /** Classes awaiting DMT confirmation of the requirement. */
  unresolvedClasses: number;
  /** The licence issuance prerequisite (Chunk 16); never "complete". */
  prerequisiteMet: boolean;
};

/** `ApplicationStage.practicalTest` on each PRACTICAL_TEST item. */
export type PracticalTestStageSummary = {
  class: PracticalTestClassRow | null;
  overall: PracticalTestSummary;
};

export type PracticalTestOverview = {
  summary: PracticalTestSummary;
  classes: PracticalTestClassRow[];
  applicationStatus: ApplicationStatus;
  history: { items: PracticalTestAttemptDetail[]; page: number; pageSize: number; total: number };
  capabilities: { canSchedule: boolean; canRecord: boolean; canCorrect: boolean };
};

/** Every command's response. */
export type PracticalTestCommandResult = {
  attemptIds: string[];
  /** The command left a review in place (a pass that doesn't count yet). */
  reviewRequired: boolean;
  /** A fee exists: check the agreed price (nothing is reversed). */
  financialReviewRequired: boolean;
  practicalTests: PracticalTestOverview;
};

// ── Readiness ──────────────────────────────────────────────────────────────

export type TestCondition = { code: string; message: string };

export type ClassTestReadiness = {
  applicationVehicleClassId: string;
  vehicleClassCode: string;
  classStatus: "ACTIVE" | "COMPLETED" | "WITHDRAWN";
  applicability: StageApplicability | null;
  status: ReadinessStatus;
  /** Can't schedule. */
  blockers: TestCondition[];
  /** May go ahead once acknowledged. */
  warnings: TestCondition[];
  permit: {
    validity: PermitValidity | "MISSING" | null;
    effectiveExpiryDate: string | null;
    earliestPracticalTestDate: string | null;
  } | null;
  vehicleRestrictions: VehicleRestriction[];
  practicalTraining: { applies: boolean; progressStatus: "PENDING" | "IN_PROGRESS" | "COMPLETED" | null };
  writtenTest: "PASSED" | "NOT_PASSED" | "NOT_APPLICABLE";
};

export type PracticalTestReadiness = { evaluatedForDate: string; classes: ClassTestReadiness[] };

// ── Workspace ──────────────────────────────────────────────────────────────

export type WorkspaceApplication = {
  id: string;
  applicationNumber: string;
  status: ApplicationStatus;
  nameWithInitials: string;
  hasPhoto: boolean;
};

export type PracticalTestStatusFilter = PracticalTestStatus | "ALL";

/** URL state of the workspace (dates are calendar dates). */
export type PracticalTestFilters = {
  /** One day, or `from`/`to` (at most 31 days). */
  date: string;
  from: string | null;
  to: string | null;
  status: PracticalTestStatusFilter | null;
  vehicleClassCode: string | null;
  location: string;
  search: string;
  page: number;
  pageSize: number;
};

export type DayAttempt = PracticalTestAttempt & { resultRecordedBy: PersonRef | null };

export type DayGroup = { application: WorkspaceApplication; scheduledDate: string; attempts: DayAttempt[] };

export type DayMetrics = {
  applicants: number;
  appointments: number;
  scheduled: number;
  awaitingResult: number;
  passed: number;
  failed: number;
  absent: number;
  notConducted: number;
  cancelled: number;
  reviewRequired: number;
};

export type PracticalTestDayPage = {
  from: string;
  to: string;
  items: DayGroup[];
  total: number;
  metrics: DayMetrics;
  truncated: boolean;
};

export type FollowUpMode = "OVERDUE" | "AWAITING_RESULT" | "NOT_SCHEDULED";

export type FollowUpPage = {
  mode: FollowUpMode;
  attempts: (PracticalTestAttempt & { application: WorkspaceApplication })[];
  classes: {
    application: WorkspaceApplication;
    applicationVehicleClassId: string;
    vehicleClassCode: string;
    lastOutcome: {
      attemptId: string;
      status: PracticalTestStatus;
      result: PracticalTestResult | null;
      scheduledDate: string;
    } | null;
  }[];
  total: number;
  truncated: boolean;
};

/** The trial-day card (lookup or list row). */
export type CandidateCard = {
  application: WorkspaceApplication & { applicationType: { code: string; name: string } };
  photo: SignedLink | null;
  date: string;
  scheduledOnDate: boolean;
  attempts: PracticalTestAttempt[];
  otherAppointments: {
    attemptId: string;
    vehicleClassCode: string;
    scheduledDate: string;
    status: PracticalTestStatus;
  }[];
  classes: {
    applicationVehicleClassId: string;
    vehicleClassCode: string;
    summaryCode: ClassTestSummaryCode;
    vehicleRestrictions: VehicleRestriction[];
  }[];
};

export type LookupInput = ({ code: string } | { applicationNumber: string }) & { date?: string };

// ── Inputs ─────────────────────────────────────────────────────────────────

/** `null` clears a detail, omitted keeps it. */
export type DetailsInput = {
  reportingTime?: string | null;
  location?: string | null;
  examinerName?: string | null;
  examReference?: string | null;
  notes?: string | null;
};

export type VehicleInput =
  | { source: "SCHOOL_MANAGED"; vehicleId: string; notes?: string }
  | { source: "EXTERNAL" | "CUSTOMER_OWNED"; registrationNumber: string; notes?: string }
  | { source: "NOT_RECORDED"; notes?: string };

export type ScheduleClassInput = DetailsInput & {
  applicationVehicleClassId: string;
  scheduledDate: string;
  vehicle?: VehicleInput;
};

export type ScheduleTestsInput = {
  requestId: string;
  classes: ScheduleClassInput[];
  acknowledgement?: WarningAcknowledgement;
};

export type RescheduleTestInput = DetailsInput & {
  requestId: string;
  reason: string;
  scheduledDate: string;
  /** A new preselection, null drops it, omitted carries it over. */
  vehicle?: VehicleInput | null;
  acknowledgement?: WarningAcknowledgement;
};

export type UpdateDetailsInput = DetailsInput & { expectedVersion?: number };
export type BulkDetailsInput = DetailsInput & { attemptIds: string[] };
export type SelectVehicleInput = { vehicle: VehicleInput; expectedVersion?: number };
export type TestFeeInput = { amount: string; expectedFinancialSequence: number; notes?: string };

export type RecordResultInput = {
  result: PracticalTestResult;
  expectedVersion: number;
  actualTestDate?: string;
  confirmExaminationConducted?: boolean;
  vehicle?: VehicleInput;
  keepSelectedVehicle?: boolean;
  examinerName?: string | null;
  resultReference?: string;
  resultNotes?: string;
  reExaminationFee?: TestFeeInput;
};

export type CorrectTestInput = {
  expectedVersion: number;
  reason: string;
  status: "COMPLETED" | "ABSENT" | "NOT_CONDUCTED";
  result?: PracticalTestResult;
  actualTestDate?: string;
  notConductedReason?: string;
  absenceNotes?: string;
  vehicle?: VehicleInput;
  examinerName?: string | null;
  resultReference?: string;
  resultNotes?: string;
};

export type RaiseReviewInput = { reason: ReviewReason; notes: string };
