"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { PickedCopy } from "@/hooks/learner-permits/usePermitMutations";
import type { ApiError } from "@/lib/api/client";
import { getApiErrorCode } from "@/lib/api/error-messages";
import { createUpload, uploadToStorage } from "@/lib/api/files";
import {
  attachIssuanceDocument,
  completeApplication,
  correctLicenceIssuance,
  recordLicenceIssuance,
  voidLicenceIssuance,
} from "@/lib/api/licence-issuance";
import { queryKeys } from "@/shared/constants/query-keys";
import type { ApplicationResponse } from "@/types/licence-application";
import type {
  CompleteApplicationInput,
  CorrectIssuanceInput,
  IssuanceOverview,
  RecordIssuanceInput,
} from "@/types/licence-issuance";

/** The record, its classes, the application or the money changed meanwhile: reload. */
export const ISSUANCE_STALE_CODES = new Set([
  "LICENCE_ISSUANCE_CHANGED",
  "LICENCE_ISSUANCE_STALE_REVISION",
  "LICENCE_ISSUANCE_VOIDED",
  "LICENCE_ISSUANCE_NOT_FOUND",
  "LICENCE_ISSUANCE_NOT_APPLICABLE",
  "LICENCE_ISSUANCE_CLASS_NOT_IN_APPLICATION",
  "LICENCE_ISSUANCE_SOURCE_INVALID",
  "ISSUANCE_ALREADY_CONFIRMED_REVIEW_REQUIRED",
  "ISSUANCE_CLASS_COVERAGE_MISMATCH",
  "INCOMPLETE_REQUIRED_PRACTICAL_TESTS",
  "OFFICIAL_ENDORSEMENT_NOT_CONFIRMED",
  "APPLICATION_NOT_ACTIVE",
  "APPLICATION_ALREADY_FINALIZED",
  "APPLICATION_OPERATIONAL_ACTIVITY_UNRESOLVED",
  "APPLICATION_OUTSTANDING_BALANCE",
  "APPLICATION_REFUNDABLE_CREDIT_UNRESOLVED",
  "APPLICATION_FINANCIAL_UNINITIALIZED_OR_INCONSISTENT",
  "APPLICATION_FINANCIAL_CLOSURE_STALE",
]);

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Uploads a picked copy (APPLICATION_DOCUMENT) and returns its file id. */
const uploadCopy = async (copy: PickedCopy) => {
  const ticket = await createUpload({
    purpose: "APPLICATION_DOCUMENT",
    contentType: copy.contentType,
    sizeBytes: copy.file.size,
    fileName: copy.file.name,
  });
  await uploadToStorage(ticket, copy.file);
  return ticket.fileId;
};

/** The storage upload can take a moment to register: one retry on FILE_NOT_UPLOADED. */
const sendRetryingUpload = async <T>(send: () => Promise<T>): Promise<T> => {
  try {
    return await send();
  } catch (error) {
    if (getApiErrorCode(error) !== "FILE_NOT_UPLOADED") throw error;
    await wait(1000);
    return send();
  }
};

export type IssuanceUploadStep = "uploading" | "saving";
type WithCopy<T> = { input: T; copy?: PickedCopy | null; fileId?: string | null; onUploaded?: (fileId: string) => void };

/**
 * Picks the file id to send: one uploaded on an earlier try (kept by the caller), or a new
 * upload. Steps are reported for the button label.
 */
const useUploadStep = () => {
  const [step, setStep] = useState<IssuanceUploadStep | null>(null);
  const run = async <T>(
    { copy, fileId, onUploaded }: Omit<WithCopy<unknown>, "input">,
    send: (fileId: string | undefined) => Promise<T>,
  ) => {
    try {
      let id = fileId ?? undefined;
      if (copy && !id) {
        setStep("uploading");
        id = await uploadCopy(copy);
        onUploaded?.(id);
      }
      setStep("saving");
      return await (id ? sendRetryingUpload(() => send(id)) : send(undefined));
    } finally {
      setStep(null);
    }
  };
  return { step, run };
};

/** Store the returned overview, then refresh readiness, the stages and everything else. */
const useIssuanceCommand = <TVariables>(
  applicationId: string,
  fn: (variables: TVariables) => Promise<IssuanceOverview>,
) => {
  const queryClient = useQueryClient();
  const key = queryKeys.applications.licenceIssuance(applicationId);
  return useMutation<IssuanceOverview, ApiError, TVariables>({
    mutationFn: fn,
    onSuccess: (overview) => {
      queryClient.setQueryData(key, overview);
      return queryClient.invalidateQueries({
        queryKey: queryKeys.applications.all,
        predicate: (q) => JSON.stringify(q.queryKey) !== JSON.stringify(key),
      });
    },
    onError: (error) => {
      if (ISSUANCE_STALE_CODES.has(getApiErrorCode(error) ?? "")) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.applications.all });
      }
    },
  });
};

export const useRecordLicenceIssuance = (applicationId: string) => {
  const upload = useUploadStep();
  const mutation = useIssuanceCommand(applicationId, (v: WithCopy<RecordIssuanceInput>) =>
    upload.run(v, (fileId) => recordLicenceIssuance(applicationId, fileId ? { ...v.input, fileId } : v.input)),
  );
  return { ...mutation, step: upload.step };
};

export const useAttachIssuanceCopy = (applicationId: string, issuanceId: string) => {
  const upload = useUploadStep();
  const mutation = useIssuanceCommand(applicationId, (v: WithCopy<null>) =>
    upload.run(v, (fileId) => attachIssuanceDocument(issuanceId, fileId ?? "")),
  );
  return { ...mutation, step: upload.step };
};

export const useCorrectLicenceIssuance = (applicationId: string) =>
  useIssuanceCommand(applicationId, ({ issuanceId, input }: { issuanceId: string; input: CorrectIssuanceInput }) =>
    correctLicenceIssuance(issuanceId, input),
  );

export const useVoidLicenceIssuance = (applicationId: string) =>
  useIssuanceCommand(
    applicationId,
    ({ issuanceId, expectedVersion, reason }: { issuanceId: string; expectedVersion: number; reason: string }) =>
      voidLicenceIssuance(issuanceId, expectedVersion, reason),
  );

/** "Mark licence issued & complete": returns the application (now COMPLETED). */
export const useCompleteApplication = (applicationId: string) => {
  const queryClient = useQueryClient();
  const upload = useUploadStep();
  const mutation = useMutation<ApplicationResponse, ApiError, WithCopy<CompleteApplicationInput>>({
    mutationFn: (v) =>
      upload.run(v, (fileId) =>
        completeApplication(
          applicationId,
          fileId && v.input.evidence ? { ...v.input, evidence: { ...v.input.evidence, fileId } } : v.input,
        ),
      ),
    onSuccess: (response) => {
      queryClient.setQueryData(queryKeys.applications.detail(response.application.id), response);
      return queryClient.invalidateQueries({ queryKey: queryKeys.applications.all });
    },
    onError: (error) => {
      if (ISSUANCE_STALE_CODES.has(getApiErrorCode(error) ?? "")) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.applications.all });
      }
    },
  });
  return { ...mutation, step: upload.step };
};
