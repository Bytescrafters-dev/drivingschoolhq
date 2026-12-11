"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { ApiError } from "@/lib/api/client";
import { getApiErrorCode } from "@/lib/api/error-messages";
import { createUpload, uploadToStorage } from "@/lib/api/files";
import {
  addPermitEntitlements,
  addPermitFee,
  attachPermitFile,
  confirmPermitContinuity,
  correctLearnerPermit,
  reconfirmEntitlement,
  recordLearnerPermit,
  recordPermitStatusChange,
  recordSubsequentPermit,
  voidLearnerPermit,
} from "@/lib/api/learner-permits";
import { todayInColombo } from "@/lib/dates";
import type { DocumentFileType } from "@/lib/licence-applications";
import { queryKeys } from "@/shared/constants/query-keys";
import type {
  ContinuityInput,
  CorrectPermitInput,
  EntitlementInput,
  FeeInput,
  PermitCommandResult,
  RecordPermitInput,
  StatusChangeInput,
  SubsequentPermitInput,
} from "@/types/learner-permit";

/** The permit, its classes, the application or its finances changed meanwhile: reload. */
export const PERMIT_STALE_CODES = new Set([
  "CONCURRENT_MODIFICATION",
  "LEARNER_PERMIT_NOT_FOUND",
  "LEARNER_PERMIT_ENTITLEMENT_NOT_FOUND",
  "LEARNER_PERMIT_NOT_IN_FORCE",
  "LEARNER_PERMIT_ENTITLEMENT_NOT_IN_FORCE",
  "LEARNER_PERMIT_REPLACEMENT_CONFLICT",
  "LEARNER_PERMIT_CONTINUITY_ALREADY_CONFIRMED",
  "LEARNER_PERMIT_RECONFIRMATION_NOT_REQUIRED",
  "LEARNER_PERMIT_INITIAL_ALREADY_RECORDED",
  "LEARNER_PERMIT_DUPLICATE_CURRENT_ENTITLEMENT",
  "LEARNER_PERMIT_CLASS_WITHDRAWN",
  "LEARNER_PERMIT_CLASS_COMPLETED",
  "LEARNER_PERMIT_CLASS_NOT_IN_APPLICATION",
  "LEARNER_PERMIT_NOT_APPLICABLE",
  "LEARNER_PERMIT_REQUIREMENT_UNRESOLVED",
  "LEARNER_PERMIT_FEE_NOT_APPLICABLE",
  "LEARNER_PERMIT_FEE_ALREADY_RECORDED",
  "APPLICATION_NOT_OPEN",
  "APPLICATION_PRICE_REVISION_CONFLICT",
]);

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Every command returns today's overview: store it, then refresh the other dates, the stages,
 * the financial summary and history (fees).
 */
const usePermitCommand = <TVariables>(
  applicationId: string,
  fn: (variables: TVariables) => Promise<PermitCommandResult>,
) => {
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: queryKeys.applications.all });
  return useMutation<PermitCommandResult, ApiError, TVariables>({
    mutationFn: fn,
    onSuccess: (result) => {
      const today = todayInColombo();
      queryClient.setQueryData(queryKeys.applications.learnerPermits(applicationId, today), result.learnerPermits);
      // Everything else under `applications` (other dates too), but not the overview just stored.
      return queryClient.invalidateQueries({
        queryKey: queryKeys.applications.all,
        predicate: (q) =>
          JSON.stringify(q.queryKey) !==
          JSON.stringify(queryKeys.applications.learnerPermits(applicationId, today)),
      });
    },
    onError: (error) => {
      if (PERMIT_STALE_CODES.has(getApiErrorCode(error) ?? "")) void refresh();
    },
  });
};

export type PermitUploadStep = "uploading" | "saving";
export type PickedCopy = { file: File; contentType: DocumentFileType };

/**
 * Commands that can carry a copy: it's uploaded first (APPLICATION_DOCUMENT) and its fileId kept
 * by the caller (`onUploaded`) so a retry doesn't upload again.
 */
const useCommandWithCopy = <TInput extends { fileId?: string }>(
  applicationId: string,
  send: (input: TInput) => Promise<PermitCommandResult>,
) => {
  const [step, setStep] = useState<PermitUploadStep | null>(null);
  const mutation = usePermitCommand(
    applicationId,
    async ({ input, copy, onUploaded }: { input: TInput; copy?: PickedCopy; onUploaded?: (fileId: string) => void }) => {
      try {
        let body = input;
        if (copy && !input.fileId) {
          setStep("uploading");
          const ticket = await createUpload({
            purpose: "APPLICATION_DOCUMENT",
            contentType: copy.contentType,
            sizeBytes: copy.file.size,
            fileName: copy.file.name,
          });
          await uploadToStorage(ticket, copy.file);
          onUploaded?.(ticket.fileId);
          body = { ...input, fileId: ticket.fileId };
        }
        setStep("saving");
        try {
          return await send(body);
        } catch (error) {
          // The storage upload can take a moment to register.
          if (getApiErrorCode(error) !== "FILE_NOT_UPLOADED") throw error;
          await wait(1000);
          return send(body);
        }
      } finally {
        setStep(null);
      }
    },
  );
  return { ...mutation, step };
};

export const useRecordLearnerPermit = (applicationId: string) =>
  useCommandWithCopy(applicationId, (input: RecordPermitInput) => recordLearnerPermit(applicationId, input));

export const useRecordSubsequentPermit = (applicationId: string, permitId: string) =>
  useCommandWithCopy(applicationId, (input: SubsequentPermitInput) => recordSubsequentPermit(permitId, input));

export const useAttachPermitCopy = (applicationId: string, permitId: string) =>
  useCommandWithCopy(applicationId, (input: { fileId?: string }) => attachPermitFile(permitId, input.fileId ?? ""));

export const useAddPermitEntitlements = (applicationId: string) =>
  usePermitCommand(applicationId, ({ permitId, entitlements }: { permitId: string; entitlements: EntitlementInput[] }) =>
    addPermitEntitlements(permitId, entitlements),
  );

export const useConfirmPermitContinuity = (applicationId: string) =>
  usePermitCommand(applicationId, ({ entitlementId, input }: { entitlementId: string; input: ContinuityInput }) =>
    confirmPermitContinuity(entitlementId, input),
  );

export const useReconfirmEntitlement = (applicationId: string) =>
  usePermitCommand(applicationId, ({ entitlementId, reason }: { entitlementId: string; reason: string }) =>
    reconfirmEntitlement(entitlementId, reason),
  );

export const useAddPermitFee = (applicationId: string) =>
  usePermitCommand(applicationId, ({ permitId, input }: { permitId: string; input: FeeInput }) =>
    addPermitFee(permitId, input),
  );

export const useCorrectLearnerPermit = (applicationId: string) =>
  usePermitCommand(applicationId, ({ permitId, input }: { permitId: string; input: CorrectPermitInput }) =>
    correctLearnerPermit(permitId, input),
  );

export const useRecordPermitStatusChange = (applicationId: string) =>
  usePermitCommand(applicationId, ({ permitId, input }: { permitId: string; input: StatusChangeInput }) =>
    recordPermitStatusChange(permitId, input),
  );

export const useVoidLearnerPermit = (applicationId: string) =>
  usePermitCommand(applicationId, ({ permitId, reason }: { permitId: string; reason: string }) =>
    voidLearnerPermit(permitId, reason),
  );
