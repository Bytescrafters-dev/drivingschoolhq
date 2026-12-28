import type { TheorySummary } from "@/types/theory-training";
import type { WrittenTestSummary } from "@/types/written-test";
import type { PermitSummary } from "@/types/learner-permit";
import type { PracticalTestStageSummary } from "@/types/practical-test";
import type { IssuanceStageSummary } from "@/types/licence-issuance";
import type { PracticalStageSummary } from "@/types/practical-training";
import type { District } from "@/shared/constants/districts";
import type { DrivingConditionType, Gender } from "@/types/customer";
import type { PaginatedResponse } from "@/types/pagination";

// ── Configuration (9A): what a school reads before opening an application ──

/** `GET /tenant/licence-application-types` item: usable now, display order. */
export type ApplicationTypeItem = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  version: { id: string; versionNumber: number; effectiveFrom: string };
};

export type ClassUnavailableReason =
  | "VEHICLE_CLASS_NOT_OFFERED"
  | "BRANCH_PROFILE_INCOMPLETE";

export type ConfigVehicleClass = {
  id: string;
  code: string;
  name: string;
  /** Options only (working branch); absent on a pinned configuration. */
  available?: boolean;
  unavailableReason?: ClassUnavailableReason | null;
};

export type DocumentRequirement = {
  id: string;
  documentType: { id: string; code: string };
  isRequired: boolean;
  label: string;
  instructions: string | null;
  sortOrder: number;
};

export type StageApplicability = "REQUIRED" | "OPTIONAL" | "EXEMPT" | "CONDITIONAL";

export type StageRequirement = {
  id: string;
  stageType: string;
  /** VEHICLE_CLASS stages happen once per requested class. */
  scope: "APPLICATION" | "VEHICLE_CLASS";
  applicability: StageApplicability;
  /** From the backend's stage list; never hard-code stage names. */
  label: string;
  /** OFFICIAL = a DMT step; SCHOOL_ACTIVITY = training the school offers. */
  kind: "OFFICIAL" | "SCHOOL_ACTIVITY";
  instructions: string | null;
  sortOrder: number;
};

export type EligibilityRuleType =
  | "INFORMATIONAL"
  | "MINIMUM_AGE"
  | "MINIMUM_HEIGHT"
  | "EXISTING_LICENCE_REQUIRED"
  | "EXISTING_VEHICLE_CLASS_REQUIRED"
  | "MINIMUM_LICENCE_HOLDING_PERIOD"
  | "MINIMUM_PERMIT_HOLDING_PERIOD"
  | "MAXIMUM_PERMIT_VALIDITY"
  | "MAXIMUM_MEDICAL_CERTIFICATE_AGE";

export type EvaluationPoint =
  | "REGISTRATION"
  | "DMT_APPLICATION"
  | "MEDICAL_ASSESSMENT"
  | "WRITTEN_TEST"
  | "LEARNER_PERMIT"
  | "PRACTICAL_TEST";

/** Advisory guidance (the DMT decides eligibility). */
export type EligibilityRule = {
  id: string;
  code: string;
  title: string;
  description: string | null;
  ruleType: EligibilityRuleType | string;
  parameters: Record<string, unknown>;
  evaluationPoint: EvaluationPoint | string;
  requiresAcknowledgement: boolean;
  sortOrder: number;
  regulatoryReference: string | null;
  /** Empty = applies to every class. */
  vehicleClasses: { id: string; code: string; name: string }[];
};

/**
 * Creation options (working branch) and an application's pinned
 * configuration share this shape; `id` is the version id.
 */
export type ApplicationConfiguration = {
  id: string;
  versionNumber: number;
  effectiveFrom: string;
  applicationType: { id: string; code: string; name: string };
  instructions: string | null;
  regulatorySource: string | null;
  collectsExistingLicence: boolean;
  vehicleClasses: ConfigVehicleClass[];
  documentRequirements: DocumentRequirement[];
  stageRequirements: StageRequirement[];
  eligibilityRules: EligibilityRule[];
};

// ── Applications (9B) ───────────────────────────────────────────────────────

export type ApplicationStatus =
  | "DRAFT"
  | "ACTIVE"
  | "ON_HOLD"
  | "COMPLETED"
  | "REJECTED"
  | "CANCELLED"
  | "ABANDONED";

/** List filter: one status, or a group. */
export type ApplicationStatusFilter = ApplicationStatus | "OPEN" | "CLOSED" | "ALL";

type PersonRef = { id: string; fullName: string };
type ClassRef = { id: string; code: string; name: string };

export type ApplicantSnapshot = {
  lastName: string;
  otherNames: string;
  nameWithInitials: string;
  dateOfBirth: string;
  gender: Gender;
  nicNumber: string | null;
  passportNumber: string | null;
  passportCountry: string | null;
  nationality: string;
  phone: string;
  email: string | null;
  addressLine1: string;
  addressLine2: string | null;
  city: string;
  district: District;
  postalCode: string | null;
  heightCm: number | null;
  photo: { fileId: string } | null;
  drivingConditionTypes: DrivingConditionType[];
  requiresSpecialAssessment: boolean;
  capturedAt: string;
  /** Set on activation (9C); locked for good. */
  lockedAt: string | null;
  /** The customer record changed after capture (offer Refresh while DRAFT). */
  customerChangedSince: boolean;
};

export type ExistingLicence = {
  licenceNumber: string | null;
  currentCardIssuedAt: string | null;
  expiresAt: string | null;
  classes: { vehicleClass: ClassRef; firstObtainedAt: string | null }[];
};

export type Application = {
  id: string;
  applicationNumber: string;
  /** Opaque id for the future QR. Never show it or put it in URLs. */
  scanIdentifier: string;
  status: ApplicationStatus;
  revision: number;
  /** Stale-check token for class amendments and closing (send it back). */
  financialSequence: number;
  dmtApplicationDate: string | null;
  /** Digits as issued by the DMT at lodgement (unique in the school). */
  dmtBarcode: string | null;
  activatedAt: string | null;
  /** Set while ON_HOLD. */
  heldAt: string | null;
  holdReason: string | null;
  finalizedAt: string | null;
  finalizedBy: PersonRef | null;
  finalizationReason: string | null;
  /** The school's own markers (no built-in meaning), fixed order. */
  labels: ApplicationColorLabel[];
  branch: { id: string; name: string };
  customer: { id: string; customerNumber: string };
  version: {
    id: string;
    versionNumber: number;
    applicationType: { id: string; code: string; name: string };
  };
  vehicleClasses: {
    id: string;
    vehicleClass: ClassRef;
    /** WITHDRAWN classes stay listed (struck through). */
    status: ApplicationClassStatus;
    withdrawnAt: string | null;
  }[];
  applicantSnapshot: ApplicantSnapshot;
  existingLicence: ExistingLicence | null;
  createdBy: PersonRef;
  createdAt: string;
  updatedAt: string;
};

/** Non-blocking notice (e.g. a requested class is already held). */
export type ApplicationWarning = {
  code: "REQUESTED_CLASS_ALREADY_HELD" | string;
  message: string;
  vehicleClassCodes: string[];
};

export type ApplicationClassStatus = "ACTIVE" | "WITHDRAWN" | "COMPLETED";

// ── Finances (9C) ──────────────────────────────────────────────────────────
// Money is an LKR decimal string ("25000.00"): display it, never do float maths.

export type Settlement =
  | "UNINITIALIZED"
  | "UNPAID"
  | "PARTIALLY_PAID"
  | "SETTLED"
  | "CREDIT_DUE";

export type FinancialSummary = {
  currency: "LKR";
  financialSequence: number;
  settlement: Settlement;
  /** Revision 1 (null until a price is agreed). */
  originalPrice: string | null;
  /** The current price. */
  agreedPrice: string | null;
  receipts: string;
  refunds: string;
  netCollected: string;
  waived: string;
  /** Still to collect (≥ 0). */
  outstanding: string;
  /** Owed back to the customer (≥ 0). */
  credit: string;
  hasWaiver: boolean;
};

export type PaymentMethod = "CASH" | "BANK_TRANSFER" | "CARD" | "CHEQUE" | "OTHER";

export type LedgerEntry = {
  id: string;
  type: "PAYMENT" | "REFUND" | "WAIVER" | "REVERSAL";
  amount: string;
  reversesEntryId: string | null;
  method: PaymentMethod | null;
  occurredAt: string;
  recordedAt: string;
  recordedBy: PersonRef;
  /** PAYMENT only, e.g. RCPT-000001. */
  receiptNumber: string | null;
  referenceNumber: string | null;
  reason: string | null;
  notes: string | null;
};

export type PackagePriceInput = { amount: string; notes?: string };

export type AdvancePaymentInput = {
  amount: string;
  method: PaymentMethod;
  /** ISO date-time; never in the future. */
  receivedAt: string;
  referenceNumber?: string;
  notes?: string;
};

/**
 * How a closure settled the balance. New closures send only WAIVE_OUTSTANDING (or nothing);
 * KEEP_RECEIVABLE / CREDIT_REFUND_PENDING remain on closures made before Chunk 16.
 */
export type FinancialDisposition =
  | "NONE"
  | "KEEP_RECEIVABLE"
  | "WAIVE_OUTSTANDING"
  | "CREDIT_REFUND_PENDING";

/** PUT …/dmt-application-date: `barcode` left out keeps the stored one; `null` clears it. */
export type DmtLodgementInput = { date: string | null; barcode?: string | null };

export type CloseApplicationInput = {
  reason: string;
  expectedFinancialSequence?: number;
  financialDisposition?: "WAIVE_OUTSTANDING";
  financialReason?: string;
};

/** Reasons staff choose when revising the price. */
export type RevisablePriceReason = "DISCOUNT" | "CORRECTION" | "OTHER";
/** Every recorded reason (a re-examination fee comes from a failed written test). */
export type PriceReasonCode =
  | RevisablePriceReason
  | "WRITTEN_TEST_REEXAMINATION_FEE"
  | "LEARNER_PERMIT_FEE"
  | "PRACTICAL_TEST_REEXAMINATION_FEE";

export type PaymentInput = {
  /** New per payment form; the same one on retry. */
  requestId: string;
  amount: string;
  method: PaymentMethod;
  receivedAt: string;
  referenceNumber?: string;
  notes?: string;
};

export type RefundInput = {
  requestId: string;
  amount: string;
  method: PaymentMethod;
  refundedAt: string;
  reason: string;
  referenceNumber?: string;
  notes?: string;
};

export type PriceRevisionInput = {
  expectedFinancialSequence: number;
  /** The new total, never a difference. */
  amount: string;
  reasonCode: RevisablePriceReason;
  notes: string;
};

export type ReverseEntryInput = { requestId: string; reason: string };

/** Money mutations return the new position (and the entry, when one is made). */
export type MoneyResponse = {
  entry?: LedgerEntry;
  financialSummary?: FinancialSummary;
};

/** The position after a history event (from the backend; never computed). */
export type FinancialPosition = {
  agreedPrice: string | null;
  netCollected: string;
  waived: string;
  outstanding: string;
  credit: string;
};

type HistoryBase = {
  sequence: number;
  actor: PersonRef;
  occurredAt: string;
  recordedAt: string;
  /** Price cuts, refunds, waivers, reversals. */
  sensitive: boolean;
  after: FinancialPosition;
};

export type PriceHistoryItem = HistoryBase & {
  kind: "PRICE_AGREED" | "PRICE_REVISED";
  id: string;
  revisionNumber: number;
  reasonCode: PriceReasonCode | null;
  previousAmount: string | null;
  agreedAmount: string;
  change: string | null;
  notes: string | null;
  classAmendmentId: string | null;
  /** Set for a re-examination fee (the failed written test it follows). */
  writtenTestAttemptId?: string | null;
  /** Set for a learner permit fee (the subsequent permit it follows). */
  learnerPermitId?: string | null;
  /** Set for a practical test re-examination fee (the failed attempt it follows). */
  practicalTestAttemptId?: string | null;
};

export type LedgerHistoryItem = HistoryBase &
  Omit<LedgerEntry, "type"> & { kind: LedgerEntry["type"] };

export type ClassAmendmentHistoryItem = HistoryBase & {
  kind: "CLASS_AMENDMENT";
  id: string;
  added: ClassRef[];
  withdrawn: ClassRef[];
  reason: string;
  customerRequestNotes: string | null;
  priceRevisionId: string | null;
  priceConfirmedUnchanged: boolean;
};

export type ClosureHistoryItem = HistoryBase & {
  kind: "CLOSURE";
  id: string;
  terminalStatus: ApplicationStatus;
  disposition: FinancialDisposition | null;
  reason: string | null;
  agreedAmount: string | null;
  netCollected: string;
  outstandingBefore: string;
  creditBefore: string;
  outstandingAfter: string;
  creditAfter: string;
  waiverEntryId: string | null;
};

export type HistoryItem =
  | PriceHistoryItem
  | LedgerHistoryItem
  | ClassAmendmentHistoryItem
  | ClosureHistoryItem;

export type FinancialHistory = {
  financialSummary: FinancialSummary;
  /** Oldest first, in recording order. */
  items: HistoryItem[];
};

export type ClassAmendmentInput = {
  expectedFinancialSequence: number;
  add: string[];
  withdraw: string[];
  reason: string;
  customerRequestNotes?: string;
  /** The price is confirmed every time: a new total, or unchanged. */
  price: { newAmount: string; notes?: string } | { unchanged: true };
};

export type ApplicationResponse = {
  application: Application;
  warnings: ApplicationWarning[];
  /** Absent without APPLICATION_FINANCE_VIEW. */
  financialSummary?: FinancialSummary;
  /** Create only: the advance's ledger entry (null when nothing was paid). */
  advancePayment?: LedgerEntry | null;
};

/** Colour labels: internal markers with no built-in meaning (§5.8). */
export type ApplicationColorLabel = "RED" | "GREEN" | "BLUE" | "PURPLE" | "YELLOW";

export type ApplicationSummary = {
  id: string;
  applicationNumber: string;
  status: ApplicationStatus;
  labels: ApplicationColorLabel[];
  branch: { id: string; name: string };
  applicationType: { id: string; code: string; name: string };
  customer: { id: string; customerNumber: string };
  /** From the snapshot, not the live customer. */
  applicant: {
    lastName: string;
    otherNames: string;
    nameWithInitials: string;
    nicNumber: string | null;
    passportNumber: string | null;
    passportCountry: string | null;
  };
  vehicleClassCodes: string[];
  dmtApplicationDate: string | null;
  dmtBarcode: string | null;
  createdAt: string;
};

export type ExistingLicenceInput = {
  licenceNumber?: string;
  currentCardIssuedAt?: string;
  expiresAt?: string;
  classes?: { vehicleClassCode: string; firstObtainedAt?: string }[];
};

export type CreateApplicationInput = {
  /** Generated when the form opens; the same one on retry. */
  requestId: string;
  customerId: string;
  applicationTypeId: string;
  /** options.id: detects a configuration published while the form was open. */
  expectedVersionId: string;
  vehicleClassCodes: string[];
  existingLicence?: ExistingLicenceInput;
  packagePrice: PackagePriceInput;
  /** Omitted when nothing was paid (never 0). */
  advancePayment?: AdvancePaymentInput;
};

/** `existingLicence: null` removes it. Classes change via class amendments. */
export type UpdateApplicationInput = {
  existingLicence?: ExistingLicenceInput | null;
};

export type ApplicationSort = "createdAt" | "applicationNumber" | "name";

export type ApplicationListFilters = {
  status: ApplicationStatusFilter;
  applicationTypeId: string | null;
  vehicleClassCode: string | null;
  /** Any of these (OR); empty = no filter. */
  labels: ApplicationColorLabel[];
  search: string;
  sort: ApplicationSort;
  page: number;
  pageSize: number;
};

export type ApplicationPage = PaginatedResponse<ApplicationSummary>;

/** `details` of CUSTOMER_HAS_OPEN_APPLICATION (only when you can access it). */
export type OpenApplicationDetails = {
  applicationId: string;
  applicationNumber: string;
  status: ApplicationStatus;
};

// ── Stages and guideline reviews (9D) ──────────────────────────────────────

export type StageType =
  | "MEDICAL_ASSESSMENT"
  | "THEORY_TRAINING"
  | "WRITTEN_TEST"
  | "LEARNER_PERMIT"
  | "PRACTICAL_TRAINING"
  | "PRACTICAL_TEST"
  | "LICENCE_ISSUANCE";

export type StageDetermination = {
  id: string;
  kind: "CONFIRMED" | "FOLLOWED_WRITTEN_TEST" | "RESET";
  resolvedApplicability: StageApplicability | null;
  notes: string | null;
  actor: PersonRef;
  createdAt: string;
};

export type ApplicationStage = {
  id: string;
  stageType: StageType | string;
  /** Show this; never hard-code stage names. */
  label: string;
  kind: "OFFICIAL" | "SCHOOL_ACTIVITY";
  scope: "APPLICATION" | "VEHICLE_CLASS";
  vehicleClass: {
    applicationVehicleClassId: string;
    id: string;
    code: string;
    name: string;
    status: ApplicationClassStatus;
  } | null;
  configuredApplicability: StageApplicability;
  resolvedApplicability: StageApplicability | null;
  /** What to show (CONDITIONAL until confirmed). */
  applicability: StageApplicability;
  needsDetermination: boolean;
  progressStatus: "PENDING" | "IN_PROGRESS" | "COMPLETED";
  determinedBy: PersonRef | null;
  determinedAt: string | null;
  determinationNotes: string | null;
  determinations: StageDetermination[];
  /** MEDICAL_ASSESSMENT only (Chunk 10). */
  medical?: MedicalStageSummary | null;
  /** THEORY_TRAINING only (Chunk 11). */
  theory?: TheorySummary | null;
  /** WRITTEN_TEST only (Chunk 12). */
  writtenTest?: WrittenTestSummary | null;
  /** LEARNER_PERMIT only (Chunk 13). */
  learnerPermit?: PermitSummary | null;
  /** PRACTICAL_TRAINING only, one item per class (Chunk 14). */
  practical?: PracticalStageSummary | null;
  /** PRACTICAL_TEST only, one item per class (Chunk 15). */
  practicalTest?: PracticalTestStageSummary | null;
  /** LICENCE_ISSUANCE items: the recorded DMT endorsement, if any. */
  licenceIssuance?: IssuanceStageSummary | null;
};

export type StageDeterminationInput = {
  applicability: "REQUIRED" | "EXEMPT";
  notes: string;
};

export type GuidelineOutcome = "MET" | "NOT_MET" | "UNKNOWN" | "NOT_YET_APPLICABLE" | "NOT_EVALUATED";

export type Guideline = {
  rule: {
    id: string;
    code: string;
    title: string;
    description: string | null;
    ruleType: EligibilityRuleType | string;
    parameters: Record<string, unknown>;
    evaluationPoint: EvaluationPoint | string;
    regulatoryReference: string | null;
  };
  scope: { key: string; vehicleClass: { id: string; code: string } | null };
  outcome: GuidelineOutcome;
  /** e.g. { ageYears }, { heightCm }, { qualifyingSince, monthsHeld }. */
  observed: Record<string, unknown> | null;
  /** What it was checked against (today, the DMT date). */
  referenceDate: string | null;
  /** Preview: earliest date it would be met. */
  earliestDate: string | null;
  requiresAcknowledgement: boolean;
  /** Send back when acknowledging: proves which result was reviewed. */
  fingerprint: string;
  acknowledgement: {
    status: "NONE" | "CURRENT" | "STALE";
    latest: { id: string; outcome: GuidelineOutcome; acknowledgedAt: string } | null;
  };
};

export type EligibilityReview = {
  /** Guidelines needing review before activation. */
  acknowledgementsMissing: number;
  items: Guideline[];
};

export type AcknowledgementItem = { ruleId: string; scopeKey: string; fingerprint: string };

export type AcknowledgeInput = { items: AcknowledgementItem[]; notes?: string };

export type AcknowledgementRecord = {
  id: string;
  rule: { id: string; code: string; title: string };
  scopeKey: string;
  evaluationPoint: EvaluationPoint | string;
  outcome: GuidelineOutcome;
  evaluatedForDate: string | null;
  evidence: {
    ruleCode: string;
    ruleType: string;
    expected: Record<string, unknown> | null;
    observed: Record<string, unknown> | null;
    referenceDate: string | null;
    earliestDate: string | null;
    vehicleClassCode: string | null;
  } | null;
  notes: string | null;
  acknowledgedBy: PersonRef;
  acknowledgedAt: string;
};

// ── Documents (9E) ─────────────────────────────────────────────────────────

/** Full scan details: only for APPLICATIONS_MANAGE (names can carry identity numbers). */
export type DocumentFile = {
  fileId: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  attachedAt: string;
  attachedBy: PersonRef;
};

export type DocumentHistoryKind =
  | "ADDED"
  | "COLLECTED"
  | "UNCOLLECTED"
  | "FILE_ATTACHED"
  | "FILE_REMOVED"
  | "REMOVED";

export type ApplicationDocument = {
  id: string;
  source: "CONFIGURED" | "EXTRA";
  /** Null for extra items. */
  documentType: { id: string; code: string } | null;
  label: string;
  instructions: string | null;
  isRequired: boolean;
  collected: { at: string; by: PersonRef; notes: string | null } | null;
  /** Without APPLICATIONS_MANAGE only `{ attachedAt }`. */
  file: DocumentFile | { attachedAt: string } | null;
  addedBy: PersonRef | null;
  removed: { at: string; by: PersonRef; reason: string } | null;
  history: {
    id: string;
    kind: DocumentHistoryKind;
    fileId: string | null;
    notes: string | null;
    actor: PersonRef;
    createdAt: string;
  }[];
};

export type DocumentProgress = {
  required: number;
  requiredCollected: number;
  optional: number;
  optionalCollected: number;
  /** Scans attached (informational; never "collected"). */
  withFile: number;
};

export type DocumentChecklist = {
  progress: DocumentProgress;
  /** Configuration order, extra items last. */
  items: ApplicationDocument[];
  /** Archived extra items. */
  removed: ApplicationDocument[];
};

export type CollectionInput =
  | { collected: true; notes?: string }
  | { collected: false; reason: string };

export type ExtraDocumentInput = { label: string; instructions?: string };

// ── Student Training ID (9F) ───────────────────────────────────────────────

type CodeName = { code: string; name: string };

/** Card data. Every fetch is audited as a print. */
export type StudentIdCard = {
  title: string;
  disclaimer: string;
  school: { displayName: string; dsCode: string };
  issuingBranch: { name: string };
  applicant: { nameWithInitials: string; lastName: string; otherNames: string };
  /** Short-lived; load at once, never store. */
  photo: { url: string; expiresAt: string } | null;
  applicationNumber: string;
  applicationType: CodeName;
  /** Current (not withdrawn) classes. */
  vehicleClasses: CodeName[];
  registeredAt: string;
  activatedAt: string | null;
  /** Encode exactly as given. */
  qr: { payload: string };
};

/** Exactly one of the two. */
export type ScanInput = { code: string } | { applicationNumber: string };

export type ScanResult = {
  application: {
    id: string;
    applicationNumber: string;
    status: ApplicationStatus;
    applicationType: CodeName;
  };
  applicant: { nameWithInitials: string };
  photo: { url: string; expiresAt: string } | null;
  vehicleClasses: CodeName[];
  branch: { name: string };
};

// ── Medical assessment (Chunk 10) ──────────────────────────────────────────

/** Reported by the authority per class; there is no overall outcome. */
export type MedicalOutcome =
  | "FIT"
  | "FIT_WITH_RESTRICTIONS"
  | "NOT_FIT"
  | "FURTHER_ASSESSMENT_REQUIRED"
  | "UNKNOWN";

export type MedicalSummaryCode =
  | "NO_ASSESSMENT"
  | "APPOINTMENT_SCHEDULED"
  | "AWAITING_RESULT"
  | "ACTION_REQUIRED"
  | "COMPLETED"
  | "NOT_REQUIRED"
  | "PENDING_CONFIRMATION";

export type MedicalReasonCode =
  | "NO_ASSESSMENT"
  | "APPOINTMENT_SCHEDULED"
  | "AWAITING_RESULT"
  | "CLASS_NOT_COVERED"
  | "NOT_FIT_REPORTED"
  | "FURTHER_ASSESSMENT_REQUIRED"
  | "OUTCOME_UNKNOWN"
  | "RESTRICTIONS_PENDING"
  | "AUTHORITY_APPROVAL_PENDING"
  | "CONFLICTING_RESULTS";

export type MedicalWarning = "REASSESSMENT_SCHEDULED" | "REASSESSMENT_AWAITING_RESULT";

export type RestrictionType =
  | "CORRECTIVE_LENSES_REQUIRED"
  | "HEARING_ASSISTANCE_REQUIRED"
  | "AUTOMATIC_TRANSMISSION_ONLY"
  | "ADAPTED_VEHICLE_REQUIRED"
  | "APPLICANT_OWNED_VEHICLE_REQUIRED"
  | "FURTHER_AUTHORITY_APPROVAL_REQUIRED"
  | "OTHER";

export type StageProgress = "PENDING" | "IN_PROGRESS" | "COMPLETED";

/** What everyone with APPLICATIONS_VIEW gets. */
type MedicalSummaryBase = {
  /** null when the type has no medical stage (details response only). */
  applicability: "REQUIRED" | "EXEMPT" | "CONDITIONAL" | null;
  summaryCode: MedicalSummaryCode;
  progressStatus: StageProgress;
  requiredClassCount: number;
  coveredClassCount: number;
  uncoveredClassCodes: string[];
  hasEffectiveRestrictions: boolean;
  nextAppointmentAt: string | null;
};

/** Without MEDICAL_ASSESSMENTS_VIEW. */
export type MedicalSummaryReduced = MedicalSummaryBase & { detailsHidden: true };

export type MedicalSummaryFull = MedicalSummaryBase & {
  detailsHidden?: false;
  reasons: { code: MedicalReasonCode; classCodes: string[] }[];
  warnings: MedicalWarning[];
  requiresFurtherAssessment: boolean;
  hasUnresolvedAuthorityRequirement: boolean;
  certificateTiming: {
    issuedDate: string | null;
    /** Guidance ("submit to the DMT by"), never an expiry. */
    indicativeLatestSubmissionDate: string | null;
    /** Only an expiry the authority printed. */
    recordedExpiryDate: string | null;
  } | null;
};

export type MedicalStageSummary = MedicalSummaryReduced | MedicalSummaryFull;

export type MedicalRestriction = {
  id: string;
  restrictionType: RestrictionType;
  instructions: string | null;
  authorityReference: string | null;
};

export type MedicalClassCurrent = {
  applicationVehicleClassId: string;
  code: string;
  /** Two different results on the same date. */
  conflict: boolean;
  /** null = not covered. */
  current: {
    assessmentId: string;
    outcome: MedicalOutcome;
    assessmentDate: string;
    certificateIssuedDate: string | null;
    certificateExpiryDate: string | null;
    restrictionDetailsPending: boolean;
    restrictions: (MedicalRestriction & { appliesTo: "CLASS" | "ALL" })[];
  } | null;
};

export type MedicalAssessmentStatus = "SCHEDULED" | "PENDING_RESULT" | "RESULT_RECORDED" | "CANCELLED";

export type MedicalHistoryKind =
  | "SCHEDULED"
  | "RESCHEDULED"
  | "DETAILS_UPDATED"
  | "MARKED_ATTENDED"
  | "RESULT_RECORDED"
  | "CANCELLED"
  | "CORRECTED";

export type MedicalAssessment = {
  id: string;
  status: MedicalAssessmentStatus;
  appointment: { scheduledAt: string; appointmentReference: string | null } | null;
  provider: string | null;
  location: string | null;
  assessmentDate: string | null;
  certificate: {
    number: string | null;
    issuedDate: string | null;
    expiryDate: string | null;
    file: { fileId: string; fileName: string; contentType: string; sizeBytes: number } | null;
  };
  classResults: {
    applicationVehicleClassId: string;
    code: string;
    name: string;
    classStatus: "ACTIVE" | "WITHDRAWN";
    outcome: MedicalOutcome;
    notes: string | null;
  }[];
  restrictions: (MedicalRestriction & { applicationVehicleClassId: string | null })[];
  restrictionDetailsPending: boolean;
  notes: string | null;
  /** This record corrects another. */
  correction: { supersedesAssessmentId: string; reason: string } | null;
  /** This record was corrected. */
  supersededByAssessmentId: string | null;
  createdBy: PersonRef;
  createdAt: string;
  result: { recordedAt: string; recordedBy: PersonRef } | null;
  cancellation: { at: string; by: PersonRef; reason: string } | null;
  history: {
    id: string;
    kind: MedicalHistoryKind;
    scheduledAt: string | null;
    notes: string | null;
    actor: PersonRef;
    createdAt: string;
  }[];
};

export type MedicalDetails = {
  summary: MedicalSummaryFull & { classes: MedicalClassCurrent[] };
  /** Newest first. */
  assessments: MedicalAssessment[];
};

export type MedicalAppointmentInput = {
  requestId: string;
  scheduledAt: string;
  appointmentReference?: string;
  provider?: string;
  location?: string;
  notes?: string;
};

/** PATCH: null clears a text field; the time can't be cleared. */
export type MedicalAppointmentPatch = {
  scheduledAt?: string;
  appointmentReference?: string | null;
  provider?: string | null;
  location?: string | null;
  notes?: string | null;
};

export type MedicalResultInput = {
  assessmentDate: string;
  provider?: string;
  location?: string;
  certificateNumber?: string;
  certificateIssuedDate?: string;
  certificateExpiryDate?: string;
  classResults: { applicationVehicleClassId: string; outcome: MedicalOutcome; notes?: string }[];
  restrictions?: {
    /** null/omitted = all covered classes. */
    applicationVehicleClassId?: string | null;
    restrictionType: RestrictionType;
    instructions?: string;
    authorityReference?: string;
  }[];
  restrictionDetailsPending?: boolean;
  notes?: string;
  documentCollection?: { markCollected: true; notes?: string };
  certificateFileId?: string;
};
