import type { ApplicationClassStatus, ApplicationStatus, StageApplicability, StageProgress } from "@/types/licence-application";

/**
 * The DMT learner permit (Chunk 13). The school records the official document and the classes it
 * covers; the backend works out validity and practical-test timing. Never "eligible".
 */

type PersonRef = { id: string; fullName: string };

export type PermitStatus = "RECORDED" | "SUPERSEDED" | "CANCELLED" | "REVOKED" | "VOIDED";
export type PermitIssuanceType = "INITIAL" | "ADDITIONAL_CLASS" | "REPLACEMENT" | "EXTENSION" | "REISSUE";
export type SubsequentIssuanceType = Extract<PermitIssuanceType, "REPLACEMENT" | "EXTENSION" | "REISSUE">;
export type LearnerPeriodContinuity = "NEW_PERIOD" | "CONTINUED" | "UNCONFIRMED";
export type PermitValidity = "VALID" | "NOT_YET_VALID" | "EXPIRED" | "INVALIDATED" | "UNKNOWN";
export type PermitCoverage = "COVERED" | "MISSING" | "INVALIDATED" | "REVIEW_REQUIRED" | "CLASS_COMPLETED";
export type PermitSummaryCode =
  | "NOT_RECORDED"
  | "PARTIALLY_COVERED"
  | "COVERED"
  | "NOT_REQUIRED"
  | "PENDING_CONFIRMATION";
export type PermitAttentionCode =
  | "EXPIRED"
  | "NOT_YET_VALID"
  | "VALIDITY_UNKNOWN"
  | "INVALIDATED"
  | "REVIEW_REQUIRED"
  | "CONTINUITY_UNCONFIRMED";
export type CheckOutcome = "MET" | "NOT_MET" | "UNKNOWN" | "NOT_APPLICABLE";
export type TimingStatus = "MET" | "NOT_MET" | "UNKNOWN" | "NOT_CONFIGURED";
export type ReadinessStatus = "NO_RECORDED_BLOCKERS" | "REVIEW_REQUIRED" | "BLOCKED";

export type PermitSummaryClass = {
  applicationVehicleClassId: string;
  vehicleClassCode: string;
  coverage: PermitCoverage;
  validity: PermitValidity | null;
  permitId: string | null;
  entitlementId: string | null;
  effectiveFrom: string | null;
  effectiveUntil: string | null;
};

/** The `learnerPermit` of the LEARNER_PERMIT stage item (and the overview's summary). */
export type PermitSummary = {
  applicability: StageApplicability | null;
  summaryCode: PermitSummaryCode;
  progressStatus: StageProgress;
  evaluatedForDate: string;
  requiredClassCount: number;
  coveredClassCount: number;
  missingClassCodes: string[];
  attention: { code: PermitAttentionCode; classCode: string }[];
  classes: PermitSummaryClass[];
};

export type ReadinessVerdict = {
  status: ReadinessStatus;
  conditions: { code: string; severity: "BLOCKER" | "REVIEW" }[];
};

/** One class for one date. The medical outcome is never shown here (only the check). */
export type ClassReadiness = {
  applicationVehicleClassId: string;
  vehicleClassCode: string;
  classStatus: ApplicationClassStatus;
  evaluatedForDate: string;
  regulatoryVersionId: string | null;
  permitRequirement: "REQUIRED" | "NOT_REQUIRED" | "UNRESOLVED" | "NO_STAGE";
  coverage: PermitCoverage | null;
  permitId: string | null;
  entitlementId: string | null;
  permitValidity: PermitValidity | "MISSING";
  validityReasons: string[];
  entitlementIssuedDate: string | null;
  recognisedLearnerSinceDate: string | null;
  continuity: LearnerPeriodContinuity | null;
  effectiveFrom: string | null;
  effectiveExpiryDate: string | null;
  officialRestrictions: string | null;
  timing: {
    waitingPeriod: TimingStatus;
    waitingPeriodEndsOn: string | null;
    minimumAge: TimingStatus;
    minimumAgeReachedOn: string | null;
    /** By age and waiting period only; never a booking or a guaranteed date. */
    earliestPracticalTestDate: string | null;
    timingRequirementsMet: boolean | null;
    conditions: string[];
  };
  applicationStatus: ApplicationStatus;
  applicationStatusAllowsOfficialProgression: boolean;
  checks: Record<"permitValidity" | "applicationStatus" | "classStatus" | "timing" | "medical", CheckOutcome>;
  practicalTraining: ReadinessVerdict;
  practicalTest: ReadinessVerdict;
};

export type PermitEntitlement = {
  id: string;
  applicationVehicleClassId: string;
  vehicleClassCode: string;
  entitlementIssuedDate: string;
  entitlementExpiryDate: string | null;
  continuity: LearnerPeriodContinuity;
  recognisedLearnerSinceDate: string | null;
  continuityReference: string | null;
  continuityConfirmedAt: string | null;
  continuityConfirmedBy: PersonRef | null;
  previousEntitlementId: string | null;
  isCurrent: boolean;
  status: PermitStatus;
  statusEffectiveDate: string | null;
  officialRestrictions: string | null;
  notes: string | null;
  version: number;
  recordedAt: string;
  recordedBy: PersonRef;
};

export type PermitEventKind =
  | "RECORDED"
  | "ENTITLEMENT_ADDED"
  | "SUPERSEDED"
  | "CONTINUITY_CONFIRMED"
  | "RECONFIRMED"
  | "STATUS_RECORDED"
  | "CORRECTED"
  | "VOIDED"
  | "FILE_ATTACHED";

export type PermitEvent = {
  id: string;
  entitlementId: string | null;
  kind: PermitEventKind;
  previous: Record<string, unknown> | null;
  next: Record<string, unknown> | null;
  notes: string | null;
  withCopy: boolean;
  actor: PersonRef;
  createdAt: string;
};

export type PermitFee = {
  id: string;
  revisionNumber: number;
  previousAmount: string | null;
  agreedAmount: string;
  agreedAt: string;
  agreedBy: PersonRef;
};

export type LearnerPermit = {
  id: string;
  permitNumber: string | null;
  issuedDate: string;
  /** Inclusive: valid through this day. */
  expiryDate: string;
  issuingOffice: string | null;
  issuanceType: PermitIssuanceType;
  previousPermitId: string | null;
  status: PermitStatus;
  statusEffectiveDate: string | null;
  statusReason: string | null;
  statusReference: string | null;
  statusRecordedAt: string | null;
  statusRecordedBy: PersonRef | null;
  prerequisiteReconciliationReason: string | null;
  hasCopy: boolean;
  notes: string | null;
  version: number;
  recordedAt: string;
  recordedBy: PersonRef;
  entitlements: PermitEntitlement[];
  history: PermitEvent[];
  /** Only with APPLICATION_FINANCE_VIEW (absent otherwise; null when there's no fee). */
  fee?: PermitFee | null;
};

export type PermitCapabilities = {
  canRecord: boolean;
  canCorrect: boolean;
  canAddFee: boolean;
  /** Front office only: copies can carry identity details. */
  canDownloadCopy: boolean;
};

export type PermitGuideline = {
  ruleId: string;
  ruleType: string;
  code: string;
  title: string;
  scopeKey: string | null;
  outcome: string;
};

export type PermitOverview = {
  applicationStatus: ApplicationStatus;
  /** null when the application has no LEARNER_PERMIT stage. */
  summary: PermitSummary | null;
  classes: ClassReadiness[];
  guidelines: PermitGuideline[];
  /** Newest first, including superseded and voided ones. */
  permits: LearnerPermit[];
  capabilities: PermitCapabilities;
};

export type PermitCommandResult = {
  permitId: string;
  financialReviewRequired: boolean;
  /** WHOLE_PERMIT replacements: classes left without coverage. */
  uncoveredClassCodes: string[];
  /** For today (Asia/Colombo). */
  learnerPermits: PermitOverview;
};

export type SignedLink = { url: string; expiresAt: string };

// ── Inputs ─────────────────────────────────────────────────────────────────

export type EntitlementInput = {
  applicationVehicleClassId: string;
  entitlementIssuedDate: string;
  entitlementExpiryDate?: string;
  continuity?: LearnerPeriodContinuity;
  recognisedLearnerSinceDate?: string;
  continuityReference?: string;
  officialRestrictions?: string;
  notes?: string;
};

type PermitFieldsInput = {
  permitNumber?: string;
  issuedDate: string;
  expiryDate: string;
  issuingOffice?: string;
  notes?: string;
  entitlements: EntitlementInput[];
  fileId?: string;
};

export type FeeInput = { amount: string; expectedFinancialSequence: number; notes?: string };

export type RecordPermitInput = PermitFieldsInput & {
  requestId: string;
  issuanceType: "INITIAL" | "ADDITIONAL_CLASS";
  prerequisiteReconciliation?: { reason: string };
};

export type SubsequentPermitInput = PermitFieldsInput & {
  requestId: string;
  issuanceType: SubsequentIssuanceType;
  scope: "WHOLE_PERMIT" | "SELECTED_CLASSES";
  priceChange?: FeeInput;
};

export type ContinuityInput = {
  continuity: "NEW_PERIOD" | "CONTINUED";
  recognisedLearnerSinceDate?: string;
  reference: string;
  notes?: string;
};

/** Omit a field to keep it; `null` clears an optional one. */
export type EntitlementCorrection = {
  entitlementId: string;
  expectedVersion: number;
  entitlementIssuedDate?: string;
  entitlementExpiryDate?: string | null;
  continuity?: LearnerPeriodContinuity;
  recognisedLearnerSinceDate?: string | null;
  continuityReference?: string | null;
  officialRestrictions?: string | null;
  notes?: string | null;
};

export type CorrectPermitInput = {
  expectedVersion: number;
  reason: string;
  permitNumber?: string | null;
  issuedDate?: string;
  expiryDate?: string;
  issuingOffice?: string | null;
  notes?: string | null;
  entitlements?: EntitlementCorrection[];
};

export type StatusChangeInput = {
  status: "CANCELLED" | "REVOKED";
  effectiveDate?: string;
  authorityReference?: string;
  reason: string;
  /** Only these classes (default: the whole permit). */
  entitlementIds?: string[];
};

/** `details.writtenTest` of LEARNER_PERMIT_RECONCILIATION_REQUIRED. */
export type ReconciliationDetails = {
  writtenTest?: { applicability: string | null; summaryCode: string | null; passDate: string | null };
};
