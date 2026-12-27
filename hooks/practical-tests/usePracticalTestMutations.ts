"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useActiveBranch } from "@/components/branches/active-branch-provider";
import type { ApiError } from "@/lib/api/client";
import { getApiErrorCode } from "@/lib/api/error-messages";
import {
  addPracticalTestFee,
  cancelPracticalTest,
  checkInPracticalTest,
  checkInPracticalTests,
  correctPracticalTest,
  lookupPracticalTestCandidate,
  markPracticalTestAbsent,
  markPracticalTestConducted,
  markPracticalTestNotConducted,
  raisePracticalTestReview,
  recordPracticalTestResult,
  reschedulePracticalTest,
  resolvePracticalTestReview,
  schedulePracticalTests,
  selectPracticalTestVehicle,
  updatePracticalTestDetails,
  updatePracticalTestDetailsMany,
} from "@/lib/api/practical-tests";
import { PRACTICAL_TEST_COMMAND_PAGE_SIZE } from "@/hooks/practical-tests/usePracticalTests";
import { queryKeys } from "@/shared/constants/query-keys";
import type {
  BulkDetailsInput,
  CorrectTestInput,
  LookupInput,
  PracticalTestCommandResult,
  RaiseReviewInput,
  RecordResultInput,
  RescheduleTestInput,
  ScheduleTestsInput,
  SelectVehicleInput,
  TestFeeInput,
  UpdateDetailsInput,
} from "@/types/practical-test";

/** The attempt, the application or its finances changed meanwhile: reload. */
export const PRACTICAL_TEST_STALE_CODES = new Set([
  "CONCURRENT_UPDATE",
  // An issued class's result is locked by the recorded DMT endorsement.
  "LICENCE_ISSUANCE_RECORDED",
  "PRACTICAL_TEST_STALE_REVISION",
  "INVALID_PRACTICAL_TEST_TRANSITION",
  "PRACTICAL_TEST_NOT_FOUND",
  "PRACTICAL_TEST_ALREADY_PASSED",
  "PRACTICAL_TEST_UNRESOLVED_ATTEMPT_EXISTS",
  "PRACTICAL_TEST_REVIEW_REQUIRED",
  "PRACTICAL_TEST_RESULT_ALREADY_RECORDED",
  "PRACTICAL_TEST_REEXAM_FEE_ALREADY_RECORDED",
  "PRACTICAL_TEST_NO_OPEN_REVIEW",
  "PRACTICAL_TEST_APPLICANT_PRESENT",
  "APPLICATION_NOT_ACTIVE",
  "APPLICATION_NOT_OPEN",
  "APPLICATION_CLOSED",
  "APPLICATION_PRICE_REVISION_CONFLICT",
]);

/**
 * Every command returns the application's overview (page 1): store it, then
 * refresh the workspace, the application (stages, classes, finances) and
 * practical training (a pass cancels upcoming bookings).
 */
const usePracticalTestCommand = <TVariables>(
  applicationId: string,
  fn: (variables: TVariables) => Promise<PracticalTestCommandResult>,
) => {
  const queryClient = useQueryClient();
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.practicalTests.all });
    void queryClient.invalidateQueries({ queryKey: queryKeys.practical.all });
    // Everything under the application, including other pages / page sizes of the overview.
    return queryClient.invalidateQueries({ queryKey: queryKeys.applications.all });
  };
  return useMutation<PracticalTestCommandResult, ApiError, TVariables>({
    mutationFn: fn,
    onSuccess: (result) => {
      // The response is page 1 of 20: store it under exactly that key (the refresh below
      // refetches it in the background, and refetches the larger Stages page).
      queryClient.setQueryData(
        queryKeys.applications.practicalTests(applicationId, 1, PRACTICAL_TEST_COMMAND_PAGE_SIZE),
        result.practicalTests,
      );
      return refresh();
    },
    onError: (error) => {
      if (PRACTICAL_TEST_STALE_CODES.has(getApiErrorCode(error) ?? "")) void refresh();
    },
  });
};

type ForAttempt<T> = T & { attemptId: string };

export const useSchedulePracticalTests = (applicationId: string) =>
  usePracticalTestCommand(applicationId, (input: ScheduleTestsInput) => schedulePracticalTests(applicationId, input));

export const useReschedulePracticalTest = (applicationId: string) =>
  usePracticalTestCommand(applicationId, ({ attemptId, ...input }: ForAttempt<RescheduleTestInput>) =>
    reschedulePracticalTest(attemptId, input),
  );

export const useCancelPracticalTest = (applicationId: string) =>
  usePracticalTestCommand(applicationId, ({ attemptId, reason }: { attemptId: string; reason: string }) =>
    cancelPracticalTest(attemptId, reason),
  );

export const useUpdatePracticalTestDetails = (applicationId: string) =>
  usePracticalTestCommand(applicationId, ({ attemptId, ...input }: ForAttempt<UpdateDetailsInput>) =>
    updatePracticalTestDetails(attemptId, input),
  );

export const useSelectPracticalTestVehicle = (applicationId: string) =>
  usePracticalTestCommand(applicationId, ({ attemptId, ...input }: ForAttempt<SelectVehicleInput>) =>
    selectPracticalTestVehicle(attemptId, input),
  );

/** One attempt, or all of one applicant's attempts. */
export const useCheckInPracticalTests = (applicationId: string) =>
  usePracticalTestCommand(applicationId, (attemptIds: string[]) =>
    attemptIds.length === 1 ? checkInPracticalTest(attemptIds[0]) : checkInPracticalTests(attemptIds),
  );

export const useMarkPracticalTestAbsent = (applicationId: string) =>
  usePracticalTestCommand(applicationId, ({ attemptId, notes }: { attemptId: string; notes?: string }) =>
    markPracticalTestAbsent(attemptId, notes),
  );

export const useMarkPracticalTestConducted = (applicationId: string) =>
  usePracticalTestCommand(applicationId, ({ attemptId, actualTestDate }: { attemptId: string; actualTestDate: string }) =>
    markPracticalTestConducted(attemptId, actualTestDate),
  );

export const useMarkPracticalTestNotConducted = (applicationId: string) =>
  usePracticalTestCommand(applicationId, ({ attemptId, reason }: { attemptId: string; reason: string }) =>
    markPracticalTestNotConducted(attemptId, reason),
  );

/** All-or-nothing: if the fee fails, the result isn't saved either. */
export const useRecordPracticalTestResult = (applicationId: string) =>
  usePracticalTestCommand(applicationId, ({ attemptId, ...input }: ForAttempt<RecordResultInput>) =>
    recordPracticalTestResult(attemptId, input),
  );

export const useAddPracticalTestFee = (applicationId: string) =>
  usePracticalTestCommand(applicationId, ({ attemptId, ...input }: ForAttempt<TestFeeInput>) =>
    addPracticalTestFee(attemptId, input),
  );

export const useCorrectPracticalTest = (applicationId: string) =>
  usePracticalTestCommand(applicationId, ({ attemptId, ...input }: ForAttempt<CorrectTestInput>) =>
    correctPracticalTest(attemptId, input),
  );

export const useRaisePracticalTestReview = (applicationId: string) =>
  usePracticalTestCommand(applicationId, ({ attemptId, ...input }: ForAttempt<RaiseReviewInput>) =>
    raisePracticalTestReview(attemptId, input),
  );

export const useResolvePracticalTestReview = (applicationId: string) =>
  usePracticalTestCommand(applicationId, ({ attemptId, notes }: { attemptId: string; notes: string }) =>
    resolvePracticalTestReview(attemptId, notes),
  );

/** The same details on several attempts (several applications): refreshes everything. */
export const useUpdatePracticalTestDetailsMany = () => {
  const queryClient = useQueryClient();
  const { branchId } = useActiveBranch();
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.practicalTests.all });
    return queryClient.invalidateQueries({ queryKey: queryKeys.applications.all });
  };
  return useMutation<{ attemptIds: string[] }, ApiError, BulkDetailsInput>({
    mutationFn: (input) => updatePracticalTestDetailsMany(branchId as string, input),
    onSuccess: () => refresh(),
    onError: (error) => {
      if (PRACTICAL_TEST_STALE_CODES.has(getApiErrorCode(error) ?? "")) void refresh();
    },
  });
};

/** Read-only lookup (scan or typed number) in the working branch. */
export const usePracticalTestLookup = () => {
  const { branchId } = useActiveBranch();
  return useMutation({
    mutationFn: (input: LookupInput) => lookupPracticalTestCandidate(branchId as string, input),
  });
};
