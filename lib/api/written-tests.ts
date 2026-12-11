import { apiFetch } from "@/lib/api/client";
import type {
  AttendanceInput,
  CorrectAppointmentInput,
  CorrectResultInput,
  ExamReadiness,
  FeeInput,
  HistoricalInput,
  RescheduleInput,
  ResultInput,
  ScheduleInput,
  WrittenTestAttempt,
  WrittenTestCommandResult,
  WrittenTestFilters,
  WrittenTestOverview,
  WrittenTestPage,
} from "@/types/written-test";

const json = (body: unknown) => JSON.stringify(body);
const BASE = "tenant/written-tests";
const appPath = (applicationId: string, suffix = "") =>
  `tenant/licence-applications/${encodeURIComponent(applicationId)}/written-tests${suffix}`;
const attemptPath = (attemptId: string, suffix = "") => `${BASE}/${encodeURIComponent(attemptId)}${suffix}`;
const post = <T>(path: string, body: unknown) => apiFetch<T>(path, { method: "POST", body: json(body) });

/** Query string for the branch list (defaults omitted). */
export const writtenTestListQuery = (f: WrittenTestFilters): string => {
  const params = new URLSearchParams();
  if (f.queue !== "ALL") params.set("queue", f.queue);
  const search = f.search.trim();
  if (search) params.set("search", search.slice(0, 100));
  if (f.from) params.set("from", f.from);
  if (f.to) params.set("to", f.to);
  params.set("page", String(f.page));
  params.set("pageSize", String(f.pageSize));
  return params.toString();
};

// ── Branch list ────────────────────────────────────────────────────────────

export const fetchWrittenTests = (branchId: string, filters: WrittenTestFilters) =>
  apiFetch<WrittenTestPage>(`${BASE}?${writtenTestListQuery(filters)}`, { branchId });

// ── Application ────────────────────────────────────────────────────────────

export const fetchApplicationWrittenTests = (applicationId: string, page: number, pageSize: number) =>
  apiFetch<WrittenTestOverview>(
    appPath(applicationId, `?${new URLSearchParams({ page: String(page), pageSize: String(pageSize) })}`),
  );

/** Blockers and warnings for a proposed exam date (WRITTEN_TEST_MANAGE). */
export const fetchExamReadiness = (applicationId: string, date: string) =>
  apiFetch<ExamReadiness>(appPath(applicationId, `/readiness?${new URLSearchParams({ date })}`));

export const scheduleWrittenTest = (applicationId: string, input: ScheduleInput) =>
  post<WrittenTestCommandResult>(appPath(applicationId), input);

/** A past exam (managers). */
export const recordHistoricalWrittenTest = (applicationId: string, input: HistoricalInput) =>
  post<WrittenTestCommandResult>(appPath(applicationId, "/historical-record"), input);

// ── One appointment ────────────────────────────────────────────────────────

export const fetchWrittenTestAttempt = (attemptId: string) =>
  apiFetch<WrittenTestAttempt>(attemptPath(attemptId));

export const rescheduleWrittenTest = (attemptId: string, input: RescheduleInput) =>
  post<WrittenTestCommandResult>(attemptPath(attemptId, "/reschedule"), input);

export const cancelWrittenTest = (attemptId: string, reason: string) =>
  post<WrittenTestCommandResult>(attemptPath(attemptId, "/cancel"), { reason });

export const correctWrittenTestAppointment = (attemptId: string, input: CorrectAppointmentInput) =>
  post<WrittenTestCommandResult>(attemptPath(attemptId, "/correct-appointment"), input);

export const recordWrittenTestAttendance = (attemptId: string, input: AttendanceInput) =>
  post<WrittenTestCommandResult>(attemptPath(attemptId, "/record-attendance"), input);

export const recordWrittenTestResult = (attemptId: string, input: ResultInput) =>
  post<WrittenTestCommandResult>(attemptPath(attemptId, "/record-result"), input);

export const addReExaminationFee = (attemptId: string, input: FeeInput) =>
  post<WrittenTestCommandResult>(attemptPath(attemptId, "/re-examination-fee"), input);

export const correctWrittenTestResult = (attemptId: string, input: CorrectResultInput) =>
  post<WrittenTestCommandResult>(attemptPath(attemptId, "/correct-result"), input);
