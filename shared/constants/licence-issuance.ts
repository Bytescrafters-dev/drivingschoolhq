import type {
  FinalizationBlockerCode,
  FinalizationLabel,
  IssuanceEventKind,
} from "@/types/licence-issuance";

export const LICENCE_ISSUANCE_STAGE = "LICENCE_ISSUANCE";

/** Where the final step stands, and what to do next. */
export const FINALIZATION_LABELS: Record<FinalizationLabel, { title: string; hint: string }> = {
  NOT_READY: { title: "Not ready", hint: "Resolve the points below first." },
  READY_TO_RECORD: {
    title: "Ready to record the DMT endorsement",
    hint: "Every required practical test is passed. Record the endorsement when the DMT has endorsed the learner permit.",
  },
  ENDORSED_AWAITING_SETTLEMENT: {
    title: "Endorsement recorded: not ready to complete",
    hint: "Settle what's below to complete the application.",
  },
  READY_TO_COMPLETE: {
    title: "Ready to complete",
    hint: "The endorsement is recorded, nothing is owed and no appointment is open.",
  },
  COMPLETED: { title: "Completed", hint: "The application is closed and read-only." },
  ABANDONED: { title: "Abandoned", hint: "The application is closed and read-only." },
  CANCELLED: { title: "Cancelled", hint: "The application is closed and read-only." },
  REJECTED: { title: "Rejected", hint: "The application is closed and read-only." },
};

export const FINALIZATION_BLOCKER_TEXT: Record<FinalizationBlockerCode, string> = {
  APPLICATION_NOT_ACTIVE: "The application isn't active (draft or on hold).",
  NO_CURRENT_CLASSES: "No class is left on the application.",
  PRACTICAL_TEST_NOT_PASSED: "A class still needs its practical test.",
  PRACTICAL_TEST_REVIEW_REQUIRED: "A practical test pass is under review.",
  PRACTICAL_TEST_REQUIREMENT_UNRESOLVED: "Confirm with the DMT whether a class needs a practical test.",
  OFFICIAL_ENDORSEMENT_NOT_CONFIRMED: "Record the DMT endorsement.",
  ISSUANCE_CLASS_COVERAGE_MISMATCH: "The recorded endorsement no longer matches the classes.",
  APPLICATION_OPERATIONAL_ACTIVITY_UNRESOLVED:
    "A written or practical test appointment is still open: record its outcome or cancel it.",
  APPLICATION_OUTSTANDING_BALANCE: "Money is still owed: collect it or waive it.",
  APPLICATION_REFUNDABLE_CREDIT_UNRESOLVED: "The customer is owed a refund: refund it first.",
  APPLICATION_FINANCIAL_UNINITIALIZED_OR_INCONSISTENT: "No agreed price is recorded.",
};

export const ISSUANCE_EVENT_LABELS: Record<IssuanceEventKind, string> = {
  RECORDED: "Endorsement recorded",
  DOCUMENT_ATTACHED: "Copy attached",
  CORRECTED: "Corrected",
  VOIDED: "Voided",
};

export const ISSUANCE_FIELD_LABELS: Record<string, string> = {
  issuedDate: "Issue date",
  expiryDate: "Expiry",
  officialReference: "Reference",
  notes: "Notes",
  classes: "Classes",
  fileId: "Copy",
};

export const OPEN_APPOINTMENT_LABELS = {
  WRITTEN_TEST: "Written test",
  PRACTICAL_TEST: "Practical test",
} as const;
