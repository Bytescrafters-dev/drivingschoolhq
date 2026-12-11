import { apiFetch } from "@/lib/api/client";
import type {
  AttendanceInput,
  BulkAttendanceInput,
  CompleteInput,
  CorrectAttendanceInput,
  CorrectOutcomeInput,
  MySessionsScope,
  OutcomeInput,
  ScanCheckInResult,
  WalkInInput,
  ApplicationTheory,
  AvailableSessions,
  ScheduleTheoryInput,
  AssignTrainerInput,
  BulkEnrolInput,
  EligibleApplication,
  EnrolInput,
  FollowUps,
  RescheduleInput,
  SessionInput,
  SessionPatch,
  TheorySessionDetail,
  TheorySessionFilters,
  TheorySessionPage,
} from "@/types/theory-training";

// The list, create, eligible-trainers and follow-ups use the working branch
// (X-Branch-Id); routes by session id use the session's own branch.

const json = (body: unknown) => JSON.stringify(body);
const BASE = "tenant/theory-training";
const sessionPath = (id: string, suffix = "") => `${BASE}/sessions/${encodeURIComponent(id)}${suffix}`;

/** Query string for the sessions list (only set filters). */
export const sessionListQuery = (filters: TheorySessionFilters) => {
  const params = new URLSearchParams({ page: String(filters.page), pageSize: String(filters.pageSize) });
  if (filters.from) params.set("from", filters.from);
  if (filters.to) params.set("to", filters.to);
  if (filters.status) params.set("status", filters.status);
  if (filters.trainer) params.set("trainer", filters.trainer);
  if (filters.overdue) params.set("overdue", "true");
  if (filters.overCapacity) params.set("overCapacity", "true");
  return params.toString();
};

export const fetchTheorySessions = (branchId: string, filters: TheorySessionFilters) =>
  apiFetch<TheorySessionPage>(`${BASE}/sessions?${sessionListQuery(filters)}`, { branchId });

export const fetchTheorySession = (id: string) => apiFetch<TheorySessionDetail>(sessionPath(id));

/** Active staff allowed to train who can work in the branch. */
export const fetchEligibleTrainers = (branchId: string) =>
  apiFetch<{ items: { id: string; fullName: string }[] }>(`${BASE}/eligible-trainers`, { branchId });

export const createTheorySession = (branchId: string, input: SessionInput) =>
  apiFetch<TheorySessionDetail>(`${BASE}/sessions`, { method: "POST", body: json(input), branchId });

export const updateTheorySession = (id: string, patch: SessionPatch) =>
  apiFetch<TheorySessionDetail>(sessionPath(id), { method: "PATCH", body: json(patch) });

export const cancelTheorySession = (id: string, reason: string) =>
  apiFetch<TheorySessionDetail>(sessionPath(id, "/cancel"), { method: "POST", body: json({ reason }) });

export const assignTrainer = (id: string, input: AssignTrainerInput) =>
  apiFetch<TheorySessionDetail>(sessionPath(id, "/assign-trainer"), { method: "POST", body: json(input) });

// ── Bookings ───────────────────────────────────────────────────────────────

const participantPath = (pid: string, suffix: string) =>
  `${BASE}/participants/${encodeURIComponent(pid)}${suffix}`;

/** Open applications of the session's branch that can be booked into it. */
export const fetchEligibleApplications = (sessionId: string, search: string) => {
  const q = search.trim();
  return apiFetch<{ items: EligibleApplication[] }>(
    sessionPath(sessionId, `/eligible-applications${q ? `?${new URLSearchParams({ search: q.slice(0, 100) })}` : ""}`),
  );
};

export const enrolParticipant = (sessionId: string, input: EnrolInput) =>
  apiFetch<TheorySessionDetail>(sessionPath(sessionId, "/participants"), { method: "POST", body: json(input) });

/** All-or-nothing: 409 BULK_ENROLMENT_FAILED with `details.errors`. */
export const enrolParticipants = (sessionId: string, input: BulkEnrolInput) =>
  apiFetch<TheorySessionDetail>(sessionPath(sessionId, "/participants/bulk"), { method: "POST", body: json(input) });

/** Pending bookings only. The response shape isn't specified: a session detail when present. */
export const cancelParticipant = (pid: string, reason: string) =>
  apiFetch<TheorySessionDetail | Record<string, unknown> | null>(participantPath(pid, "/cancel"), {
    method: "POST",
    body: json({ reason }),
  });

/** Moves a pending booking (same branch); returns the target session's detail. */
export const rescheduleParticipant = (pid: string, input: RescheduleInput) =>
  apiFetch<TheorySessionDetail>(participantPath(pid, "/reschedule"), { method: "POST", body: json(input) });

export const fetchFollowUps = (branchId: string) => apiFetch<FollowUps>(`${BASE}/follow-ups`, { branchId });

// ── Application stage ──────────────────────────────────────────────────────

const appTheoryPath = (applicationId: string, suffix = "") =>
  `tenant/licence-applications/${encodeURIComponent(applicationId)}/theory-training${suffix}`;

export const fetchApplicationTheory = (applicationId: string, page: number, pageSize: number) =>
  apiFetch<ApplicationTheory>(
    appTheoryPath(applicationId, `?${new URLSearchParams({ page: String(page), pageSize: String(pageSize) })}`),
  );

export const fetchAvailableSessions = (applicationId: string) =>
  apiFetch<AvailableSessions>(appTheoryPath(applicationId, "/available-sessions"));

/** The response shape isn't specified; callers refetch. */
export const scheduleTheory = (applicationId: string, input: ScheduleTheoryInput) =>
  apiFetch<unknown>(appTheoryPath(applicationId, "/schedule"), { method: "POST", body: json(input) });

export const reopenTheory = (applicationId: string, reason: string) =>
  apiFetch<unknown>(appTheoryPath(applicationId, "/reopen"), { method: "POST", body: json({ reason }) });

// ── Running a session ──────────────────────────────────────────────────────

/** Sessions assigned to the signed-in user (any branch they work in). */
export const fetchMySessions = (scope: MySessionsScope, page: number, pageSize: number) =>
  apiFetch<TheorySessionPage>(
    `${BASE}/my-sessions?${new URLSearchParams({ scope, page: String(page), pageSize: String(pageSize) })}`,
  );

export const startSession = (id: string) =>
  apiFetch<TheorySessionDetail>(sessionPath(id, "/start"), { method: "POST", body: json({}) });

/** 409 PENDING_ATTENDANCE { count, participantIds } unless `markRemainingAbsent`. */
export const completeSession = (id: string, input: CompleteInput) =>
  apiFetch<TheorySessionDetail>(sessionPath(id, "/complete"), { method: "POST", body: json(input) });

/** The QR text as read. */
export const scanCheckIn = (id: string, code: string) =>
  apiFetch<ScanCheckInResult>(sessionPath(id, "/scan"), { method: "POST", body: json({ code }) });

export const walkIn = (id: string, input: WalkInInput) =>
  apiFetch<unknown>(sessionPath(id, "/walk-in"), { method: "POST", body: json(input) });

/** All-or-nothing. */
export const recordBulkAttendance = (id: string, input: BulkAttendanceInput) =>
  apiFetch<unknown>(sessionPath(id, "/attendance/bulk"), { method: "POST", body: json(input) });

export const recordAttendance = (pid: string, input: AttendanceInput) =>
  apiFetch<unknown>(participantPath(pid, "/attendance"), { method: "POST", body: json(input) });

export const recordOutcome = (pid: string, input: OutcomeInput) =>
  apiFetch<unknown>(participantPath(pid, "/outcome"), { method: "POST", body: json(input) });

export const correctAttendance = (pid: string, input: CorrectAttendanceInput) =>
  apiFetch<unknown>(participantPath(pid, "/correct-attendance"), { method: "POST", body: json(input) });

export const correctOutcome = (pid: string, input: CorrectOutcomeInput) =>
  apiFetch<unknown>(participantPath(pid, "/correct-outcome"), { method: "POST", body: json(input) });
