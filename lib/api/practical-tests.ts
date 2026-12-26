import { apiFetch } from "@/lib/api/client";
import type {
  BulkDetailsInput,
  CandidateCard,
  CorrectTestInput,
  FollowUpMode,
  FollowUpPage,
  LookupInput,
  PracticalTestAttemptDetail,
  PracticalTestCommandResult,
  PracticalTestDayPage,
  PracticalTestFilters,
  PracticalTestOverview,
  PracticalTestReadiness,
  RaiseReviewInput,
  RecordResultInput,
  RescheduleTestInput,
  ScheduleTestsInput,
  SelectVehicleInput,
  TestFeeInput,
  UpdateDetailsInput,
} from "@/types/practical-test";

const json = (body: unknown) => JSON.stringify(body);
const BASE = "tenant/practical-tests";
const enc = encodeURIComponent;
const appPath = (applicationId: string, suffix = "") =>
  `tenant/licence-applications/${enc(applicationId)}/practical-tests${suffix}`;
const attemptPath = (attemptId: string, suffix = "") => `${BASE}/${enc(attemptId)}${suffix}`;
const post = <T>(path: string, body: unknown, branchId?: string) =>
  apiFetch<T>(path, { method: "POST", body: json(body), ...(branchId ? { branchId } : {}) });
type Result = PracticalTestCommandResult;

// ── Application ────────────────────────────────────────────────────────────

export const fetchApplicationPracticalTests = (applicationId: string, page: number, pageSize: number) =>
  apiFetch<PracticalTestOverview>(appPath(applicationId, `?${new URLSearchParams({ page: String(page), pageSize: String(pageSize) })}`));

/** Per-class readiness on a proposed date (never "eligible"). */
export const fetchPracticalTestReadiness = (applicationId: string, date: string) =>
  apiFetch<PracticalTestReadiness>(appPath(applicationId, `/readiness?${new URLSearchParams({ date })}`));

/** The trial-day card from a list row. */
export const fetchTrialDay = (applicationId: string, date: string) =>
  apiFetch<CandidateCard>(appPath(applicationId, `/trial-day?${new URLSearchParams({ date })}`));

/** 1–10 classes, all or nothing; safe to retry with the same `requestId`. */
export const schedulePracticalTests = (applicationId: string, input: ScheduleTestsInput) =>
  post<Result>(appPath(applicationId, "/schedule"), input);

// ── Workspace (working branch) ─────────────────────────────────────────────

/** One day, or a range when both `from` and `to` are set. Defaults are omitted. */
export const practicalTestDayQuery = (f: PracticalTestFilters): string => {
  const params = new URLSearchParams();
  if (f.from && f.to) {
    params.set("from", f.from);
    params.set("to", f.to);
  } else {
    params.set("date", f.date);
  }
  if (f.status) params.set("status", f.status);
  if (f.vehicleClassCode) params.set("vehicleClassCode", f.vehicleClassCode);
  const location = f.location.trim();
  if (location) params.set("location", location.slice(0, 100));
  const search = f.search.trim();
  if (search) params.set("search", search.slice(0, 100));
  params.set("page", String(f.page));
  params.set("pageSize", String(f.pageSize));
  return params.toString();
};

export const fetchPracticalTestDay = (branchId: string, filters: PracticalTestFilters) =>
  apiFetch<PracticalTestDayPage>(`${BASE}?${practicalTestDayQuery(filters)}`, { branchId });

export const fetchPracticalTestFollowUps = (branchId: string, mode: FollowUpMode, page: number, pageSize: number) =>
  apiFetch<FollowUpPage>(
    `${BASE}/follow-ups?${new URLSearchParams({ mode, page: String(page), pageSize: String(pageSize) })}`,
    { branchId },
  );

/** Read-only; a generic 404 when not found or in another branch. */
export const lookupPracticalTestCandidate = (branchId: string, input: LookupInput) =>
  post<CandidateCard>(`${BASE}/lookup`, input, branchId);

/** All of one applicant's attempts (one application per call). */
export const checkInPracticalTests = (attemptIds: string[]) => post<Result>(`${BASE}/check-in`, { attemptIds });

/** The same details on 1–100 attempts of the working branch. */
export const updatePracticalTestDetailsMany = (branchId: string, input: BulkDetailsInput) =>
  post<{ attemptIds: string[] }>(`${BASE}/details`, input, branchId);

// ── One attempt ────────────────────────────────────────────────────────────

export const fetchPracticalTestAttempt = (attemptId: string) =>
  apiFetch<PracticalTestAttemptDetail>(attemptPath(attemptId));

export const reschedulePracticalTest = (attemptId: string, input: RescheduleTestInput) =>
  post<Result>(attemptPath(attemptId, "/reschedule"), input);

export const cancelPracticalTest = (attemptId: string, reason: string) =>
  post<Result>(attemptPath(attemptId, "/cancel"), { reason });

export const updatePracticalTestDetails = (attemptId: string, input: UpdateDetailsInput) =>
  post<Result>(attemptPath(attemptId, "/details"), input);

export const selectPracticalTestVehicle = (attemptId: string, input: SelectVehicleInput) =>
  apiFetch<Result>(attemptPath(attemptId, "/vehicle"), { method: "PUT", body: json(input) });

export const checkInPracticalTest = (attemptId: string) => post<Result>(attemptPath(attemptId, "/check-in"), {});

export const markPracticalTestAbsent = (attemptId: string, notes?: string) =>
  post<Result>(attemptPath(attemptId, "/mark-absent"), notes?.trim() ? { notes: notes.trim() } : {});

export const markPracticalTestConducted = (attemptId: string, actualTestDate: string) =>
  post<Result>(attemptPath(attemptId, "/mark-conducted"), { actualTestDate });

export const markPracticalTestNotConducted = (attemptId: string, reason: string) =>
  post<Result>(attemptPath(attemptId, "/mark-not-conducted"), { reason });

export const recordPracticalTestResult = (attemptId: string, input: RecordResultInput) =>
  post<Result>(attemptPath(attemptId, "/result"), input);

export const addPracticalTestFee = (attemptId: string, input: TestFeeInput) =>
  post<Result>(attemptPath(attemptId, "/re-examination-fee"), input);

export const correctPracticalTest = (attemptId: string, input: CorrectTestInput) =>
  post<Result>(attemptPath(attemptId, "/correct"), input);

export const raisePracticalTestReview = (attemptId: string, input: RaiseReviewInput) =>
  post<Result>(attemptPath(attemptId, "/review"), input);

export const resolvePracticalTestReview = (attemptId: string, notes: string) =>
  post<Result>(attemptPath(attemptId, "/resolve-review"), { notes });
