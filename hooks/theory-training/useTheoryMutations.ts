import { useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useActiveBranch } from "@/components/branches/active-branch-provider";
import type { ApiError } from "@/lib/api/client";
import { getApiErrorCode } from "@/lib/api/error-messages";
import {
  completeSession,
  correctAttendance,
  correctOutcome,
  recordAttendance,
  recordBulkAttendance,
  recordOutcome,
  scanCheckIn,
  startSession,
  walkIn,
  cancelParticipant,
  enrolParticipant,
  enrolParticipants,
  rescheduleParticipant,
  assignTrainer,
  cancelTheorySession,
  createTheorySession,
  updateTheorySession,
} from "@/lib/api/theory-training";
import { queryKeys } from "@/shared/constants/query-keys";
import { isSessionDetail } from "@/lib/theory-training";
import type {
  AttendanceInput,
  BulkAttendanceInput,
  CompleteInput,
  CorrectAttendanceInput,
  CorrectOutcomeInput,
  OutcomeInput,
  ScanCheckInResult,
  WalkInInput,
  BulkEnrolInput,
  EnrolInput,
  RescheduleInput,
  AssignTrainerInput,
  SessionInput,
  SessionPatch,
  TheorySessionDetail,
} from "@/types/theory-training";

// The session changed underneath: reload it and the lists.
const STALE_CODES = new Set([
  "THEORY_SESSION_NOT_FOUND",
  "SESSION_NOT_SCHEDULED",
  "TRAINER_ASSIGNMENT_LOCKED",
  "BRANCH_CLOSED",
  // Bookings: the roster or the application changed meanwhile.
  "SESSION_OVERDUE",
  "DUPLICATE_ENROLMENT",
  "APPLICATION_NOT_OPEN",
  "THEORY_TRAINING_ALREADY_COMPLETED",
  "THEORY_TRAINING_NOT_APPLICABLE",
  "BULK_ENROLMENT_FAILED",
  "THEORY_PARTICIPANT_NOT_FOUND",
  // Running the session: someone else changed it meanwhile.
  "SESSION_NOT_IN_PROGRESS",
  "SESSION_ALREADY_COMPLETED",
  "PENDING_ATTENDANCE",
  "PARTICIPANT_NOT_PENDING",
  "PARTICIPANT_NOT_ATTENDED",
  "OUTCOME_ALREADY_RECORDED",
  "BULK_ATTENDANCE_FAILED",
  "ATTENDANCE_UNCHANGED",
  "ASSIGNED_TRAINER_ONLY",
  "TRAINER_REQUIRED",
]);

/**
 * Store the returned detail, then refresh everything about theory training
 * and applications (stage summaries, theory history, available sessions).
 */
const applySession = (queryClient: QueryClient, detail: TheorySessionDetail) => {
  queryClient.setQueryData(queryKeys.theory.session(detail.id), detail);
  void queryClient.invalidateQueries({
    queryKey: queryKeys.theory.all,
    predicate: (q) => !(q.queryKey[1] === "session" && q.queryKey[2] === detail.id),
  });
  return queryClient.invalidateQueries({ queryKey: queryKeys.applications.all });
};

const useSessionMutation = <TVariables>(
  mutationFn: (variables: TVariables) => Promise<TheorySessionDetail>,
) => {
  const queryClient = useQueryClient();
  return useMutation<TheorySessionDetail, ApiError, TVariables>({
    mutationFn,
    onSuccess: (detail) => applySession(queryClient, detail),
    onError: (error) => {
      if (STALE_CODES.has(getApiErrorCode(error) ?? "")) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.theory.all });
      }
    },
  });
};

/** Creates a session in the tab's working branch. */
/** Creates in the working branch, or in `forBranchId` (e.g. an application's branch). */
export const useCreateTheorySession = (forBranchId?: string) => {
  const { branchId } = useActiveBranch();
  const target = forBranchId ?? branchId;
  return useSessionMutation((input: SessionInput) => createTheorySession(target as string, input));
};

export const useUpdateTheorySession = (id: string) =>
  useSessionMutation((patch: SessionPatch) => updateTheorySession(id, patch));

export const useCancelTheorySession = (id: string) =>
  useSessionMutation((reason: string) => cancelTheorySession(id, reason));

export const useAssignTrainer = (id: string) =>
  useSessionMutation((input: AssignTrainerInput) => assignTrainer(id, input));

// ── Bookings ───────────────────────────────────────────────────────────────

export const useEnrolParticipant = (sessionId: string) =>
  useSessionMutation((input: EnrolInput) => enrolParticipant(sessionId, input));

/** All-or-nothing. */
export const useEnrolParticipants = (sessionId: string) =>
  useSessionMutation((input: BulkEnrolInput) => enrolParticipants(sessionId, input));

/** Books an application into a session chosen at call time (follow-ups). */
export const useEnrolInto = () =>
  useSessionMutation(({ sessionId, ...input }: EnrolInput & { sessionId: string }) =>
    enrolParticipant(sessionId, input),
  );

/** Returns the target session's detail. */
export const useRescheduleParticipant = () =>
  useSessionMutation(({ participantId, ...input }: RescheduleInput & { participantId: string }) =>
    rescheduleParticipant(participantId, input),
  );

/** The response may not be a session detail: refetch in that case. */
export const useCancelParticipant = () => {
  const queryClient = useQueryClient();
  return useMutation<unknown, ApiError, { participantId: string; reason: string }>({
    mutationFn: ({ participantId, reason }) => cancelParticipant(participantId, reason),
    onSuccess: (response) => {
      if (isSessionDetail(response)) return applySession(queryClient, response);
      void queryClient.invalidateQueries({ queryKey: queryKeys.theory.all });
      return queryClient.invalidateQueries({ queryKey: queryKeys.applications.all });
    },
    onError: (error) => {
      if (STALE_CODES.has(getApiErrorCode(error) ?? "")) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.theory.all });
      }
    },
  });
};

// ── Running a session ──────────────────────────────────────────────────────

export const useStartSession = (id: string) => useSessionMutation(() => startSession(id));

/** 409 PENDING_ATTENDANCE unless `markRemainingAbsent`. */
export const useCompleteSession = (id: string) =>
  useSessionMutation((input: CompleteInput) => completeSession(id, input));

/**
 * Writes whose response isn't specified (attendance, outcomes, walk-ins):
 * store it when it's the session detail, otherwise reload the session.
 */
const useSessionWrite = <TVariables>(sessionId: string, fn: (variables: TVariables) => Promise<unknown>) => {
  const queryClient = useQueryClient();
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.theory.all });
    return queryClient.invalidateQueries({ queryKey: queryKeys.applications.all });
  };
  return useMutation<unknown, ApiError, TVariables>({
    mutationFn: fn,
    onSuccess: (response) =>
      isSessionDetail(response) && response.id === sessionId ? applySession(queryClient, response) : refresh(),
    onError: (error) => {
      if (STALE_CODES.has(getApiErrorCode(error) ?? "")) void refresh();
    },
  });
};

export const useWalkIn = (sessionId: string) =>
  useSessionWrite(sessionId, (input: WalkInInput) => walkIn(sessionId, input));

export const useRecordAttendance = (sessionId: string) =>
  useSessionWrite(sessionId, ({ participantId, ...input }: AttendanceInput & { participantId: string }) =>
    recordAttendance(participantId, input),
  );

/** All-or-nothing. */
export const useRecordBulkAttendance = (sessionId: string) =>
  useSessionWrite(sessionId, (input: BulkAttendanceInput) => recordBulkAttendance(sessionId, input));

export const useRecordOutcome = (sessionId: string) =>
  useSessionWrite(sessionId, ({ participantId, ...input }: OutcomeInput & { participantId: string }) =>
    recordOutcome(participantId, input),
  );

export const useCorrectAttendance = (sessionId: string) =>
  useSessionWrite(sessionId, ({ participantId, ...input }: CorrectAttendanceInput & { participantId: string }) =>
    correctAttendance(participantId, input),
  );

export const useCorrectOutcome = (sessionId: string) =>
  useSessionWrite(sessionId, ({ participantId, ...input }: CorrectOutcomeInput & { participantId: string }) =>
    correctOutcome(participantId, input),
  );

/** QR check-in. Only a new attendance changes anything, so only then reload. */
export const useScanCheckIn = (sessionId: string) => {
  const queryClient = useQueryClient();
  return useMutation<ScanCheckInResult, ApiError, string>({
    mutationFn: (code) => scanCheckIn(sessionId, code),
    onSuccess: (result) => {
      if (result.result === "ATTENDED") {
        void queryClient.invalidateQueries({ queryKey: queryKeys.theory.all });
        void queryClient.invalidateQueries({ queryKey: queryKeys.applications.all });
      }
    },
    onError: (error) => {
      if (STALE_CODES.has(getApiErrorCode(error) ?? "")) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.theory.session(sessionId) });
      }
    },
  });
};
