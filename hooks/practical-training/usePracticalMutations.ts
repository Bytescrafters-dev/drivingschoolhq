import { useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useActiveBranch } from "@/components/branches/active-branch-provider";
import type { ApiError } from "@/lib/api/client";
import { getApiErrorCode } from "@/lib/api/error-messages";
import {
  acceptPracticalSession,
  cancelPracticalParticipant,
  cancelPracticalSession,
  completePracticalSession,
  correctDrivingTurn,
  correctPracticalAttendance,
  correctPracticalOutcome,
  createPracticalSession,
  declinePracticalSession,
  endDrivingTurn,
  enrolPracticalParticipant,
  enrolPracticalParticipants,
  practicalWalkIn,
  recordNoDriving,
  recordPracticalAttendance,
  recordPracticalOutcome,
  reopenPracticalClass,
  reschedulePracticalParticipant,
  scanPracticalCode,
  schedulePracticalClass,
  setSessionInstructor,
  setSessionVehicle,
  startDrivingTurn,
  startPracticalSession,
  updatePracticalSession,
  withdrawPracticalAcceptance,
} from "@/lib/api/practical-training";
import { queryKeys } from "@/shared/constants/query-keys";
import type {
  AcceptInput,
  CompletePracticalInput,
  CorrectTurnInput,
  PracticalBulkAttendanceInput,
  PracticalBulkEnrolInput,
  PracticalCorrectAttendanceInput,
  PracticalCorrectOutcomeInput,
  PracticalEnrolInput,
  PracticalOutcomeInput,
  PracticalRescheduleInput,
  PracticalScanResult,
  PracticalSessionDetail,
  PracticalSessionInput,
  PracticalSessionPatch,
  PracticalWalkInInput,
  SchedulePracticalInput,
  SetInstructorInput,
  SetVehicleInput,
  StartPracticalInput,
  StartTurnInput,
  TurnDownInput,
} from "@/types/practical-training";

/** The session or the application changed meanwhile: reload. */
export const PRACTICAL_STALE_CODES = new Set([
  "PRACTICAL_SESSION_NOT_FOUND",
  "PRACTICAL_PARTICIPANT_NOT_FOUND",
  "DRIVING_TURN_NOT_FOUND",
  "SESSION_NOT_SCHEDULED",
  "SESSION_NOT_IN_PROGRESS",
  "SESSION_OVERDUE",
  "SESSION_START_PASSED",
  "SESSION_NOT_BOOKABLE",
  "SESSION_REVISION_CONFLICT",
  "SESSION_CLASS_LOCKED",
  "ASSIGNMENT_ALREADY_ANSWERED",
  "ASSIGNMENT_NOT_ACCEPTED",
  "ASSIGNED_INSTRUCTOR_ONLY",
  "DUPLICATE_ENROLMENT",
  "BULK_ENROLMENT_FAILED",
  "APPLICATION_NOT_OPEN",
  "APPLICATION_CLASS_NOT_ACTIVE",
  "PRACTICAL_TRAINING_ALREADY_COMPLETED",
  "PRACTICAL_TRAINING_NOT_COMPLETED",
  "PRACTICAL_TRAINING_NOT_APPLICABLE",
  "BOOKING_OF_EARLIER_CYCLE",
  "OUTCOME_ALREADY_RECORDED",
  "OUTCOME_PENDING",
  "PARTICIPANT_NOT_PENDING",
  "PARTICIPANT_HAS_DRIVEN",
  "DRIVING_TURN_IN_PROGRESS",
  "PENDING_ATTENDANCE",
  "NO_DRIVING_REASON_REQUIRED",
  "VEHICLE_IN_TRAINING",
  "VEHICLE_RESERVED_FOR_TRAINING",
  "BRANCH_CLOSED",
]);

const refreshAll = (queryClient: QueryClient) => {
  void queryClient.invalidateQueries({ queryKey: queryKeys.practical.all });
  return queryClient.invalidateQueries({ queryKey: queryKeys.applications.all });
};

/**
 * Store the returned detail, then refresh the rest of practical training
 * (lists, my sessions, follow-ups, readiness) and the applications (stages,
 * practical overview). `vehicles`: also the vehicle (odometer, status).
 */
const applySession = (queryClient: QueryClient, detail: PracticalSessionDetail, vehicles = false) => {
  queryClient.setQueryData(queryKeys.practical.session(detail.id), detail);
  void queryClient.invalidateQueries({
    queryKey: queryKeys.practical.all,
    predicate: (q) => !(q.queryKey[1] === "session" && q.queryKey[2] === detail.id),
  });
  if (vehicles) void queryClient.invalidateQueries({ queryKey: queryKeys.vehicles.all });
  return queryClient.invalidateQueries({ queryKey: queryKeys.applications.all });
};

const onStale = (queryClient: QueryClient) => (error: ApiError) => {
  if (PRACTICAL_STALE_CODES.has(getApiErrorCode(error) ?? "")) void refreshAll(queryClient);
};

const useSessionCommand = <TVariables>(
  mutationFn: (variables: TVariables) => Promise<PracticalSessionDetail>,
  { vehicles = false }: { vehicles?: boolean } = {},
) => {
  const queryClient = useQueryClient();
  return useMutation<PracticalSessionDetail, ApiError, TVariables>({
    mutationFn,
    onSuccess: (detail) => applySession(queryClient, detail, vehicles),
    onError: onStale(queryClient),
  });
};

// ── Sessions ───────────────────────────────────────────────────────────────

/** Creates in the working branch. */
export const useCreatePracticalSession = () => {
  const { branchId } = useActiveBranch();
  return useSessionCommand((input: PracticalSessionInput) => createPracticalSession(branchId as string, input));
};

export const useUpdatePracticalSession = (id: string) =>
  useSessionCommand((patch: PracticalSessionPatch) => updatePracticalSession(id, patch));

export const useSetSessionVehicle = (id: string) =>
  useSessionCommand((input: SetVehicleInput) => setSessionVehicle(id, input));

export const useSetSessionInstructor = (id: string) =>
  useSessionCommand((input: SetInstructorInput) => setSessionInstructor(id, input));

export const useCancelPracticalSession = (id: string) =>
  useSessionCommand((reason: string) => cancelPracticalSession(id, reason));

// ── Instructor answer ──────────────────────────────────────────────────────

export const useAcceptPracticalSession = (id: string) =>
  useSessionCommand((input: AcceptInput) => acceptPracticalSession(id, input));

export const useDeclinePracticalSession = (id: string) =>
  useSessionCommand((input: TurnDownInput) => declinePracticalSession(id, input));

export const useWithdrawPracticalAcceptance = (id: string) =>
  useSessionCommand((input: TurnDownInput) => withdrawPracticalAcceptance(id, input));

// ── Bookings ───────────────────────────────────────────────────────────────

export const useEnrolPracticalParticipant = (sessionId: string) =>
  useSessionCommand((input: PracticalEnrolInput) => enrolPracticalParticipant(sessionId, input));

/** All-or-nothing. */
export const useEnrolPracticalParticipants = (sessionId: string) =>
  useSessionCommand((input: PracticalBulkEnrolInput) => enrolPracticalParticipants(sessionId, input));

export const useCancelPracticalParticipant = (sessionId: string) =>
  useSessionCommand(({ participantId, reason }: { participantId: string; reason: string }) =>
    cancelPracticalParticipant(sessionId, participantId, reason),
  );

/** Returns the target session's detail. */
export const useReschedulePracticalParticipant = (sessionId: string) =>
  useSessionCommand(({ participantId, ...input }: PracticalRescheduleInput & { participantId: string }) =>
    reschedulePracticalParticipant(sessionId, participantId, input),
  );

// ── Running a session ──────────────────────────────────────────────────────

export const useStartPracticalSession = (id: string) =>
  useSessionCommand((input: StartPracticalInput) => startPracticalSession(id, input), { vehicles: true });

export const useCompletePracticalSession = (id: string) =>
  useSessionCommand((input: CompletePracticalInput) => completePracticalSession(id, input), { vehicles: true });

export const usePracticalWalkIn = (sessionId: string) =>
  useSessionCommand((input: PracticalWalkInInput) => practicalWalkIn(sessionId, input));

/** All-or-nothing. */
export const useRecordPracticalAttendance = (sessionId: string) =>
  useSessionCommand((input: PracticalBulkAttendanceInput) => recordPracticalAttendance(sessionId, input));

export const useRecordNoDriving = (sessionId: string) =>
  useSessionCommand(({ participantId, reason }: { participantId: string; reason: string }) =>
    recordNoDriving(sessionId, participantId, reason),
  );

/** Safe to retry with the same `requestId`. */
export const useStartDrivingTurn = (sessionId: string) =>
  useSessionCommand(({ participantId, ...input }: StartTurnInput & { participantId: string }) =>
    startDrivingTurn(sessionId, participantId, input),
  );

export const useEndDrivingTurn = (sessionId: string) =>
  useSessionCommand(({ participantId, turnId, notes }: { participantId: string; turnId: string; notes?: string }) =>
    endDrivingTurn(sessionId, participantId, turnId, notes),
  );

export const useRecordPracticalOutcome = (sessionId: string) =>
  useSessionCommand(({ participantId, ...input }: PracticalOutcomeInput & { participantId: string }) =>
    recordPracticalOutcome(sessionId, participantId, input),
  );

/** Identifies only, unless `checkIn`; a check-in reloads the session. */
export const usePracticalScan = (sessionId: string) => {
  const queryClient = useQueryClient();
  return useMutation<PracticalScanResult, ApiError, { code: string; checkIn: boolean }>({
    mutationFn: ({ code, checkIn }) => scanPracticalCode(sessionId, code, checkIn),
    onSuccess: (result) => {
      if (result.result === "CHECKED_IN") void refreshAll(queryClient);
    },
    onError: onStale(queryClient),
  });
};

// ── Corrections ────────────────────────────────────────────────────────────

export const useCorrectPracticalAttendance = (sessionId: string) =>
  useSessionCommand(({ participantId, ...input }: PracticalCorrectAttendanceInput & { participantId: string }) =>
    correctPracticalAttendance(sessionId, participantId, input),
  );

export const useCorrectPracticalOutcome = (sessionId: string) =>
  useSessionCommand(({ participantId, ...input }: PracticalCorrectOutcomeInput & { participantId: string }) =>
    correctPracticalOutcome(sessionId, participantId, input),
  );

export const useCorrectDrivingTurn = (sessionId: string) =>
  useSessionCommand(
    ({ participantId, turnId, ...input }: CorrectTurnInput & { participantId: string; turnId: string }) =>
      correctDrivingTurn(sessionId, participantId, turnId, input),
  );

// ── Application stage ──────────────────────────────────────────────────────

const useStageCommand = <TVariables>(fn: (variables: TVariables) => Promise<unknown>) => {
  const queryClient = useQueryClient();
  return useMutation<unknown, ApiError, TVariables>({
    mutationFn: fn,
    onSuccess: () => refreshAll(queryClient),
    onError: onStale(queryClient),
  });
};

export const useSchedulePracticalClass = (applicationId: string, classId: string) =>
  useStageCommand((input: SchedulePracticalInput) => schedulePracticalClass(applicationId, classId, input));

/** Starts a new cycle (PRACTICAL_TRAINING_CORRECT; reason required). */
export const useReopenPracticalClass = (applicationId: string, classId: string) =>
  useStageCommand((reason: string) => reopenPracticalClass(applicationId, classId, reason));
