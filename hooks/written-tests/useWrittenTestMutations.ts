"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { ApiError } from "@/lib/api/client";
import { getApiErrorCode } from "@/lib/api/error-messages";
import {
  addReExaminationFee,
  cancelWrittenTest,
  correctWrittenTestAppointment,
  correctWrittenTestResult,
  recordHistoricalWrittenTest,
  recordWrittenTestAttendance,
  recordWrittenTestResult,
  rescheduleWrittenTest,
  scheduleWrittenTest,
} from "@/lib/api/written-tests";
import { queryKeys } from "@/shared/constants/query-keys";
import type {
  AttendanceInput,
  CorrectAppointmentInput,
  CorrectResultInput,
  FeeInput,
  HistoricalInput,
  RescheduleInput,
  ResultInput,
  ScheduleInput,
  WrittenTestCommandResult,
} from "@/types/written-test";

/** The appointment, the application or its finances changed meanwhile: reload. */
const STALE_CODES = new Set([
  "CONCURRENT_MODIFICATION",
  "INVALID_WRITTEN_TEST_TRANSITION",
  "WRITTEN_TEST_NOT_FOUND",
  "UNRESOLVED_WRITTEN_TEST_EXISTS",
  "WRITTEN_TEST_ALREADY_PASSED",
  "WRITTEN_TEST_NOT_APPLICABLE",
  "WRITTEN_TEST_REQUIREMENT_UNRESOLVED",
  "APPLICATION_NOT_ACTIVE_FOR_EXAM",
  "APPLICATION_NOT_OPEN",
  "EXAM_RESULT_REQUIRES_REVIEW",
  "WRITTEN_TEST_FEE_ALREADY_RECORDED",
  "WRITTEN_TEST_RESULT_ALREADY_RECORDED",
  "WRITTEN_TEST_NOT_FAILED",
  "APPLICATION_PRICE_REVISION_CONFLICT",
  "APPLICATION_PACKAGE_PRICE_REQUIRED",
]);

/**
 * Every command returns the application's overview (page 1): store it, then
 * refresh the stages, the branch list and counts, the financial summary and
 * history (fees), and theory training when it was reopened.
 */
const useWrittenTestCommand = <TVariables>(
  applicationId: string,
  fn: (variables: TVariables) => Promise<WrittenTestCommandResult>,
) => {
  const queryClient = useQueryClient();
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.writtenTests.all });
    return queryClient.invalidateQueries({ queryKey: queryKeys.applications.all });
  };
  return useMutation<WrittenTestCommandResult, ApiError, TVariables>({
    mutationFn: fn,
    onSuccess: (result) => {
      queryClient.setQueryData(queryKeys.applications.writtenTests(applicationId, 1), result.writtenTests);
      if (result.theoryTraining === "REOPENED") {
        void queryClient.invalidateQueries({ queryKey: queryKeys.theory.all });
      }
      return refresh();
    },
    onError: (error) => {
      if (STALE_CODES.has(getApiErrorCode(error) ?? "")) void refresh();
    },
  });
};

export const useScheduleWrittenTest = (applicationId: string) =>
  useWrittenTestCommand(applicationId, (input: ScheduleInput) => scheduleWrittenTest(applicationId, input));

export const useRecordHistoricalWrittenTest = (applicationId: string) =>
  useWrittenTestCommand(applicationId, (input: HistoricalInput) => recordHistoricalWrittenTest(applicationId, input));

type ForAttempt<T> = T & { attemptId: string };

export const useRescheduleWrittenTest = (applicationId: string) =>
  useWrittenTestCommand(applicationId, ({ attemptId, ...input }: ForAttempt<RescheduleInput>) =>
    rescheduleWrittenTest(attemptId, input),
  );

export const useCancelWrittenTest = (applicationId: string) =>
  useWrittenTestCommand(applicationId, ({ attemptId, reason }: { attemptId: string; reason: string }) =>
    cancelWrittenTest(attemptId, reason),
  );

export const useCorrectWrittenTestAppointment = (applicationId: string) =>
  useWrittenTestCommand(applicationId, ({ attemptId, ...input }: ForAttempt<CorrectAppointmentInput>) =>
    correctWrittenTestAppointment(attemptId, input),
  );

export const useRecordWrittenTestAttendance = (applicationId: string) =>
  useWrittenTestCommand(applicationId, ({ attemptId, input }: { attemptId: string; input: AttendanceInput }) =>
    recordWrittenTestAttendance(attemptId, input),
  );

/** All-or-nothing: if the fee or theory reopen fails, nothing is saved. */
export const useRecordWrittenTestResult = (applicationId: string) =>
  useWrittenTestCommand(applicationId, ({ attemptId, ...input }: ForAttempt<ResultInput>) =>
    recordWrittenTestResult(attemptId, input),
  );

export const useAddReExaminationFee = (applicationId: string) =>
  useWrittenTestCommand(applicationId, ({ attemptId, ...input }: ForAttempt<FeeInput>) =>
    addReExaminationFee(attemptId, input),
  );

export const useCorrectWrittenTestResult = (applicationId: string) =>
  useWrittenTestCommand(applicationId, ({ attemptId, ...input }: ForAttempt<CorrectResultInput>) =>
    correctWrittenTestResult(attemptId, input),
  );
