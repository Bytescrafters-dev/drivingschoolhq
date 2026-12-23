import { DEFAULT_PAGE_SIZE } from "@/shared/constants/common";
import { CONDITION_LABELS } from "@/shared/constants/learner-permits";
import { RESTRICTION_TYPE_LABELS } from "@/shared/constants/licence-applications";
import {
  ASSIGNMENT_STATUSES,
  DRIVING_CONDITION_LABELS,
  EXISTING_LICENCE_CONDITION,
  PRACTICAL_SCOPES,
  PRACTICAL_SESSION_STATUSES,
  UNASSIGNED,
} from "@/shared/constants/practical-training";
import { TRANSMISSION_LABELS } from "@/shared/constants/vehicles";
import type { RestrictionType } from "@/types/licence-application";
import type {
  AssignmentStatus,
  CompletePracticalInput,
  OdometerInput,
  PracticalFollowUps,
  PracticalMyScope,
  PracticalParticipant,
  PracticalSession,
  PracticalSessionDetail,
  PracticalSessionFilters,
  PracticalSessionInput,
  PracticalSessionPatch,
  PracticalSessionStatus,
  PracticalStageSummary,
  PracticalSummaryCode,
  PracticalVehicle,
  ResourceQuery,
} from "@/types/practical-training";

/** The backend pages up to 50. */
export const PRACTICAL_PAGE_SIZES = [10, 20, 50];
export const MAX_BULK_ENROL = 50;
export const MAX_ODOMETER_KM = 9_999_999;

const positiveInt = (value: string | null, fallback: number) => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : fallback;
};
const calendarDate = (value: string | null) => (value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null);
const pageSizeOf = (value: string | null) => {
  const size = positiveInt(value, DEFAULT_PAGE_SIZE);
  return PRACTICAL_PAGE_SIZES.includes(size) ? size : DEFAULT_PAGE_SIZE;
};

// ── List URL state ─────────────────────────────────────────────────────────

/** Filters from the URL. `from` defaults to today (upcoming first); "all" = no lower bound. */
export const parsePracticalFilters = (get: (key: string) => string | null, today: string): PracticalSessionFilters => {
  const fromParam = get("from");
  const status = get("status");
  const assignment = get("assignment");
  return {
    from: fromParam === "all" ? null : (calendarDate(fromParam) ?? today),
    to: calendarDate(get("to")),
    status: PRACTICAL_SESSION_STATUSES.includes(status as PracticalSessionStatus)
      ? (status as PracticalSessionStatus)
      : null,
    vehicleClassCode: get("class") || null,
    vehicleId: get("vehicle") || null,
    instructorProfileId: get("instructor") || null,
    assignment:
      assignment === UNASSIGNED || ASSIGNMENT_STATUSES.includes(assignment as AssignmentStatus)
        ? (assignment as AssignmentStatus | typeof UNASSIGNED)
        : null,
    overdue: get("overdue") === "true",
    bookable: get("bookable") === "true",
    page: positiveInt(get("page"), 1),
    pageSize: pageSizeOf(get("size")),
  };
};

/** ?scope (default today), ?page, ?size. */
export const parseMyPracticalUrl = (get: (key: string) => string | null) => {
  const scope = get("scope");
  return {
    scope: (PRACTICAL_SCOPES as string[]).includes(scope ?? "") ? (scope as PracticalMyScope) : "today",
    page: positiveInt(get("page"), 1),
    pageSize: pageSizeOf(get("size")),
  };
};

// ── Display ────────────────────────────────────────────────────────────────

/** "CAB-1234 · Toyota Axio · Automatic". */
export const vehicleText = (v: Pick<PracticalVehicle, "registrationNumber" | "make" | "model" | "transmission">) =>
  [v.registrationNumber, [v.make, v.model].filter(Boolean).join(" "), v.transmission ? TRANSMISSION_LABELS[v.transmission] : ""]
    .filter(Boolean)
    .join(" · ");

/** "3 / 4" or "3" without a capacity. Cancelled bookings never count. */
export const practicalBookedLabel = (s: Pick<PracticalSession, "counts" | "capacity">) =>
  s.capacity ? `${s.counts.enrolled} / ${s.capacity}` : String(s.counts.enrolled);

/** "1 h 05 min", "12 min", "40 s". */
export const formatDuration = (seconds: number) => {
  const s = Math.max(0, Math.floor(seconds));
  if (s < 60) return `${s} s`;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h > 0 ? `${h} h ${String(m).padStart(2, "0")} min` : `${m} min`;
};

/** A running timer: "12:05" or "1:02:05". */
export const formatClock = (seconds: number) => {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const mm = String(Math.floor((s % 3600) / 60)).padStart(h > 0 ? 2 : 1, "0");
  const ss = String(s % 60).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
};

/** Seconds since `startedAt` (the server's time; never negative). */
export const elapsedSeconds = (startedAt: string, now: number) =>
  Math.max(0, Math.floor((now - new Date(startedAt).getTime()) / 1000));

/** A driving condition (permit, medical or vehicle). */
export const conditionLabel = (code: string) =>
  DRIVING_CONDITION_LABELS[code] ?? CONDITION_LABELS[code] ?? code.replace(/_/g, " ").toLowerCase();

/** Conditions that stop a turn (the existing-licence check only asks for a note). */
export const blockingConditions = (conditions: string[]) => conditions.filter((c) => c !== EXISTING_LICENCE_CONDITION);

/** No learner permit needed: the instructor notes how the licence was checked. */
export const onExistingLicence = (conditions: string[]) => conditions.includes(EXISTING_LICENCE_CONDITION);

/** A medical restriction (lenses, hearing aid…). */
export const restrictionLabel = (code: string) =>
  RESTRICTION_TYPE_LABELS[code as RestrictionType] ?? code.replace(/_/g, " ").toLowerCase();

export const practicalFollowUpTotal = (counts: PracticalFollowUps["counts"] | undefined) =>
  counts ? Object.values(counts).reduce((sum, n) => sum + (Number.isFinite(n) ? n : 0), 0) : 0;

/** Follow-up queues stop at 200 rows; `counts` is the full number. */
export const QUEUE_LIMIT = 200;

/** The instructor accepted the session as it is now (not older details). */
export const isCurrentAcceptance = (s: Pick<PracticalSession, "assignment" | "revision">) =>
  s.assignment?.status === "ACCEPTED" && s.assignment.revision === s.revision;

// ── Session form ───────────────────────────────────────────────────────────

export type PracticalSessionForm = {
  vehicleClassCode: string;
  /** datetime-local values. */
  start: string;
  end: string;
  /** "" = no limit. */
  capacity: string;
  location: string;
  notes: string;
  /** Create only ("" = assign later). */
  vehicleId: string;
  instructorProfileId: string;
  instructorNote: string;
};

type Issue<F> = { field: keyof F; message: string };
const validLocal = (v: string) => Boolean(v) && !Number.isNaN(new Date(v).getTime());
const iso = (local: string) => new Date(local).toISOString();
const text = (v: string) => v.trim() || null;

/** Client checks; the backend re-checks (and owns conflicts). */
export const practicalFormIssues = (
  form: PracticalSessionForm,
  { now, isNew }: { now: Date; isNew: boolean },
): Issue<PracticalSessionForm>[] => {
  const issues: Issue<PracticalSessionForm>[] = [];
  if (!form.vehicleClassCode) issues.push({ field: "vehicleClassCode", message: "Choose the class" });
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

export const practicalSessionInput = (form: PracticalSessionForm): PracticalSessionInput => {
  const input: PracticalSessionInput = {
    vehicleClassCode: form.vehicleClassCode,
    scheduledStartAt: iso(form.start),
    scheduledEndAt: iso(form.end),
  };
  if (form.capacity.trim()) input.capacity = Number(form.capacity);
  if (text(form.location)) input.location = text(form.location);
  if (text(form.notes)) input.notes = text(form.notes);
  if (form.vehicleId) input.vehicleId = form.vehicleId;
  if (form.instructorProfileId) {
    input.instructorProfileId = form.instructorProfileId;
    if (text(form.instructorNote)) input.instructorNote = text(form.instructorNote);
  }
  return input;
};

/** Only changed fields (cleared optional ones as null), with the revision being edited. */
export const practicalSessionPatch = (
  before: PracticalSessionForm,
  after: PracticalSessionForm,
  revision: number,
): PracticalSessionPatch | null => {
  const patch: PracticalSessionPatch = {};
  if (after.vehicleClassCode !== before.vehicleClassCode) patch.vehicleClassCode = after.vehicleClassCode;
  if (after.start !== before.start) patch.scheduledStartAt = iso(after.start);
  if (after.end !== before.end) patch.scheduledEndAt = iso(after.end);
  for (const key of ["location", "notes"] as const) {
    if (text(after[key]) !== text(before[key])) patch[key] = text(after[key]);
  }
  if (after.capacity.trim() !== before.capacity.trim()) {
    patch.capacity = after.capacity.trim() ? Number(after.capacity) : null;
  }
  return Object.keys(patch).length === 0 ? null : { ...patch, expectedRevision: revision };
};

/** Changes the instructor must accept again (class, time or place). */
export const needsReacceptance = (patch: PracticalSessionPatch | null) =>
  Boolean(patch && (patch.vehicleClassCode || patch.scheduledStartAt || patch.scheduledEndAt || "location" in patch));

/** A query for the pickers once the class and both times are valid. */
export const resourceQueryOf = (
  vehicleClassCode: string,
  start: string,
  end: string,
  sessionId?: string,
): ResourceQuery | null => {
  if (!vehicleClassCode || !start || !end) return null;
  const s = new Date(start);
  const e = new Date(end);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime()) || e <= s) return null;
  return {
    vehicleClassCode,
    startAt: s.toISOString(),
    endAt: e.toISOString(),
    ...(sessionId ? { sessionId } : {}),
  };
};

// ── Odometer ───────────────────────────────────────────────────────────────

export type OdometerForm = { mode: "reading" | "none"; km: string; reason: string };

export const odometerIssue = (form: OdometerForm, minimumKm: number | null): string | null => {
  if (form.mode === "none") return form.reason.trim() ? null : "Say why there's no reading";
  const value = form.km.trim();
  if (!/^\d+$/.test(value)) return "Enter the reading in whole kilometres";
  const km = Number(value);
  if (km > MAX_ODOMETER_KM) return "That reading is too large";
  if (minimumKm !== null && km < minimumKm) return `The last reading was ${minimumKm.toLocaleString()} km`;
  return null;
};

/** Exactly one of the reading and the reason. */
export const odometerInput = (form: OdometerForm): OdometerInput =>
  form.mode === "none" ? { odometerException: form.reason.trim() } : { odometerKm: Number(form.km.trim()) };

// ── Running a session ──────────────────────────────────────────────────────

/** Ids from a 409's `details.participantIds`. */
export const participantIdsOf = (details: unknown): string[] => {
  const ids = (details as { participantIds?: unknown } | null | undefined)?.participantIds;
  return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === "string") : [];
};

/** Codes from 403/409 DRIVING_NOT_AUTHORIZED `details.conditions`. */
export const conditionsOf = (details: unknown): string[] => {
  const raw = (details as { conditions?: unknown } | null | undefined)?.conditions;
  if (!Array.isArray(raw)) return [];
  return raw
    .map((c) => (typeof c === "string" ? c : c && typeof c === "object" ? (c as { code?: unknown }).code : null))
    .filter((c): c is string => typeof c === "string");
};

/** Came but never drove, with no reason yet (completing asks for one each). */
export const needsNoDrivingReason = (p: PracticalParticipant) =>
  p.attendanceStatus === "ATTENDED" && p.turns.length === 0 && !p.noDrivingReason;

/** The completion request. */
export const completeInput = (
  odometer: OdometerForm,
  opts: { markRemainingAbsent: boolean; reasons: Record<string, string>; notes: string },
): CompletePracticalInput => {
  const reasons = Object.entries(opts.reasons)
    .map(([participantId, reason]) => ({ participantId, reason: reason.trim() }))
    .filter((r) => r.reason);
  return {
    ...odometerInput(odometer),
    ...(opts.markRemainingAbsent ? { markRemainingAbsent: true } : {}),
    ...(reasons.length ? { noDrivingReasons: reasons } : {}),
    ...(opts.notes.trim() ? { notes: opts.notes.trim() } : {}),
  };
};

/** Live bookings, ordered: driving now, present, booked, absent; cancelled last. */
export const orderParticipants = (participants: PracticalParticipant[]) => {
  const rank = (p: PracticalParticipant) =>
    p.activeTurn ? 0 : ({ ATTENDED: 1, PENDING: 2, ABSENT: 3, CANCELLED: 4 } as const)[p.attendanceStatus];
  return [...participants].sort(
    (a, b) => rank(a) - rank(b) || a.application.nameWithInitials.localeCompare(b.application.nameWithInitials),
  );
};

export const isPracticalDetail = (value: unknown): value is PracticalSessionDetail =>
  Boolean(value) &&
  typeof value === "object" &&
  typeof (value as { id?: unknown }).id === "string" &&
  Array.isArray((value as { participants?: unknown }).participants);

// ── Application stage ──────────────────────────────────────────────────────

/** The collapsed line of a class's stage item, e.g. "Booked · next 12 Dec, 09:00 · Cycle 2". */
export const practicalSummaryText = (
  summary: PracticalStageSummary,
  labels: Record<PracticalSummaryCode, string>,
  formatDateTime: (iso: string) => string,
): string => {
  if (!summary.summaryCode) return "";
  const parts: string[] = [labels[summary.summaryCode] ?? summary.summaryCode];
  if (summary.summaryCode === "SCHEDULED" && summary.nextSessionAt) parts.push(`next ${formatDateTime(summary.nextSessionAt)}`);
  if (summary.summaryCode === "COMPLETED" && summary.completedAt) parts[0] = `Completed ${formatDateTime(summary.completedAt)}`;
  const turns = summary.currentCycleTotals?.drivingTurns ?? 0;
  if (turns > 0 && summary.summaryCode !== "COMPLETED") {
    parts.push(`${turns} driving turn${turns === 1 ? "" : "s"} (${formatDuration(summary.currentCycleTotals?.drivingSeconds ?? 0)})`);
  }
  if ((summary.currentCycle ?? 1) > 1) parts.push(`Cycle ${summary.currentCycle}`);
  return parts.join(" · ");
};

/** Codes where the summary line should draw attention. */
export const practicalNeedsAttention = (code: PracticalSummaryCode | undefined) =>
  code === "FURTHER_TRAINING_REQUIRED" || code === "NEEDS_RESCHEDULING" || code === "AWAITING_FEEDBACK";

/** Sessions the class can be booked into from the stage. */
export const schedulableSessions = <T extends { alreadyBooked: boolean; canAcceptBookings: boolean }>(items: T[]) =>
  items.filter((s) => !s.alreadyBooked && s.canAcceptBookings);
