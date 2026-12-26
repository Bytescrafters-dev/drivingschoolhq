import { calendarDateToDate, formatCalendarDate, isValidCalendarDate } from "@/lib/dates";
import {
  CLASS_TEST_SUMMARY_LABELS,
  MAX_RANGE_DAYS,
  OWN_VEHICLE_RESTRICTION,
  PRACTICAL_TEST_PAGE_SIZES,
  PRACTICAL_TEST_STATUSES,
} from "@/shared/constants/practical-tests";
import type {
  CorrectTestInput,
  DayGroup,
  DetailsInput,
  PracticalTestAttempt,
  PracticalTestClassRow,
  PracticalTestFilters,
  PracticalTestResult,
  PracticalTestStatusFilter,
  RecordResultInput,
  TrialVehicle,
  TrialVehicleSource,
  VehicleInput,
  VehicleRestriction,
} from "@/types/practical-test";

/** Backend limits (DTOs). */
export const LIMITS = {
  location: 200,
  examinerName: 120,
  examReference: 100,
  notes: 500,
  vehicleNotes: 300,
  reason: 500,
  resultReference: 100,
  resultNotes: 500,
  feeNotes: 1000,
} as const;

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const REGISTRATION = /^[A-Za-z0-9][A-Za-z0-9 -]{1,19}$/;
const text = (v: string) => v.trim();

// ── Workspace URL state ────────────────────────────────────────────────────

/** Days from `from` to `to`, inclusive (NaN when invalid). */
export const rangeDays = (from: string, to: string): number => {
  const a = calendarDateToDate(from);
  const b = calendarDateToDate(to);
  if (!a || !b) return Number.NaN;
  return Math.round((b.getTime() - a.getTime()) / 86_400_000) + 1;
};

/** Null when the range is usable. */
export const rangeIssue = (from: string, to: string): string | null => {
  const days = rangeDays(from, to);
  if (Number.isNaN(days)) return "Enter both dates";
  if (days < 1) return "The end must be on or after the start";
  if (days > MAX_RANGE_DAYS) return `Choose at most ${MAX_RANGE_DAYS} days`;
  return null;
};

const STATUS_FILTERS = new Set<string>([...PRACTICAL_TEST_STATUSES, "ALL"]);

/** Invalid values fall back to the defaults (today, all but cancelled, page 1, 20 rows). */
export const parsePracticalTestFilters = (get: (key: string) => string | null, today: string): PracticalTestFilters => {
  const date = get("date");
  const from = get("from");
  const to = get("to");
  const range = from && to && !rangeIssue(from, to) ? { from, to } : { from: null, to: null };
  const status = get("status");
  const page = Number(get("page"));
  const size = Number(get("size"));
  return {
    date: date && isValidCalendarDate(date) ? date : today,
    ...range,
    status: status && STATUS_FILTERS.has(status) ? (status as PracticalTestStatusFilter) : null,
    vehicleClassCode: get("class")?.trim().slice(0, 10) || null,
    location: (get("location") ?? "").slice(0, 100),
    search: (get("search") ?? "").slice(0, 100),
    page: Number.isInteger(page) && page > 0 ? page : 1,
    pageSize: PRACTICAL_TEST_PAGE_SIZES.includes(size) ? size : 20,
  };
};

// ── Display ────────────────────────────────────────────────────────────────

/** "10 Mar 2027 · 07:30 · Werahera" (time and place when known). */
export const attemptWhen = (a: Pick<PracticalTestAttempt, "scheduledDate" | "reportingTime" | "location">) =>
  [formatCalendarDate(a.scheduledDate), a.reportingTime, a.location].filter(Boolean).join(" · ");

export const vehicleLabel = (v: TrialVehicle | null, sourceLabels: Record<TrialVehicleSource, string>) => {
  if (!v) return null;
  if (v.source === "NOT_RECORDED") return sourceLabels.NOT_RECORDED;
  return [v.registrationNumber, sourceLabels[v.source]].filter(Boolean).join(" · ");
};

/** The collapsed line of a class's stage item. */
export const classTestLine = (row: PracticalTestClassRow): string => {
  const label = CLASS_TEST_SUMMARY_LABELS[row.summaryCode] ?? row.summaryCode;
  const parts = [label];
  if (row.summaryCode === "PASSED" && row.effectivePass?.actualTestDate) {
    parts[0] = `Passed ${formatCalendarDate(row.effectivePass.actualTestDate)}`;
  } else if (row.currentAppointment && ["SCHEDULED", "OVERDUE"].includes(row.summaryCode)) {
    parts.push(formatCalendarDate(row.currentAppointment.scheduledDate));
  }
  if (row.counts.examined > 0 && row.summaryCode !== "PASSED") {
    parts.push(`${row.counts.examined} examined`);
  }
  return parts.join(" · ");
};

/** Classes that can get a new appointment (the readiness check decides the rest). */
export const schedulableTestClass = (c: PracticalTestClassRow) =>
  c.classStatus === "ACTIVE" &&
  !c.currentAppointment &&
  !c.effectivePass &&
  !c.passUnderReview &&
  !["NOT_REQUIRED", "PENDING_CONFIRMATION", "WITHDRAWN"].includes(c.summaryCode);

/** An applicant's attempts that can be checked in together. */
export const checkInIds = (group: Pick<DayGroup, "attempts">) =>
  group.attempts.filter((a) => a.actions.canCheckIn).map((a) => a.id);

export const hasOwnVehicleRestriction = (restrictions: VehicleRestriction[] | undefined) =>
  Boolean(restrictions?.includes(OWN_VEHICLE_RESTRICTION));

/** A pass in anything but the applicant's own vehicle goes to review when it's required. */
export const passWillNeedReview = (
  result: PracticalTestResult | "",
  source: TrialVehicleSource | null,
  restrictions: VehicleRestriction[] | undefined,
) => result === "PASSED" && hasOwnVehicleRestriction(restrictions) && source !== "CUSTOMER_OWNED";

// ── Appointment details ────────────────────────────────────────────────────

export type DetailsForm = {
  reportingTime: string;
  location: string;
  examinerName: string;
  examReference: string;
  notes: string;
};

export const EMPTY_DETAILS: DetailsForm = { reportingTime: "", location: "", examinerName: "", examReference: "", notes: "" };

export const detailsOf = (a: Pick<PracticalTestAttempt, keyof DetailsForm>): DetailsForm => ({
  reportingTime: a.reportingTime ?? "",
  location: a.location ?? "",
  examinerName: a.examinerName ?? "",
  examReference: a.examReference ?? "",
  notes: a.notes ?? "",
});

export const detailsIssues = (f: DetailsForm): Partial<Record<keyof DetailsForm, string>> => {
  const issues: Partial<Record<keyof DetailsForm, string>> = {};
  if (f.reportingTime && !TIME.test(f.reportingTime)) issues.reportingTime = "Use a time like 07:30";
  for (const key of ["location", "examinerName", "examReference", "notes"] as const) {
    if (text(f[key]).length > LIMITS[key]) issues[key] = `At most ${LIMITS[key]} characters`;
  }
  return issues;
};

/** New appointment: only what was entered. */
export const detailsInput = (f: DetailsForm): DetailsInput => {
  const out: DetailsInput = {};
  for (const key of ["reportingTime", "location", "examinerName", "examReference", "notes"] as const) {
    if (text(f[key])) out[key] = text(f[key]);
  }
  return out;
};

/** An edit: changed fields only, a cleared one as null. Null when nothing changed. */
export const detailsPatch = (before: DetailsForm, after: DetailsForm): DetailsInput | null => {
  const out: DetailsInput = {};
  for (const key of ["reportingTime", "location", "examinerName", "examReference", "notes"] as const) {
    if (text(after[key]) !== text(before[key])) out[key] = text(after[key]) || null;
  }
  return Object.keys(out).length ? out : null;
};

// ── Trial vehicle ──────────────────────────────────────────────────────────

export type VehicleForm = { source: TrialVehicleSource | ""; vehicleId: string; registrationNumber: string; notes: string };

export const EMPTY_VEHICLE: VehicleForm = { source: "", vehicleId: "", registrationNumber: "", notes: "" };

export const vehicleFormOf = (v: TrialVehicle | null): VehicleForm =>
  v
    ? { source: v.source, vehicleId: v.vehicleId ?? "", registrationNumber: v.source === "SCHOOL_MANAGED" ? "" : (v.registrationNumber ?? ""), notes: v.notes ?? "" }
    : EMPTY_VEHICLE;

/** `required`: a source must be chosen. */
export const vehicleIssue = (f: VehicleForm, required: boolean): string | null => {
  if (!f.source) return required ? "Choose the vehicle" : null;
  if (f.source === "SCHOOL_MANAGED" && !f.vehicleId) return "Choose the school vehicle";
  if ((f.source === "EXTERNAL" || f.source === "CUSTOMER_OWNED") && !REGISTRATION.test(text(f.registrationNumber))) {
    return "Enter the registration number (letters, digits, spaces and hyphens)";
  }
  if (text(f.notes).length > LIMITS.vehicleNotes) return `Notes: at most ${LIMITS.vehicleNotes} characters`;
  return null;
};

/** Undefined when no source is chosen. */
export const vehicleInput = (f: VehicleForm): VehicleInput | undefined => {
  const notes = text(f.notes) ? { notes: text(f.notes) } : {};
  switch (f.source) {
    case "SCHOOL_MANAGED":
      return { source: "SCHOOL_MANAGED", vehicleId: f.vehicleId, ...notes };
    case "EXTERNAL":
    case "CUSTOMER_OWNED":
      return { source: f.source, registrationNumber: text(f.registrationNumber).toUpperCase(), ...notes };
    case "NOT_RECORDED":
      return { source: "NOT_RECORDED", ...notes };
    default:
      return undefined;
  }
};

// ── Result ─────────────────────────────────────────────────────────────────

export type ResultForm = {
  result: PracticalTestResult | "";
  actualTestDate: string;
  /** "The DMT examined this class" (required from SCHEDULED). */
  conducted: boolean;
  /** Keep the preselected vehicle, or record one now. */
  keepVehicle: boolean;
  vehicle: VehicleForm;
  examinerName: string;
  resultReference: string;
  resultNotes: string;
  addFee: boolean;
  feeAmount: string;
  feeNotes: string;
};

type ResultTarget = Pick<PracticalTestAttempt, "status" | "scheduledDate" | "actualTestDate" | "vehicle" | "examinerName">;

export const resultFormOf = (a: ResultTarget, today: string): ResultForm => ({
  result: "",
  actualTestDate: a.actualTestDate ?? (a.scheduledDate <= today ? a.scheduledDate : today),
  conducted: a.status === "AWAITING_RESULT",
  keepVehicle: Boolean(a.vehicle),
  vehicle: EMPTY_VEHICLE,
  examinerName: a.examinerName ?? "",
  resultReference: "",
  resultNotes: "",
  addFee: false,
  feeAmount: "",
  feeNotes: "",
});

export type ResultIssues = Partial<Record<"result" | "actualTestDate" | "conducted" | "vehicle" | "examinerName" | "resultReference" | "resultNotes" | "feeAmount", string>>;

/** The test date: on or after the appointment, not in the future. */
export const testDateIssue = (date: string, scheduledDate: string, today: string): string | null => {
  if (!isValidCalendarDate(date)) return "Enter the date the test took place";
  if (date > today) return "The test date can't be in the future";
  if (date < scheduledDate) return "The test date can't be before the appointment";
  return null;
};

export const resultIssues = (
  f: ResultForm,
  a: ResultTarget,
  today: string,
  amountIssue: (amount: string) => string | null,
): ResultIssues => {
  const issues: ResultIssues = {};
  if (!f.result) issues.result = "Choose the result the DMT gave";
  if (a.status === "SCHEDULED") {
    const d = testDateIssue(f.actualTestDate, a.scheduledDate, today);
    if (d) issues.actualTestDate = d;
    if (!f.conducted) issues.conducted = "Confirm the DMT examined this class";
  }
  if (!(f.keepVehicle && a.vehicle)) {
    const v = vehicleIssue(f.vehicle, true);
    if (v) issues.vehicle = v;
  }
  if (text(f.examinerName).length > LIMITS.examinerName) issues.examinerName = `At most ${LIMITS.examinerName} characters`;
  if (text(f.resultReference).length > LIMITS.resultReference) issues.resultReference = `At most ${LIMITS.resultReference} characters`;
  if (text(f.resultNotes).length > LIMITS.resultNotes) issues.resultNotes = `At most ${LIMITS.resultNotes} characters`;
  if (f.result === "FAILED" && f.addFee) {
    const m = amountIssue(f.feeAmount);
    if (m) issues.feeAmount = m;
  }
  return issues;
};

export const resultInput = (
  f: ResultForm,
  a: ResultTarget & Pick<PracticalTestAttempt, "version">,
  expectedFinancialSequence: number | null,
): RecordResultInput => {
  const input: RecordResultInput = { result: f.result as PracticalTestResult, expectedVersion: a.version };
  if (a.status === "SCHEDULED") {
    input.actualTestDate = f.actualTestDate;
    input.confirmExaminationConducted = true;
  }
  if (f.keepVehicle && a.vehicle) input.keepSelectedVehicle = true;
  else input.vehicle = vehicleInput(f.vehicle);
  const examiner = text(f.examinerName);
  if (examiner !== (a.examinerName ?? "")) input.examinerName = examiner || null;
  if (text(f.resultReference)) input.resultReference = text(f.resultReference);
  if (text(f.resultNotes)) input.resultNotes = text(f.resultNotes);
  if (f.result === "FAILED" && f.addFee && expectedFinancialSequence !== null) {
    input.reExaminationFee = {
      amount: text(f.feeAmount),
      expectedFinancialSequence,
      ...(text(f.feeNotes) ? { notes: text(f.feeNotes) } : {}),
    };
  }
  return input;
};

// ── Correction ─────────────────────────────────────────────────────────────

export type CorrectionForm = {
  status: "COMPLETED" | "ABSENT" | "NOT_CONDUCTED";
  result: PracticalTestResult | "";
  actualTestDate: string;
  notConductedReason: string;
  absenceNotes: string;
  changeVehicle: boolean;
  vehicle: VehicleForm;
  examinerName: string;
  resultReference: string;
  resultNotes: string;
  reason: string;
};

type CorrectionTarget = Pick<
  PracticalTestAttempt,
  "status" | "result" | "scheduledDate" | "actualTestDate" | "notConductedReason" | "absenceNotes" | "examinerName" | "vehicle"
> & { resultReference?: string | null; resultNotes?: string | null };

export const correctionFormOf = (a: CorrectionTarget, today: string): CorrectionForm => ({
  status: a.status === "ABSENT" || a.status === "NOT_CONDUCTED" ? a.status : "COMPLETED",
  result: a.result ?? "",
  actualTestDate: a.actualTestDate ?? (a.scheduledDate <= today ? a.scheduledDate : today),
  notConductedReason: a.notConductedReason ?? "",
  absenceNotes: a.absenceNotes ?? "",
  changeVehicle: false,
  vehicle: vehicleFormOf(a.vehicle),
  examinerName: a.examinerName ?? "",
  resultReference: a.resultReference ?? "",
  resultNotes: a.resultNotes ?? "",
  reason: "",
});

export type CorrectionIssues = Partial<Record<"result" | "actualTestDate" | "notConductedReason" | "vehicle" | "reason", string>>;

export const correctionIssues = (f: CorrectionForm, a: CorrectionTarget, today: string): CorrectionIssues => {
  const issues: CorrectionIssues = {};
  if (f.status === "COMPLETED") {
    if (!f.result) issues.result = "Choose the result";
    const d = testDateIssue(f.actualTestDate, a.scheduledDate, today);
    if (d) issues.actualTestDate = d;
    if (f.changeVehicle) {
      const v = vehicleIssue(f.vehicle, true);
      if (v) issues.vehicle = v;
    }
  }
  if (f.status === "NOT_CONDUCTED") {
    if (!text(f.notConductedReason)) issues.notConductedReason = "Say why the DMT didn't examine";
    else if (text(f.notConductedReason).length > LIMITS.reason) issues.notConductedReason = `At most ${LIMITS.reason} characters`;
  }
  if (!text(f.reason)) issues.reason = "Say why it's being corrected";
  else if (text(f.reason).length > LIMITS.reason) issues.reason = `At most ${LIMITS.reason} characters`;
  return issues;
};

export const correctionInput = (f: CorrectionForm, a: CorrectionTarget & Pick<PracticalTestAttempt, "version">): CorrectTestInput => {
  const input: CorrectTestInput = { expectedVersion: a.version, reason: text(f.reason), status: f.status };
  if (f.status === "COMPLETED") {
    input.result = f.result as PracticalTestResult;
    input.actualTestDate = f.actualTestDate;
    if (f.changeVehicle) input.vehicle = vehicleInput(f.vehicle);
    const examiner = text(f.examinerName);
    if (examiner !== (a.examinerName ?? "")) input.examinerName = examiner || null;
    if (text(f.resultReference)) input.resultReference = text(f.resultReference);
    if (text(f.resultNotes)) input.resultNotes = text(f.resultNotes);
  } else if (f.status === "NOT_CONDUCTED") {
    input.notConductedReason = text(f.notConductedReason);
  } else if (text(f.absenceNotes)) {
    input.absenceNotes = text(f.absenceNotes);
  }
  return input;
};

/** Correcting into a pass goes through the same review as recording one. */
export const correctionMakesPass = (f: CorrectionForm, a: Pick<PracticalTestAttempt, "status" | "result">) =>
  f.status === "COMPLETED" && f.result === "PASSED" && !(a.status === "COMPLETED" && a.result === "PASSED");
