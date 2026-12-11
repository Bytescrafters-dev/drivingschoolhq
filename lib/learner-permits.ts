import { isValidCalendarDate } from "@/lib/dates";
import { ATTENTION_LABELS, PERMIT_SUMMARY_LABELS, SUBSEQUENT_TYPES } from "@/shared/constants/learner-permits";
import type {
  ClassReadiness,
  CorrectPermitInput,
  EntitlementCorrection,
  EntitlementInput,
  LearnerPeriodContinuity,
  LearnerPermit,
  PermitAttentionCode,
  PermitCapabilities,
  PermitEntitlement,
  PermitStatus,
  PermitSummary,
  ReconciliationDetails,
  SubsequentIssuanceType,
} from "@/types/learner-permit";

// ── Summary ────────────────────────────────────────────────────────────────

/** The collapsed accordion line, e.g. "2 of 3 classes covered". */
export const permitSummaryText = (s: Pick<PermitSummary, "summaryCode" | "requiredClassCount" | "coveredClassCount">) => {
  switch (s.summaryCode) {
    case "PARTIALLY_COVERED":
      return `${s.coveredClassCount} of ${s.requiredClassCount} classes covered`;
    case "COVERED":
      return s.requiredClassCount === 1 ? "Class covered" : `All ${s.requiredClassCount} classes covered`;
    default:
      return PERMIT_SUMMARY_LABELS[s.summaryCode] ?? s.summaryCode;
  }
};

/** Attention flags grouped by code, e.g. "Expired: A, B". Order follows the first appearance. */
export const attentionChips = (attention: PermitSummary["attention"]) => {
  const byCode = new Map<PermitAttentionCode, string[]>();
  for (const a of attention) {
    const classes = byCode.get(a.code) ?? [];
    if (!classes.includes(a.classCode)) classes.push(a.classCode);
    byCode.set(a.code, classes);
  }
  return [...byCode].map(([code, classes]) => ({
    code,
    label: `${ATTENTION_LABELS[code] ?? code}: ${classes.join(", ")}`,
  }));
};

export const permitNeedsAttention = (s: Pick<PermitSummary, "summaryCode" | "attention">) =>
  s.attention.length > 0 || s.summaryCode === "NOT_RECORDED" || s.summaryCode === "PARTIALLY_COVERED";

// ── Which flows apply ──────────────────────────────────────────────────────

/** A first permit unless a permit (other than a voided one) exists. */
export const issuanceTypeFor = (permits: Pick<LearnerPermit, "status">[]): "INITIAL" | "ADDITIONAL_CLASS" =>
  permits.some((p) => p.status !== "VOIDED") ? "ADDITIONAL_CLASS" : "INITIAL";

/** Active classes without a current entitlement (recording or endorsing). */
export const recordableClasses = (classes: ClassReadiness[]) =>
  classes.filter((c) => c.classStatus === "ACTIVE" && !c.entitlementId);

/** A subsequent permit can carry this permit's current classes and uncovered ones. */
export const subsequentClasses = (classes: ClassReadiness[], permitId: string) =>
  classes.filter((c) => c.classStatus === "ACTIVE" && (!c.entitlementId || c.permitId === permitId));

export const isSubsequentType = (t: string): t is SubsequentIssuanceType =>
  (SUBSEQUENT_TYPES as string[]).includes(t);

/** Per-permit actions (the overview's capabilities and the backend's status rules). */
export const permitActions = (
  permit: Pick<LearnerPermit, "status" | "issuanceType" | "hasCopy" | "fee">,
  caps: PermitCapabilities,
  access: { canManage: boolean; canCorrect: boolean; canAddFee: boolean },
) => {
  const inForce = permit.status === "RECORDED";
  const notVoided = permit.status !== "VOIDED";
  const manage = access.canManage && caps.canRecord;
  return {
    addClass: manage && inForce,
    subsequent: manage && (inForce || permit.status === "CANCELLED" || permit.status === "REVOKED"),
    attachCopy: manage && notVoided && !permit.hasCopy,
    viewCopy: permit.hasCopy && caps.canDownloadCopy,
    addFee:
      access.canAddFee && caps.canAddFee && isSubsequentType(permit.issuanceType) && notVoided && permit.fee === null,
    correct: access.canCorrect && caps.canCorrect && notVoided,
    statusChange: access.canCorrect && caps.canCorrect && inForce,
    void: access.canCorrect && caps.canCorrect && inForce,
  };
};

/** Current first (in force), then the rest newest first (the backend's order). */
export const orderPermits = (permits: LearnerPermit[]) => {
  const rank = (s: PermitStatus) => (s === "RECORDED" ? 0 : s === "VOIDED" ? 2 : 1);
  return [...permits].sort((a, b) => rank(a.status) - rank(b.status));
};

// ── Forms ──────────────────────────────────────────────────────────────────

export type PermitFields = {
  permitNumber: string;
  issuedDate: string;
  expiryDate: string;
  issuingOffice: string;
  notes: string;
};

export const emptyPermitFields = (): PermitFields => ({
  permitNumber: "",
  issuedDate: "",
  expiryDate: "",
  issuingOffice: "",
  notes: "",
});

/** One class row of a recording form. `issuedDate` blank = the permit's issue date. */
export type EntitlementRow = {
  applicationVehicleClassId: string;
  vehicleClassCode: string;
  selected: boolean;
  issuedDate: string;
  expiryDate: string;
  /** Blank = not answered yet (subsequent permits must answer). */
  continuity: LearnerPeriodContinuity | "";
  since: string;
  reference: string;
  restrictions: string;
  notes: string;
};

export const entitlementRowOf = (
  c: Pick<ClassReadiness, "applicationVehicleClassId" | "vehicleClassCode">,
  selected = false,
  continuity: LearnerPeriodContinuity | "" = "NEW_PERIOD",
): EntitlementRow => ({
  applicationVehicleClassId: c.applicationVehicleClassId,
  vehicleClassCode: c.vehicleClassCode,
  selected,
  issuedDate: "",
  expiryDate: "",
  continuity,
  since: "",
  reference: "",
  restrictions: "",
  notes: "",
});

type DateErrors = Partial<Record<"issuedDate" | "expiryDate", string>>;

/** Permit dates: issued by today; expiry (inclusive) after issue; not before an earlier permit. */
export const permitDateIssues = (
  f: Pick<PermitFields, "issuedDate" | "expiryDate">,
  today: string,
  notBefore?: string | null,
): DateErrors => {
  const e: DateErrors = {};
  if (!f.issuedDate) e.issuedDate = "Enter the issue date";
  else if (!isValidCalendarDate(f.issuedDate)) e.issuedDate = "Enter a valid date";
  else if (f.issuedDate > today) e.issuedDate = "Can't be in the future";
  else if (notBefore && f.issuedDate < notBefore) e.issuedDate = "Can't be before the earlier permit's issue date";
  if (!f.expiryDate) e.expiryDate = "Enter the expiry date";
  else if (!isValidCalendarDate(f.expiryDate)) e.expiryDate = "Enter a valid date";
  else if (!e.issuedDate && f.expiryDate <= f.issuedDate) e.expiryDate = "Must be after the issue date";
  return e;
};

export type EntitlementErrors = Partial<
  Record<"issuedDate" | "expiryDate" | "continuity" | "since" | "reference", string>
>;

/** One class against its document's dates (the backend's rules). */
export const entitlementIssues = (
  row: EntitlementRow,
  permit: { issuedDate: string; expiryDate: string },
): EntitlementErrors => {
  const e: EntitlementErrors = {};
  const issued = row.issuedDate || permit.issuedDate;
  if (!issued || !isValidCalendarDate(issued)) e.issuedDate = "Enter the class issue date";
  else if (isValidCalendarDate(permit.expiryDate) && issued > permit.expiryDate) {
    e.issuedDate = "Can't be after the permit expires";
  }
  if (row.expiryDate) {
    if (!isValidCalendarDate(row.expiryDate)) e.expiryDate = "Enter a valid date";
    else if (!e.issuedDate && row.expiryDate < issued) e.expiryDate = "Can't be before the class issue date";
    else if (isValidCalendarDate(permit.expiryDate) && row.expiryDate > permit.expiryDate) {
      e.expiryDate = "Can't be after the permit's expiry";
    }
  }
  if (!row.continuity) e.continuity = "Choose an answer";
  if (row.continuity === "CONTINUED") {
    if (!row.since || !isValidCalendarDate(row.since)) e.since = "Enter the date the DMT recognises";
    else if (!e.issuedDate && row.since > issued) e.since = "Can't be after the class issue date";
    if (!row.reference.trim()) e.reference = "Enter how the DMT confirmed it";
  }
  return e;
};

/**
 * The request body for one class. Continuity is sent when it isn't the default, or always for
 * subsequent permits (the backend requires the answer).
 */
export const entitlementPayload = (
  row: EntitlementRow,
  permitIssuedDate: string,
  opts: { sendContinuity: boolean },
): EntitlementInput => {
  const body: EntitlementInput = {
    applicationVehicleClassId: row.applicationVehicleClassId,
    entitlementIssuedDate: row.issuedDate || permitIssuedDate,
  };
  if (row.expiryDate) body.entitlementExpiryDate = row.expiryDate;
  if (row.continuity && (opts.sendContinuity || row.continuity !== "NEW_PERIOD")) body.continuity = row.continuity;
  if (row.continuity === "CONTINUED") {
    body.recognisedLearnerSinceDate = row.since;
    body.continuityReference = row.reference.trim();
  }
  if (row.restrictions.trim()) body.officialRestrictions = row.restrictions.trim();
  if (row.notes.trim()) body.notes = row.notes.trim();
  return body;
};

/** Optional permit text fields, trimmed (blank ones omitted). */
export const permitFieldsPayload = (f: PermitFields) => ({
  ...(f.permitNumber.trim() ? { permitNumber: f.permitNumber.trim() } : {}),
  issuedDate: f.issuedDate,
  expiryDate: f.expiryDate,
  ...(f.issuingOffice.trim() ? { issuingOffice: f.issuingOffice.trim() } : {}),
  ...(f.notes.trim() ? { notes: f.notes.trim() } : {}),
});

/** What the written test looked like when the backend asked for a reconciliation reason. */
export const reconciliationText = (details: unknown, formatDate: (d: string) => string): string => {
  const w = (details as ReconciliationDetails | null)?.writtenTest;
  if (w?.passDate) return `The written test was passed on ${formatDate(w.passDate)}, after this permit's issue date.`;
  if (w?.summaryCode === "PENDING_CONFIRMATION") return "Whether a written test is needed isn't confirmed yet.";
  return "No written test pass is recorded before this permit's issue date.";
};

// ── Corrections ────────────────────────────────────────────────────────────

export type EntitlementCorrectionRow = {
  entitlementId: string;
  vehicleClassCode: string;
  version: number;
  issuedDate: string;
  expiryDate: string;
  continuity: LearnerPeriodContinuity;
  since: string;
  reference: string;
  restrictions: string;
  notes: string;
};

export type CorrectionForm = PermitFields & { entitlements: EntitlementCorrectionRow[] };

const correctionRowOf = (e: PermitEntitlement): EntitlementCorrectionRow => ({
  entitlementId: e.id,
  vehicleClassCode: e.vehicleClassCode,
  version: e.version,
  issuedDate: e.entitlementIssuedDate,
  expiryDate: e.entitlementExpiryDate ?? "",
  continuity: e.continuity,
  // NEW_PERIOD stores the issue date; only a continued period has its own.
  since: e.continuity === "CONTINUED" ? (e.recognisedLearnerSinceDate ?? "") : "",
  reference: e.continuityReference ?? "",
  restrictions: e.officialRestrictions ?? "",
  notes: e.notes ?? "",
});

/** The form pre-filled from the permit (voided classes left out). */
export const correctionFormOf = (p: LearnerPermit): CorrectionForm => ({
  permitNumber: p.permitNumber ?? "",
  issuedDate: p.issuedDate,
  expiryDate: p.expiryDate,
  issuingOffice: p.issuingOffice ?? "",
  notes: p.notes ?? "",
  entitlements: p.entitlements.filter((e) => e.status !== "VOIDED").map(correctionRowOf),
});

/** A text field's change: trimmed, `null` to clear, undefined when unchanged. */
const textChange = (before: string | null, after: string): string | null | undefined => {
  const v = after.trim();
  const prev = before ?? "";
  if (v === prev) return undefined;
  return v ? v : prev ? null : undefined;
};

/**
 * Only the changed fields, with each changed class's own `expectedVersion`. Required dates left
 * blank are never sent (they're validated separately).
 */
export const correctionPatch = (
  permit: LearnerPermit,
  form: CorrectionForm,
): { patch: Omit<CorrectPermitInput, "reason" | "expectedVersion">; changed: boolean } => {
  const patch: Omit<CorrectPermitInput, "reason" | "expectedVersion"> = {};
  const number = textChange(permit.permitNumber, form.permitNumber);
  if (number !== undefined) patch.permitNumber = number;
  if (form.issuedDate && form.issuedDate !== permit.issuedDate) patch.issuedDate = form.issuedDate;
  if (form.expiryDate && form.expiryDate !== permit.expiryDate) patch.expiryDate = form.expiryDate;
  const office = textChange(permit.issuingOffice, form.issuingOffice);
  if (office !== undefined) patch.issuingOffice = office;
  const notes = textChange(permit.notes, form.notes);
  if (notes !== undefined) patch.notes = notes;

  const entitlements: EntitlementCorrection[] = [];
  for (const row of form.entitlements) {
    const e = permit.entitlements.find((x) => x.id === row.entitlementId);
    if (!e) continue;
    const c: EntitlementCorrection = { entitlementId: e.id, expectedVersion: e.version };
    if (row.issuedDate && row.issuedDate !== e.entitlementIssuedDate) c.entitlementIssuedDate = row.issuedDate;
    if (row.expiryDate !== (e.entitlementExpiryDate ?? "")) c.entitlementExpiryDate = row.expiryDate || null;
    if (row.continuity !== e.continuity) c.continuity = row.continuity;
    if (row.continuity === "CONTINUED") {
      const before = e.continuity === "CONTINUED" ? (e.recognisedLearnerSinceDate ?? "") : "";
      if (row.since !== before) c.recognisedLearnerSinceDate = row.since || null;
      const ref = textChange(e.continuityReference, row.reference);
      if (ref !== undefined) c.continuityReference = ref;
    }
    const restrictions = textChange(e.officialRestrictions, row.restrictions);
    if (restrictions !== undefined) c.officialRestrictions = restrictions;
    const rowNotes = textChange(e.notes, row.notes);
    if (rowNotes !== undefined) c.notes = rowNotes;
    if (Object.keys(c).length > 2) entitlements.push(c);
  }
  if (entitlements.length) patch.entitlements = entitlements;
  return { patch, changed: Object.keys(patch).length > 0 };
};

/** Field issues of a correction (blank required dates, the date rules). */
export const correctionIssues = (form: CorrectionForm, today: string) => {
  const permit = permitDateIssues(form, today);
  const entitlements: Record<string, EntitlementErrors> = {};
  for (const row of form.entitlements) {
    const issues = entitlementIssues(
      { ...row, applicationVehicleClassId: "", selected: true },
      { issuedDate: form.issuedDate, expiryDate: form.expiryDate },
    );
    // A blank class date would otherwise fall back to the permit's.
    if (!row.issuedDate) issues.issuedDate = "Enter the class issue date";
    if (Object.keys(issues).length) entitlements[row.entitlementId] = issues;
  }
  return { permit, entitlements };
};
