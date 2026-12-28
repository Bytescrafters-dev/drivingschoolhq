import { dateRangeIssue, isValidCalendarDate } from "@/lib/dates";
import { DEFAULT_PAGE_SIZE, PAGE_SIZE_OPTIONS } from "@/shared/constants/common";
import {
  WRITTEN_DAY_STATUSES,
  WRITTEN_FOLLOW_UP_MODES,
  WRITTEN_MAX_RANGE_DAYS,
} from "@/shared/constants/written-tests";
import type {
  AppointmentBrief,
  AppointmentFields,
  ExamLanguage,
  ExamReadiness,
  ReadinessWarning,
  ResultInput,
  WrittenTestAttempt,
  WrittenTestFilters,
  WrittenTestMethod,
  WrittenTestResult,
  WrittenTestSummary,
} from "@/types/written-test";

/*
 * The official DMT written exam. Dates are calendar dates (YYYY-MM-DD) and
 * times HH:mm, both in Asia/Colombo. Nothing here decides eligibility: the
 * backend owns readiness, the one-open-appointment rule and completion.
 */

type FormatDate = (value: string) => string;

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** "14 Jan 2027, 09:00" (or just the date). */
export const appointmentWhen = (
  a: Pick<AppointmentBrief, "scheduledDate" | "scheduledTime">,
  formatDate: FormatDate,
): string => `${formatDate(a.scheduledDate)}${a.scheduledTime ? `, ${a.scheduledTime}` : ""}`;

/** The collapsed stage line and list rows. */
export const writtenTestSummaryText = (
  s: Pick<WrittenTestSummary, "summaryCode" | "currentAppointment" | "lastOutcome" | "effectivePass">,
  formatDate: FormatDate,
): string => {
  const current = s.currentAppointment;
  const last = s.lastOutcome;
  switch (s.summaryCode) {
    case "NOT_SCHEDULED":
      return "No appointment yet";
    case "SCHEDULED":
      return current
        ? `Appointment ${current.appointmentNumber} · ${appointmentWhen(current, formatDate)}`
        : "Appointment booked";
    case "ATTENDANCE_OVERDUE":
      return current
        ? `Appointment ${current.appointmentNumber} on ${formatDate(current.scheduledDate)} has passed: record what happened`
        : "The appointment date has passed: record what happened";
    case "AWAITING_RESULT":
      return current?.actualExamDate
        ? `Sat the exam ${formatDate(current.actualExamDate)} · result awaited`
        : "Result awaited";
    case "FOLLOW_UP":
      if (last?.status === "ABSENT") return `Missed appointment ${last.appointmentNumber}: book another`;
      return last
        ? `Failed appointment ${last.appointmentNumber}: book another`
        : "Book another appointment";
    case "PASSED":
      return s.effectivePass?.actualExamDate
        ? `Passed ${formatDate(s.effectivePass.actualExamDate)}`
        : "Passed";
    case "NOT_REQUIRED":
      return "Not required";
    case "PENDING_CONFIRMATION":
      return "Confirm with the DMT whether it's required";
    default:
      return "";
  }
};

/** Codes where the line should draw attention. */
export const writtenTestNeedsAttention = (s: Pick<WrittenTestSummary, "summaryCode" | "needsReview">) =>
  s.needsReview || s.summaryCode === "ATTENDANCE_OVERDUE" || s.summaryCode === "FOLLOW_UP";

// ── Readiness ──────────────────────────────────────────────────────────────

/** The acknowledgement key (error details carry warnings without one). */
export const warningKey = (w: ReadinessWarning): string =>
  w.key ?? (w.code === "REGULATORY_GUIDELINE" ? `REGULATORY_GUIDELINE:${String(w.details?.ruleCode)}` : w.code);

export type ReadinessView = {
  blockers: { code: string; message: string }[];
  /** Must be ticked before scheduling. */
  toAcknowledge: (ReadinessWarning & { key: string })[];
  /** Shown, never ticked (medical, documents, balance). */
  information: ReadinessWarning[];
  fingerprint: string;
  /** Nothing blocks: "No recorded blockers" (never "eligible"). */
  clear: boolean;
};

/**
 * Splits readiness for display. `replacingAppointment`: rescheduling or
 * fixing the open appointment, so its own "record the current appointment
 * first" blocker doesn't apply (the backend excludes it on submit).
 */
export const readinessView = (readiness: ExamReadiness, replacingAppointment = false): ReadinessView => {
  const blockers = (readiness.blockers ?? []).filter(
    (b) => !(replacingAppointment && b.code === "UNRESOLVED_WRITTEN_TEST_EXISTS"),
  );
  const warnings = readiness.warnings ?? [];
  return {
    blockers,
    toAcknowledge: warnings.filter((w) => w.acknowledgementRequired).map((w) => ({ ...w, key: warningKey(w) })),
    information: warnings.filter((w) => !w.acknowledgementRequired),
    fingerprint: readiness.fingerprint,
    clear: blockers.length === 0,
  };
};

/** The readiness inside a 409 (blocker, acknowledgement, changed), or null. */
export const readinessFromError = (details: unknown): ExamReadiness | null => {
  const r = (details as { readiness?: unknown } | null | undefined)?.readiness as ExamReadiness | undefined;
  return r && Array.isArray(r.warnings) && Array.isArray(r.blockers) && typeof r.fingerprint === "string"
    ? r
    : null;
};

/** Every required key is ticked. */
export const allAcknowledged = (view: ReadinessView, ticked: ReadonlySet<string>) =>
  view.toAcknowledge.every((w) => ticked.has(w.key));

/** Extra detail for a guideline warning: "Earliest date: 3 Mar 2027". */
export const warningDetail = (w: ReadinessWarning, formatDate: FormatDate): string | null => {
  const earliest = w.details?.earliestDate;
  return typeof earliest === "string" && earliest ? `Earliest date: ${formatDate(earliest)}` : null;
};

// ── Dates and scores ───────────────────────────────────────────────────────

/** An appointment: today or later; for today, the time must not have passed. */
export const examDateIssues = (
  date: string,
  time: string,
  today: string,
  nowTime: string,
): { date?: string; time?: string } => {
  if (!date) return { date: "Choose the exam date" };
  if (!isValidCalendarDate(date)) return { date: "Enter a valid date" };
  if (time && !TIME.test(time)) return { time: "Use HH:mm, e.g. 09:30" };
  if (date < today) return { date: "Past exams are recorded with “Record a past exam”" };
  if (date === today && time && time < nowTime) return { time: "That time has already passed today" };
  return {};
};

/** The actual exam date: a fact, so never in the future, never before the appointment. */
export const actualDateIssue = (date: string, appointmentDate: string | null, today: string): string | null => {
  if (!date) return "Confirm the date they sat the exam";
  if (!isValidCalendarDate(date)) return "Enter a valid date";
  if (date > today) return "Can't be in the future";
  if (appointmentDate && date < appointmentDate) return "Can't be before the appointment date (fix the appointment first)";
  return null;
};

/** Optional whole numbers, 0 ≤ score ≤ maximum ≤ 10000. */
export const scoreIssues = (
  score: string,
  maximum: string,
): { score?: string; maximumScore?: string; values?: { score: number | null; maximumScore: number | null } } => {
  const parse = (v: string) => (v.trim() === "" ? null : /^\d+$/.test(v.trim()) ? Number(v.trim()) : NaN);
  const s = parse(score);
  const m = parse(maximum);
  if (Number.isNaN(s)) return { score: "Whole numbers only" };
  if (Number.isNaN(m)) return { maximumScore: "Whole numbers only" };
  if (m !== null && (m < 1 || m > 10000)) return { maximumScore: "Between 1 and 10000" };
  if (s !== null && s > 10000) return { score: "At most 10000" };
  if (s !== null && m !== null && s > m) return { score: "Can't be more than the maximum" };
  return { values: { score: s, maximumScore: m } };
};

export const scoreText = (a: Pick<WrittenTestAttempt, "score" | "maximumScore">): string | null =>
  a.score === null ? null : a.maximumScore === null ? `Score ${a.score}` : `Score ${a.score} / ${a.maximumScore}`;

// ── URL state ──────────────────────────────────────────────────────────────

const positiveInt = (value: string | null, fallback: number) => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : fallback;
};

export type WrittenDayStatus = (typeof WRITTEN_DAY_STATUSES)[number];
export type WrittenFollowUpMode = (typeof WRITTEN_FOLLOW_UP_MODES)[number];

/** The screen's state from the URL, and the list request it makes. */
export type WrittenWorkspace = {
  view: "day" | "follow-ups";
  /** Exam day: one date (default today) or a range (both set, at most a month). */
  date: string;
  from: string | null;
  to: string | null;
  status: WrittenDayStatus | null;
  mode: WrittenFollowUpMode;
  filters: WrittenTestFilters;
};

export const writtenRangeIssue = (from: string, to: string) => dateRangeIssue(from, to, WRITTEN_MAX_RANGE_DAYS);

/**
 * ?view (day | follow-ups), ?date, ?from & ?to, ?status, ?mode, ?search, ?page, ?size.
 * Old `?queue=X` links still land: a follow-up queue opens that Follow-ups tab, the others the
 * exam-day status.
 */
export const parseWrittenWorkspace = (get: (key: string) => string | null, today: string): WrittenWorkspace => {
  const valid = (v: string | null) => (v && isValidCalendarDate(v) ? v : null);
  const legacy = get("queue");
  const isMode = (v: string | null): v is WrittenFollowUpMode => (WRITTEN_FOLLOW_UP_MODES as readonly string[]).includes(v ?? "");
  const isStatus = (v: string | null): v is WrittenDayStatus => (WRITTEN_DAY_STATUSES as readonly string[]).includes(v ?? "");
  const rawView = get("view");
  const view: WrittenWorkspace["view"] =
    rawView === "follow-ups" || (rawView === null && isMode(legacy) && !isStatus(legacy)) ? "follow-ups" : "day";
  const modeParam = get("mode");
  const mode: WrittenFollowUpMode = isMode(modeParam) ? modeParam : isMode(legacy) ? legacy : "AWAITING";
  const statusParam = get("status") ?? legacy;
  const status = isStatus(statusParam) ? statusParam : null;
  const date = valid(get("date")) ?? today;
  let from = valid(get("from"));
  let to = valid(get("to"));
  if (!from || !to || writtenRangeIssue(from, to)) from = to = null;
  const size = positiveInt(get("size"), DEFAULT_PAGE_SIZE);
  const base = {
    search: (get("search") ?? "").slice(0, 100),
    page: positiveInt(get("page"), 1),
    pageSize: PAGE_SIZE_OPTIONS.includes(size) ? size : DEFAULT_PAGE_SIZE,
  };
  const filters: WrittenTestFilters =
    view === "follow-ups"
      ? { ...base, queue: mode, from: null, to: null }
      : { ...base, queue: status ?? "ALL", from: from ?? date, to: to ?? date };
  return { view, date, from, to, status, mode, filters };
};

// ── Forms ──────────────────────────────────────────────────────────────────

export type AppointmentForm = {
  scheduledDate: string;
  scheduledTime: string;
  location: string;
  language: ExamLanguage | "";
  method: WrittenTestMethod | "";
  examReference: string;
  notes: string;
};

export const emptyAppointmentForm = (date = ""): AppointmentForm => ({
  scheduledDate: date,
  scheduledTime: "",
  location: "",
  language: "",
  method: "",
  examReference: "",
  notes: "",
});

export const appointmentFormOf = (a: WrittenTestAttempt["appointment"]): AppointmentForm => ({
  scheduledDate: a.scheduledDate,
  scheduledTime: a.scheduledTime ?? "",
  location: a.location ?? "",
  language: a.language ?? "",
  method: a.method ?? "",
  examReference: a.examReference ?? "",
  notes: a.notes ?? "",
});

/** For schedule / reschedule: blanks left out. */
export const appointmentFields = (f: AppointmentForm): AppointmentFields => {
  const out: AppointmentFields = { scheduledDate: f.scheduledDate };
  if (f.scheduledTime) out.scheduledTime = f.scheduledTime;
  if (f.location.trim()) out.location = f.location.trim();
  if (f.language) out.language = f.language;
  if (f.method) out.method = f.method;
  if (f.examReference.trim()) out.examReference = f.examReference.trim();
  if (f.notes.trim()) out.notes = f.notes.trim();
  return out;
};

/**
 * For "fix a typo": only what changed. Text fields can be cleared (sent as
 * ""); time, language and method can only be changed, not cleared.
 */
export const appointmentChanges = (
  original: AppointmentForm,
  next: AppointmentForm,
): { changes: Partial<AppointmentFields>; timingChanged: boolean } => {
  const changes: Partial<AppointmentFields> = {};
  if (next.scheduledDate !== original.scheduledDate) changes.scheduledDate = next.scheduledDate;
  if (next.scheduledTime && next.scheduledTime !== original.scheduledTime) changes.scheduledTime = next.scheduledTime;
  for (const key of ["location", "examReference", "notes"] as const) {
    if (next[key].trim() !== original[key].trim()) changes[key] = next[key].trim();
  }
  if (next.language && next.language !== original.language) changes.language = next.language;
  if (next.method && next.method !== original.method) changes.method = next.method;
  return { changes, timingChanged: "scheduledDate" in changes || "scheduledTime" in changes };
};

/** Fields that were set but can't be cleared by a typo fix. */
export const unclearableBlanks = (original: AppointmentForm, next: AppointmentForm): (keyof AppointmentForm)[] =>
  (["scheduledTime", "language", "method"] as const).filter((k) => original[k] && !next[k]);

export type ResultForm = {
  result: WrittenTestResult | "";
  actualExamDate: string;
  score: string;
  maximumScore: string;
  resultReference: string;
  notes: string;
  addFee: boolean;
  feeAmount: string;
  feeNotes: string;
  reopenTheory: boolean;
  reopenReason: string;
};

/** The record-result body. Options only on FAILED; the date only when needed. */
export const resultPayload = (
  f: ResultForm,
  opts: { needsDate: boolean; financialSequence: number | null; withFee: boolean; withReopen: boolean },
  scores: { score: number | null; maximumScore: number | null },
): ResultInput => {
  const body: ResultInput = { result: f.result as WrittenTestResult };
  if (opts.needsDate || f.actualExamDate) body.actualExamDate = f.actualExamDate;
  if (scores.score !== null) body.score = scores.score;
  if (scores.maximumScore !== null) body.maximumScore = scores.maximumScore;
  if (f.resultReference.trim()) body.resultReference = f.resultReference.trim();
  if (f.notes.trim()) body.notes = f.notes.trim();
  if (f.result === "FAILED") {
    if (opts.withFee && f.addFee && opts.financialSequence !== null) {
      body.reExaminationFee = {
        amount: f.feeAmount.trim(),
        expectedFinancialSequence: opts.financialSequence,
        ...(f.feeNotes.trim() ? { notes: f.feeNotes.trim() } : {}),
      };
    }
    if (opts.withReopen && f.reopenTheory) body.reopenTheoryTraining = { reason: f.reopenReason.trim() };
  }
  return body;
};

/** Changed fields of a history event (shared with other workflow histories). */
export { eventChanges } from "@/lib/history";
