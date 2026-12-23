import { apiFetch } from "@/lib/api/client";
import type {
  AcceptInput,
  ApplicationPractical,
  AvailablePracticalSessions,
  CompletePracticalInput,
  CorrectTurnInput,
  EligibleInstructor,
  EligibleVehicle,
  PracticalBulkAttendanceInput,
  PracticalBulkEnrolInput,
  PracticalCorrectAttendanceInput,
  PracticalCorrectOutcomeInput,
  PracticalEligibleApplication,
  PracticalEnrolInput,
  PracticalFollowUps,
  PracticalHistoryPage,
  PracticalMyScope,
  PracticalOutcomeInput,
  PracticalRescheduleInput,
  PracticalScanResult,
  PracticalSessionDetail,
  PracticalSessionFilters,
  PracticalSessionInput,
  PracticalSessionPage,
  PracticalSessionPatch,
  PracticalWalkInInput,
  ResourceQuery,
  RosterReadiness,
  SchedulePracticalInput,
  SetInstructorInput,
  SetVehicleInput,
  StartPracticalInput,
  StartTurnInput,
  TurnDownInput,
} from "@/types/practical-training";
import type { PaginatedResponse } from "@/types/pagination";

// The list, create, eligible vehicles/instructors and follow-ups use the
// working branch (X-Branch-Id); routes by session id use the session's own.

const json = (body: unknown) => JSON.stringify(body);
const BASE = "tenant/practical-training";
const enc = encodeURIComponent;
const sessionPath = (id: string, suffix = "") => `${BASE}/sessions/${enc(id)}${suffix}`;
const participantPath = (sessionId: string, pid: string, suffix = "") =>
  sessionPath(sessionId, `/participants/${enc(pid)}${suffix}`);
const post = <T>(path: string, body: unknown) => apiFetch<T>(path, { method: "POST", body: json(body) });

// ── Sessions ───────────────────────────────────────────────────────────────

/** `from`/`to` are local dates: the whole of `to` is included. */
export const practicalSessionQuery = (f: PracticalSessionFilters) => {
  const params = new URLSearchParams({ page: String(f.page), pageSize: String(f.pageSize) });
  if (f.from) params.set("from", new Date(`${f.from}T00:00:00`).toISOString());
  if (f.to) params.set("to", new Date(`${f.to}T23:59:59.999`).toISOString());
  if (f.status) params.set("status", f.status);
  if (f.vehicleClassCode) params.set("vehicleClassCode", f.vehicleClassCode);
  if (f.vehicleId) params.set("vehicleId", f.vehicleId);
  if (f.instructorProfileId) params.set("instructorProfileId", f.instructorProfileId);
  if (f.assignment) params.set("assignment", f.assignment);
  if (f.overdue) params.set("overdue", "true");
  if (f.bookable) params.set("bookable", "true");
  return params.toString();
};

export const fetchPracticalSessions = (branchId: string, filters: PracticalSessionFilters) =>
  apiFetch<PracticalSessionPage>(`${BASE}/sessions?${practicalSessionQuery(filters)}`, { branchId });

export const fetchPracticalSession = (id: string) => apiFetch<PracticalSessionDetail>(sessionPath(id));

export const createPracticalSession = (branchId: string, input: PracticalSessionInput) =>
  apiFetch<PracticalSessionDetail>(`${BASE}/sessions`, { method: "POST", body: json(input), branchId });

export const updatePracticalSession = (id: string, patch: PracticalSessionPatch) =>
  apiFetch<PracticalSessionDetail>(sessionPath(id), { method: "PATCH", body: json(patch) });

export const setSessionVehicle = (id: string, input: SetVehicleInput) =>
  apiFetch<PracticalSessionDetail>(sessionPath(id, "/vehicle"), { method: "PUT", body: json(input) });

export const setSessionInstructor = (id: string, input: SetInstructorInput) =>
  apiFetch<PracticalSessionDetail>(sessionPath(id, "/instructor"), { method: "PUT", body: json(input) });

/** Its bookings are cancelled with it. */
export const cancelPracticalSession = (id: string, reason: string) =>
  post<PracticalSessionDetail>(sessionPath(id, "/cancel"), { reason });

const resourceQuery = (q: ResourceQuery) => {
  const params = new URLSearchParams({ vehicleClassCode: q.vehicleClassCode, startAt: q.startAt, endAt: q.endAt });
  if (q.sessionId) params.set("sessionId", q.sessionId);
  return params.toString();
};

/** Every candidate, with `eligible` and `blocker`. */
export const fetchEligibleVehicles = (branchId: string, q: ResourceQuery) =>
  apiFetch<{ items: EligibleVehicle[] }>(`${BASE}/eligible-vehicles?${resourceQuery(q)}`, { branchId });

/** Every candidate, with `eligible`, `blocker` and overlap `warnings`. */
export const fetchEligibleInstructors = (branchId: string, q: ResourceQuery) =>
  apiFetch<{ items: EligibleInstructor[] }>(`${BASE}/eligible-instructors?${resourceQuery(q)}`, { branchId });

export const fetchPracticalFollowUps = (branchId: string) =>
  apiFetch<PracticalFollowUps>(`${BASE}/follow-ups`, { branchId });

// ── Instructor ─────────────────────────────────────────────────────────────

/** Sessions currently assigned to the signed-in user (any branch). */
export const fetchMyPracticalSessions = (scope: PracticalMyScope, page: number, pageSize: number) =>
  apiFetch<PracticalSessionPage>(
    `${BASE}/my-sessions?${new URLSearchParams({ scope, page: String(page), pageSize: String(pageSize) })}`,
  );

export const acceptPracticalSession = (id: string, input: AcceptInput) =>
  post<PracticalSessionDetail>(sessionPath(id, "/accept"), input);

export const declinePracticalSession = (id: string, input: TurnDownInput) =>
  post<PracticalSessionDetail>(sessionPath(id, "/decline"), input);

export const withdrawPracticalAcceptance = (id: string, input: TurnDownInput) =>
  post<PracticalSessionDetail>(sessionPath(id, "/withdraw-acceptance"), input);

// ── Bookings ───────────────────────────────────────────────────────────────

export const fetchPracticalEligibleApplications = (sessionId: string, search: string, page = 1, pageSize = 20) => {
  const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
  const q = search.trim();
  if (q) params.set("search", q.slice(0, 100));
  return apiFetch<PaginatedResponse<PracticalEligibleApplication>>(
    sessionPath(sessionId, `/eligible-applications?${params}`),
  );
};

export const enrolPracticalParticipant = (sessionId: string, input: PracticalEnrolInput) =>
  post<PracticalSessionDetail>(sessionPath(sessionId, "/participants"), input);

/** All-or-nothing: 409 BULK_ENROLMENT_FAILED with `details.errors`. */
export const enrolPracticalParticipants = (sessionId: string, input: PracticalBulkEnrolInput) =>
  post<PracticalSessionDetail>(sessionPath(sessionId, "/participants/bulk"), input);

export const cancelPracticalParticipant = (sessionId: string, pid: string, reason: string) =>
  post<PracticalSessionDetail>(participantPath(sessionId, pid, "/cancel"), { reason });

/** Returns the target session's detail. */
export const reschedulePracticalParticipant = (sessionId: string, pid: string, input: PracticalRescheduleInput) =>
  post<PracticalSessionDetail>(participantPath(sessionId, pid, "/reschedule"), input);

// ── Running a session ──────────────────────────────────────────────────────

export const startPracticalSession = (id: string, input: StartPracticalInput) =>
  post<PracticalSessionDetail>(sessionPath(id, "/start"), input);

export const fetchRosterReadiness = (id: string) => apiFetch<RosterReadiness>(sessionPath(id, "/readiness"));

/** Identifies only, unless `checkIn`. */
export const scanPracticalCode = (id: string, code: string, checkIn: boolean) =>
  post<PracticalScanResult>(sessionPath(id, "/scan"), { code, ...(checkIn ? { checkIn: true } : {}) });

export const practicalWalkIn = (id: string, input: PracticalWalkInInput) =>
  post<PracticalSessionDetail>(sessionPath(id, "/walk-in"), input);

export const recordPracticalAttendance = (id: string, input: PracticalBulkAttendanceInput) =>
  post<PracticalSessionDetail>(sessionPath(id, "/attendance/bulk"), input);

export const recordNoDriving = (sessionId: string, pid: string, reason: string) =>
  post<PracticalSessionDetail>(participantPath(sessionId, pid, "/no-driving"), { reason });

/** Safe to retry with the same `requestId`. */
export const startDrivingTurn = (sessionId: string, pid: string, input: StartTurnInput) =>
  post<PracticalSessionDetail>(participantPath(sessionId, pid, "/turns"), input);

export const endDrivingTurn = (sessionId: string, pid: string, turnId: string, notes?: string) =>
  post<PracticalSessionDetail>(
    participantPath(sessionId, pid, `/turns/${enc(turnId)}/end`),
    notes?.trim() ? { notes: notes.trim() } : {},
  );

export const recordPracticalOutcome = (sessionId: string, pid: string, input: PracticalOutcomeInput) =>
  post<PracticalSessionDetail>(participantPath(sessionId, pid, "/outcome"), input);

export const completePracticalSession = (id: string, input: CompletePracticalInput) =>
  post<PracticalSessionDetail>(sessionPath(id, "/complete"), input);

// ── Corrections ────────────────────────────────────────────────────────────

export const correctPracticalAttendance = (sessionId: string, pid: string, input: PracticalCorrectAttendanceInput) =>
  post<PracticalSessionDetail>(participantPath(sessionId, pid, "/correct-attendance"), input);

export const correctPracticalOutcome = (sessionId: string, pid: string, input: PracticalCorrectOutcomeInput) =>
  post<PracticalSessionDetail>(participantPath(sessionId, pid, "/correct-outcome"), input);

export const correctDrivingTurn = (sessionId: string, pid: string, turnId: string, input: CorrectTurnInput) =>
  post<PracticalSessionDetail>(participantPath(sessionId, pid, `/turns/${enc(turnId)}/correct`), input);

// ── Application stage ──────────────────────────────────────────────────────

const appPath = (applicationId: string, suffix = "") =>
  `tenant/licence-applications/${enc(applicationId)}${suffix}`;
const classPath = (applicationId: string, classId: string, suffix: string) =>
  appPath(applicationId, `/vehicle-classes/${enc(classId)}/practical-training${suffix}`);

export const fetchApplicationPractical = (applicationId: string) =>
  apiFetch<ApplicationPractical>(appPath(applicationId, "/practical-training"));

export const fetchPracticalClassHistory = (applicationId: string, classId: string, page: number, pageSize: number) =>
  apiFetch<PracticalHistoryPage>(
    classPath(applicationId, classId, `/history?${new URLSearchParams({ page: String(page), pageSize: String(pageSize) })}`),
  );

/** Open sessions of the application's branch for the class (the soonest 100 are considered). */
export const fetchPracticalAvailableSessions = (applicationId: string, classId: string) =>
  apiFetch<AvailablePracticalSessions>(classPath(applicationId, classId, "/available-sessions"));

/** Returns the application's practical overview. */
export const schedulePracticalClass = (applicationId: string, classId: string, input: SchedulePracticalInput) =>
  post<ApplicationPractical>(classPath(applicationId, classId, "/schedule"), input);

/** Completed classes only; returns the overview. */
export const reopenPracticalClass = (applicationId: string, classId: string, reason: string) =>
  post<ApplicationPractical>(classPath(applicationId, classId, "/reopen"), { reason });
