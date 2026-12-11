import type {
  LearnerPeriodContinuity,
  PermitAttentionCode,
  PermitCoverage,
  PermitEventKind,
  PermitIssuanceType,
  PermitStatus,
  PermitSummaryCode,
  PermitValidity,
  ReadinessStatus,
  SubsequentIssuanceType,
} from "@/types/learner-permit";

export const LEARNER_PERMIT_STAGE = "LEARNER_PERMIT";

export const PERMIT_STATUS_LABELS: Record<PermitStatus, string> = {
  RECORDED: "In force",
  SUPERSEDED: "Replaced",
  CANCELLED: "Cancelled by the DMT",
  REVOKED: "Revoked by the DMT",
  VOIDED: "Voided (entered in error)",
};

export const ISSUANCE_TYPE_LABELS: Record<PermitIssuanceType, string> = {
  INITIAL: "First permit",
  ADDITIONAL_CLASS: "Additional permit",
  REPLACEMENT: "Replacement",
  EXTENSION: "Extension",
  REISSUE: "Reissue",
};

export const SUBSEQUENT_TYPES: SubsequentIssuanceType[] = ["REPLACEMENT", "EXTENSION", "REISSUE"];

export const CONTINUITY_LABELS: Record<LearnerPeriodContinuity, string> = {
  NEW_PERIOD: "New learner period",
  CONTINUED: "Continued",
  UNCONFIRMED: "Unconfirmed",
};

export const VALIDITY_LABELS: Record<PermitValidity | "MISSING", string> = {
  VALID: "Valid",
  NOT_YET_VALID: "Not yet valid",
  EXPIRED: "Expired",
  INVALIDATED: "Invalidated",
  UNKNOWN: "Unknown",
  MISSING: "No permit",
};

export const COVERAGE_LABELS: Record<PermitCoverage, string> = {
  COVERED: "Covered",
  MISSING: "Not covered",
  INVALIDATED: "Invalidated",
  REVIEW_REQUIRED: "Needs reconfirmation",
  CLASS_COMPLETED: "Class completed",
};

export const PERMIT_SUMMARY_LABELS: Record<PermitSummaryCode, string> = {
  NOT_RECORDED: "Not recorded",
  PARTIALLY_COVERED: "Partly covered",
  COVERED: "All classes covered",
  NOT_REQUIRED: "Not required",
  PENDING_CONFIRMATION: "Confirm with the DMT whether it's required",
};

export const ATTENTION_LABELS: Record<PermitAttentionCode, string> = {
  EXPIRED: "Expired",
  NOT_YET_VALID: "Not yet valid",
  VALIDITY_UNKNOWN: "Validity unknown",
  INVALIDATED: "Invalidated",
  REVIEW_REQUIRED: "Needs reconfirmation",
  CONTINUITY_UNCONFIRMED: "Learner period unconfirmed",
};

export const READINESS_STATUS_LABELS: Record<ReadinessStatus, string> = {
  NO_RECORDED_BLOCKERS: "No recorded blockers",
  REVIEW_REQUIRED: "Needs review",
  BLOCKED: "Blocked",
};

/** Readiness and timing conditions (practical training / test). Unknown codes show as-is. */
export const CONDITION_LABELS: Record<string, string> = {
  APPLICATION_CLOSED: "Application closed",
  APPLICATION_NOT_ACTIVE: "Application not active",
  CLASS_COMPLETED: "Class completed",
  OTHER_DRIVING_AUTHORIZATION_REQUIRED: "No permit stage: check another authorisation",
  LEARNER_PERMIT_REQUIREMENT_UNRESOLVED: "Permit requirement not determined",
  ENTITLEMENT_RECONFIRMATION_REQUIRED: "Permit needs reconfirmation",
  MISSING_ENTITLEMENT: "No permit for this class",
  PERMIT_EXPIRED: "Permit expired",
  PERMIT_NOT_YET_VALID: "Permit not yet valid",
  PERMIT_INVALIDATED: "Permit invalidated",
  PERMIT_VALIDITY_UNKNOWN: "Permit validity unknown",
  MEDICAL_NOT_FIT: "Medical: not fit",
  MEDICAL_NOT_CLEARED: "Medical not cleared",
  MINIMUM_LEARNER_PERIOD_NOT_MET: "Waiting period not over",
  LEARNER_PERIOD_UNKNOWN: "Learner period unknown",
  WAITING_PERIOD_RULE_NOT_CONFIGURED: "No waiting-period guideline",
  MINIMUM_AGE_NOT_MET: "Below the minimum age",
  MINIMUM_AGE_UNKNOWN: "Age unknown",
  MINIMUM_AGE_RULE_NOT_CONFIGURED: "No minimum-age guideline",
  NO_QUALIFYING_DATE_IN_VALIDITY_WINDOW: "No qualifying date before the permit expires",
};

export const PERMIT_EVENT_LABELS: Record<PermitEventKind, string> = {
  RECORDED: "Recorded",
  ENTITLEMENT_ADDED: "Class added",
  SUPERSEDED: "Replaced by a later permit",
  CONTINUITY_CONFIRMED: "Learner period confirmed",
  RECONFIRMED: "Class reconfirmed",
  STATUS_RECORDED: "Official status recorded",
  CORRECTED: "Corrected",
  VOIDED: "Voided",
  FILE_ATTACHED: "Copy attached",
};

export const PERMIT_FIELD_LABELS: Record<string, string> = {
  permitNumber: "Permit number",
  issuedDate: "Issue date",
  expiryDate: "Expiry date",
  issuingOffice: "Issuing office",
  notes: "Notes",
  status: "Status",
  statusEffectiveDate: "Effective date",
  statusReference: "DMT reference",
  entitlementIssuedDate: "Class issue date",
  entitlementExpiryDate: "Class expiry",
  continuity: "Learner period",
  recognisedLearnerSinceDate: "Learner since",
  continuityReference: "Learner period reference",
  officialRestrictions: "Restrictions",
  hasCopy: "Copy",
  vehicleClassCode: "Class",
  scope: "Scope",
};
