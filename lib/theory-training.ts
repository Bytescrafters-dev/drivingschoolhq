import { addHours, format, isSameDay, setMinutes, setSeconds } from "date-fns";
import { DEFAULT_PAGE_SIZE, PAGE_SIZE_OPTIONS } from "@/shared/constants/common";
import { THEORY_SESSION_STATUSES } from "@/shared/constants/theory-training";
import type { WarningAcknowledgement } from "@/lib/training-warnings";
import type {
  MySessionsScope,
  PendingAttendanceDetails,
  ScanCheckInKind,
  StartBlocker,
  CapacityDetails,
  FollowUps,
  Participant,
  SessionInput,
  SessionPatch,
  TheoryLanguage,
  TheorySession,
  TheorySessionFilters,
  TheorySessionDetail,
  TheorySessionStatus,
  TheorySummary,
} from "@/types/theory-training";

/** Sessions without a title show this. */
export const sessionTitle = (s: Pick<TheorySession, "title">) => s.title?.trim() || "Theory class";

/** "Booked 18 / 20" (or without a capacity). Cancelled bookings never count. */
export const bookedLabel = (s: Pick<TheorySession, "counts" | "capacity">) =>
  s.capacity ? `${s.counts.enrolled} / ${s.capacity}` : String(s.counts.enrolled);

// ── List URL state ─────────────────────────────────────────────────────────

const positiveInt = (value: string | null, fallback: number) => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : fallback;
};
const calendarDate = (value: string | null) => (value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null);

/**
 * Filters from the URL. `from` defaults to today (upcoming first); "all"
 * means no lower bound.
 */
export const parseSessionFilters = (
  get: (key: string) => string | null,
  today: string,
): TheorySessionFilters => {
  const fromParam = get("from");
  const status = get("status");
  const size = positiveInt(get("size"), DEFAULT_PAGE_SIZE);
  return {
    from: fromParam === "all" ? null : (calendarDate(fromParam) ?? today),
    to: calendarDate(get("to")),
    status: THEORY_SESSION_STATUSES.includes(status as TheorySessionStatus) ? (status as TheorySessionStatus) : null,
    trainer: get("trainer") || null,
    overdue: get("overdue") === "true",
    overCapacity: get("overCapacity") === "true",
    page: positiveInt(get("page"), 1),
    pageSize: PAGE_SIZE_OPTIONS.includes(size) ? size : DEFAULT_PAGE_SIZE,
  };
};

// ── Session form ───────────────────────────────────────────────────────────

export type SessionForm = {
  title: string;
  /** datetime-local values. */
  start: string;
  end: string;
  /** "" = none (create only). */
  trainerId: string;
  /** "" = no limit. */
  capacity: string;
  language: TheoryLanguage | "";
  location: string;
  notes: string;
};

const validLocal = (v: string) => Boolean(v) && !Number.isNaN(new Date(v).getTime());

/** Client checks; the backend re-checks (and owns conflicts). */
export const sessionFormIssues = (
  form: SessionForm,
  { now, isNew }: { now: Date; isNew: boolean },
): { field: keyof SessionForm; message: string }[] => {
  const issues: { field: keyof SessionForm; message: string }[] = [];
  if (!validLocal(form.start)) issues.push({ field: "start", message: "Enter the start date and time" });
  if (!validLocal(form.end)) issues.push({ field: "end", message: "Enter the end date and time" });
  if (validLocal(form.start) && validLocal(form.end) && new Date(form.end) <= new Date(form.start)) {
    issues.push({ field: "end", message: "The end must be after the start" });
  }
  if (isNew && validLocal(form.start) && new Date(form.start) < now) {
    issues.push({ field: "start", message: "A new session can't start in the past" });
  }
  if (form.capacity.trim()) {
    const n = Number(form.capacity);
    if (!Number.isInteger(n) || n < 1 || n > 1000) {
      issues.push({ field: "capacity", message: "Enter a whole number from 1 to 1000, or leave it empty" });
    }
  }
  return issues;
};

const text = (v: string) => (v.trim() ? v.trim() : undefined);
const iso = (local: string) => new Date(local).toISOString();

export const sessionInput = (form: SessionForm): SessionInput => {
  const input: SessionInput = { scheduledStartAt: iso(form.start), scheduledEndAt: iso(form.end) };
  if (text(form.title)) input.title = text(form.title);
  if (form.trainerId) input.trainerTenantUserId = form.trainerId;
  if (form.capacity.trim()) input.capacity = Number(form.capacity);
  if (form.language) input.language = form.language;
  if (text(form.location)) input.location = text(form.location);
  if (text(form.notes)) input.notes = text(form.notes);
  return input;
};

/** Only changed fields; a cleared optional field is sent as null. */
export const sessionPatch = (before: SessionForm, after: SessionForm): SessionPatch => {
  const patch: SessionPatch = {};
  if (after.start !== before.start) patch.scheduledStartAt = iso(after.start);
  if (after.end !== before.end) patch.scheduledEndAt = iso(after.end);
  for (const key of ["title", "location", "notes"] as const) {
    const next = after[key].trim() || null;
    if (next !== (before[key].trim() || null)) patch[key] = next;
  }
  if (after.capacity.trim() !== before.capacity.trim()) {
    patch.capacity = after.capacity.trim() ? Number(after.capacity) : null;
  }
  if (after.language !== before.language) patch.language = after.language || null;
  return patch;
};

/** Names of the people in a conflict (`details.participantIds`), from the roster. */
export const conflictNames = (details: unknown, participants: Pick<Participant, "id" | "application">[]) => {
  const ids = (details as { participantIds?: unknown } | null)?.participantIds;
  if (!Array.isArray(ids)) return [];
  return ids
    .map((id) => participants.find((p) => p.id === id)?.application.nameWithInitials)
    .filter((name): name is string => Boolean(name));
};

/** "Thu 12 Dec 2026, 09:00–11:00" (both dates when it spans days). Local time. */
export const formatSessionTime = (startIso: string, endIso: string) => {
  const start = new Date(startIso);
  const end = new Date(endIso);
  return isSameDay(start, end)
    ? `${format(start, "EEE d MMM yyyy, HH:mm")}–${format(end, "HH:mm")}`
    : `${format(start, "EEE d MMM yyyy, HH:mm")} – ${format(end, "EEE d MMM yyyy, HH:mm")}`;
};

/** New-session defaults: the next full hour, two hours long. */
export const defaultSessionTimes = (now: Date) => {
  const start = setSeconds(setMinutes(addHours(now, 1), 0), 0);
  return { start, end: addHours(start, 2) };
};

// ── Bookings (step 2) ──────────────────────────────────────────────────────

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/**
 * The soft-limit warning for 409 SESSION_CAPACITY_EXCEEDED:
 * "This session is full. Adding this applicant will result in 21
 * participants for a configured capacity of 20. Schedule anyway?"
 */
export const capacityWarning = (details: unknown, adding = 1): string => {
  const d = details as Partial<CapacityDetails> | null | undefined;
  const who = adding === 1 ? "this applicant" : `these ${adding} applicants`;
  if (d && typeof d.resultingParticipants === "number" && typeof d.capacity === "number") {
    return `This session is full. Adding ${who} will result in ${plural(d.resultingParticipants, "participant")} for a configured capacity of ${d.capacity}. Schedule anyway?`;
  }
  return `This session is full. Add ${who} anyway?`;
};

/** What a resend has agreed to: the soft capacity limit and/or the training warnings. */
export type TheoryAck = { capacity?: boolean; answer?: WarningAcknowledgement };

/** Request fields for `ack` (nothing for a first attempt). */
export const theoryAckFields = (ack: TheoryAck) => ({
  ...(ack.capacity ? { acknowledgeCapacityExceeded: true as const } : {}),
  ...(ack.answer ? { acknowledgement: ack.answer } : {}),
});

/** Per-application messages from 409 BULK_ENROLMENT_FAILED `details.errors`. */
export const bulkErrors = (
  details: unknown,
  messageFor: (code: string | undefined, fallback: string) => string,
): Map<string, string> => {
  const errors = (details as { errors?: unknown } | null | undefined)?.errors;
  const map = new Map<string, string>();
  if (!Array.isArray(errors)) return map;
  for (const e of errors) {
    if (!e || typeof e !== "object") continue;
    const item = e as { applicationId?: unknown; code?: unknown; message?: unknown };
    if (typeof item.applicationId !== "string") continue;
    const fallback = typeof item.message === "string" && item.message ? item.message : "Can't be booked";
    map.set(item.applicationId, messageFor(typeof item.code === "string" ? item.code : undefined, fallback));
  }
  return map;
};

/** A response that's a session detail (some booking responses aren't specified). */
export const isSessionDetail = (value: unknown): value is TheorySessionDetail =>
  Boolean(value) &&
  typeof value === "object" &&
  typeof (value as { id?: unknown }).id === "string" &&
  Array.isArray((value as { participants?: unknown }).participants);

/** Sessions a booking can go into: scheduled, not overdue, not `excludeId`. */
export const bookableSessions = <T extends Pick<TheorySession, "id" | "status" | "isOverdue">>(
  sessions: T[],
  excludeId?: string,
) => sessions.filter((s) => s.status === "SCHEDULED" && !s.isOverdue && s.id !== excludeId);

export const followUpTotal = (counts: FollowUps["counts"] | undefined) =>
  counts ? Object.values(counts).reduce((sum, n) => sum + (Number.isFinite(n) ? n : 0), 0) : 0;

// ── Application stage (step 3) ─────────────────────────────────────────────

/** The collapsed stage line, e.g. "Next class 12 Dec 2026, 09:00 · Cycle 2". */
export const theorySummaryText = (
  theory: Pick<TheorySummary, "summaryCode" | "nextSessionAt" | "completedAt" | "currentCycle">,
  formatDateTime: (iso: string) => string,
): string => {
  const text = (() => {
    switch (theory.summaryCode) {
      case "NOT_SCHEDULED":
        return "Not scheduled yet";
      case "SCHEDULED":
        return theory.nextSessionAt ? `Next class ${formatDateTime(theory.nextSessionAt)}` : "Scheduled";
      case "AWAITING_FEEDBACK":
        return "Awaiting feedback";
      case "FURTHER_TRAINING_REQUIRED":
        return "More training needed";
      case "NEEDS_RESCHEDULING":
        return "Needs rescheduling (absent)";
      case "COMPLETED":
        return theory.completedAt ? `Completed ${formatDateTime(theory.completedAt)}` : "Completed";
      case "NOT_REQUIRED":
        return "Not required";
      case "PENDING_CONFIRMATION":
        return "Confirm the written test first";
      default:
        return "";
    }
  })();
  // Cycles only matter after a reopen; not for the inactive codes.
  const showCycle =
    theory.currentCycle > 1 && theory.summaryCode !== "NOT_REQUIRED" && theory.summaryCode !== "PENDING_CONFIRMATION";
  return [text, showCycle ? `Cycle ${theory.currentCycle}` : ""].filter(Boolean).join(" · ");
};

/** Codes where the summary line should draw attention. */
export const theoryNeedsAttention = (code: TheorySummary["summaryCode"]) =>
  code === "FURTHER_TRAINING_REQUIRED" || code === "NEEDS_RESCHEDULING" || code === "AWAITING_FEEDBACK";

// ── Running a session (step 4) ─────────────────────────────────────────────

/** Why Start isn't offered. */
export const startBlockerText = (blocker: StartBlocker | null, trainerName: string | null): string | null => {
  switch (blocker) {
    case "TRAINER_REQUIRED":
      return "Assign a trainer first.";
    case "ASSIGNED_TRAINER_ONLY":
      return trainerName ? `Only ${trainerName} can start it.` : "Only the assigned trainer can start it.";
    case "SESSION_NOT_SCHEDULED":
      return "It isn't scheduled any more.";
    default:
      return null;
  }
};

/** Why a scanned applicant who isn't booked can't be added as a walk-in. */
export const walkInBlockerText = (
  blocker: string | null,
  messageFor: (code: string | undefined, fallback: string) => string,
): string => {
  switch (blocker) {
    case "TENANT_PERMISSION_DENIED":
      return "Not booked into this session. Ask the front desk to add them as a walk-in.";
    case "BOOKING_CANCELLED":
      return "Their booking was cancelled just now (for example, the application was closed).";
    default:
      return messageFor(blocker ?? undefined, "Not booked into this session, and can't be added as a walk-in.");
  }
};

/** The headline for a QR check-in result. */
export const CHECK_IN_HEADLINES: Record<ScanCheckInKind, string> = {
  ATTENDED: "Checked in",
  ALREADY_ATTENDED: "Already checked in",
  MARKED_ABSENT: "Marked absent: correct the attendance to check them in",
  NOT_ENROLLED: "Not booked into this session",
};

/** Messages for failed check-in lookups (null: use the generic copy). */
export const checkInErrorMessage = (code: string | undefined, status: number | undefined): string | null => {
  if (status === 404 || code === "APPLICATION_NOT_FOUND") {
    return "No booking or application for this card in this branch.";
  }
  if (code === "SCAN_CODE_INVALID") return "That isn't a Student Training ID.";
  if (status === 429) return "Too many scans. Wait a moment and try again.";
  return null;
};

/** `details` of 409 PENDING_ATTENDANCE, or null. */
export const pendingAttendance = (details: unknown): PendingAttendanceDetails | null => {
  const d = details as Partial<PendingAttendanceDetails> | null | undefined;
  if (!d || typeof d.count !== "number" || d.count < 1) return null;
  return { count: d.count, participantIds: Array.isArray(d.participantIds) ? d.participantIds.filter((x) => typeof x === "string") : [] };
};

export const remainingAbsentLabel = (count: number) =>
  count === 1 ? "Mark the remaining 1 absent" : `Mark the remaining ${count} absent`;

export const MY_SESSION_SCOPES: MySessionsScope[] = ["today", "upcoming", "ongoing", "history", "all"];

/** ?scope (default today), ?page, ?size (the list page sizes). */
export const parseMySessionsUrl = (get: (key: string) => string | null) => {
  const scope = get("scope");
  const size = positiveInt(get("size"), DEFAULT_PAGE_SIZE);
  return {
    scope: (MY_SESSION_SCOPES as string[]).includes(scope ?? "") ? (scope as MySessionsScope) : "today",
    page: positiveInt(get("page"), 1),
    pageSize: PAGE_SIZE_OPTIONS.includes(size) ? size : DEFAULT_PAGE_SIZE,
  };
};
