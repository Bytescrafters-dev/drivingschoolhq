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
  activatedAt: string | null;
  finalizedAt: string | null;
  finalizedBy: PersonRef | null;
  finalizationReason: string | null;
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

export type FinancialDisposition =
  | "KEEP_RECEIVABLE"
  | "WAIVE_OUTSTANDING"
  | "CREDIT_REFUND_PENDING";

export type CloseApplicationInput = {
  reason: string;
  expectedFinancialSequence?: number;
  financialDisposition?: FinancialDisposition;
  financialReason?: string;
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

export type ApplicationSummary = {
  id: string;
  applicationNumber: string;
  status: ApplicationStatus;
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
