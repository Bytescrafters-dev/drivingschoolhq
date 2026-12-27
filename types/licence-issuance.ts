import type { ApplicationStatus, FinancialSummary, StageApplicability } from "@/types/licence-application";

type PersonRef = { id: string; fullName: string };

/** The DMT-endorsed learner permit: the temporary licence (Chunk 16). */
export type IssuanceStatus = "RECORDED" | "VOIDED";
export type IssuanceType = "TEMPORARY_ENDORSED_LEARNER_PERMIT";
export type IssuanceEventKind = "RECORDED" | "DOCUMENT_ATTACHED" | "CORRECTED" | "VOIDED";

export type FinalizationLabel =
  | "NOT_READY"
  | "READY_TO_RECORD"
  | "ENDORSED_AWAITING_SETTLEMENT"
  | "READY_TO_COMPLETE"
  | "COMPLETED"
  | "ABANDONED"
  | "CANCELLED"
  | "REJECTED";

export type IssuanceBlockerCode =
  | "NO_CURRENT_CLASSES"
  | "PRACTICAL_TEST_REQUIREMENT_UNRESOLVED"
  | "PRACTICAL_TEST_REVIEW_REQUIRED"
  | "PRACTICAL_TEST_NOT_PASSED";

export type FinalizationBlockerCode =
  | "APPLICATION_NOT_ACTIVE"
  | IssuanceBlockerCode
  | "OFFICIAL_ENDORSEMENT_NOT_CONFIRMED"
  | "ISSUANCE_CLASS_COVERAGE_MISMATCH"
  | "APPLICATION_OPERATIONAL_ACTIVITY_UNRESOLVED"
  | "APPLICATION_FINANCIAL_UNINITIALIZED_OR_INCONSISTENT"
  | "APPLICATION_OUTSTANDING_BALANCE"
  | "APPLICATION_REFUNDABLE_CREDIT_UNRESOLVED";

/** Why the endorsement can't be recorded yet (per class where it applies). */
export type IssuanceBlocker = {
  code: IssuanceBlockerCode;
  applicationVehicleClassId?: string;
  vehicleClassCode?: string;
};

/** A class's position for issuance (withdrawn classes are listed but out of scope). */
export type IssuanceClassFact = {
  applicationVehicleClassId: string;
  vehicleClassCode: string;
  classStatus: string;
  practicalTestApplicability: StageApplicability | null;
  practicalTestPassed: boolean;
  practicalTestPassDate: string | null;
  passUnderReview: boolean;
};

export type IssuanceClass = {
  applicationVehicleClassId: string;
  vehicleClassCode: string;
  practicalTestAttemptId: string | null;
  practicalTestPassDate: string | null;
  learnerPermitEntitlementId: string | null;
  learnerPermit: {
    permitId: string;
    permitIssuedDate: string | null;
    permitExpiryDate: string | null;
    entitlementIssuedDate: string | null;
  } | null;
  endorsedDate: string | null;
};

export type IssuanceEvent = {
  id: string;
  kind: IssuanceEventKind;
  previous: unknown;
  next: unknown;
  notes: string | null;
  actor: PersonRef;
  createdAt: string;
};

export type LicenceIssuance = {
  id: string;
  status: IssuanceStatus;
  issuanceType: IssuanceType;
  /** The official endorsement date. */
  issuedDate: string;
  /** Only when officially stated; never defaulted. */
  expiryDate: string | null;
  officialReference: string | null;
  notes: string | null;
  hasCopy: boolean;
  version: number;
  /** When and by whom it was recorded in the system (not the official date). */
  confirmed: { at: string; by: PersonRef };
  lastCorrected: { at: string; by: PersonRef | null } | null;
  voided: { at: string; by: PersonRef | null; reason: string | null } | null;
  classes: IssuanceClass[];
  history: IssuanceEvent[];
};

export type IssuanceCapabilities = {
  canRecord: boolean;
  canAttachDocument: boolean;
  canCorrect: boolean;
  canVoid: boolean;
};

/** GET …/licence-issuance (every issuance command returns it too). */
export type IssuanceOverview = {
  applicationStatus: ApplicationStatus;
  stageApplicable: boolean;
  current: LicenceIssuance | null;
  /** Every record, voided ones included. */
  history: LicenceIssuance[];
  classes: IssuanceClassFact[];
  blockers: IssuanceBlocker[];
  capabilities: IssuanceCapabilities;
};

/** The compact summary on the Stages item. */
export type IssuanceStageSummary =
  | {
      endorsementConfirmed: true;
      issuanceId: string;
      issuedDate: string;
      expiryDate: string | null;
      classCodes: string[];
      hasCopy: boolean;
      confirmedAt: string;
    }
  | { endorsementConfirmed: false };

export type OpenAppointment = {
  kind: "WRITTEN_TEST" | "PRACTICAL_TEST";
  attemptId: string;
  status: "SCHEDULED" | "AWAITING_RESULT";
  scheduledDate: string;
  vehicleClassCode: string | null;
};

export type FinalizationCapabilities = {
  canRecordIssuance: boolean;
  canAttachDocument: boolean;
  canCorrectIssuance: boolean;
  canVoidIssuance: boolean;
  canComplete: boolean;
  canCompleteWithWaiver: boolean;
  canRecordAndComplete: boolean;
  canRecordPayment: boolean;
  canWaive: boolean;
  canResolveCredit: boolean;
  canAbandon: boolean;
};

/** Amounts only with APPLICATION_FINANCE_VIEW; otherwise only `settled`. */
export type FinancialSettlement = { settled: boolean } & Partial<FinancialSummary>;

/** GET …/finalization-readiness. */
export type FinalizationReadiness = {
  applicationStatus: ApplicationStatus;
  label: FinalizationLabel;
  blockers: FinalizationBlockerCode[];
  practicalTests: { prerequisiteMet: boolean; blockers: IssuanceBlocker[]; classes: IssuanceClassFact[] };
  issuance:
    | (Extract<IssuanceStageSummary, { endorsementConfirmed: true }> & {
        version: number;
        coverageMatches: boolean;
        missingClassIds: string[];
        unexpectedClassIds: string[];
      })
    | { endorsementConfirmed: false };
  openAppointments: OpenAppointment[];
  financialSettlement: FinancialSettlement;
  capabilities: FinalizationCapabilities;
};

export type SignedLink = { url: string; expiresAt: string };

// ── Inputs ─────────────────────────────────────────────────────────────────

export type IssuanceClassInput = {
  applicationVehicleClassId: string;
  endorsedDate?: string | null;
  learnerPermitEntitlementId?: string | null;
};

export type RecordIssuanceInput = {
  requestId: string;
  confirmedEndorsedLearnerPermit: boolean;
  issuedDate: string;
  expiryDate?: string | null;
  officialReference?: string | null;
  notes?: string | null;
  classes: IssuanceClassInput[];
  fileId?: string;
};

/** Only what changes; `null` clears an optional field. Same classes always. */
export type CorrectIssuanceInput = {
  expectedVersion: number;
  reason: string;
  issuedDate?: string;
  expiryDate?: string | null;
  officialReference?: string | null;
  notes?: string | null;
  classes?: IssuanceClassInput[];
};

export type CompleteApplicationInput = {
  licenceIssuanceId?: string;
  notes?: string | null;
  expectedFinancialSequence?: number;
  financialDisposition?: "WAIVE_OUTSTANDING";
  financialReason?: string;
  /** Record the endorsement and complete in one step. */
  evidence?: Omit<RecordIssuanceInput, "fileId"> & { fileId?: string };
};
