import { useState } from "react";
import {
  useMutation,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { useActiveBranch } from "@/components/branches/active-branch-provider";
import type { ApiError } from "@/lib/api/client";
import { getApiErrorCode } from "@/lib/api/error-messages";
import {
  abandonApplication,
  acknowledgeGuidelines,
  activateApplication,
  addExtraDocument,
  attachDocumentFile,
  removeDocumentFile,
  archiveDocument,
  setDocumentCollection,
  holdApplication,
  resumeApplication,
  confirmStage,
  agreePackagePrice,
  amendClasses,
  cancelApplication,
  createApplication,
  recordPayment,
  recordRefund,
  reverseEntry,
  revisePrice,
  refreshApplicantSnapshot,
  setDmtLodgement,
  updateApplication,
  scanStudentId,
  cancelMedical,
  correctMedical,
  markMedicalAttended,
  recordMedicalResult,
  recordPastMedical,
  scheduleMedical,
  updateMedical,
} from "@/lib/api/licence-applications";
import { createUpload, uploadToStorage } from "@/lib/api/files";
import type { DocumentFileType } from "@/lib/licence-applications";
import { queryKeys } from "@/shared/constants/query-keys";
import type {
  DmtLodgementInput,
  AcknowledgeInput,
  ApplicationStage,
  CollectionInput,
  DocumentChecklist,
  ExtraDocumentInput,
  EligibilityReview,
  ApplicationResponse,
  StageDeterminationInput,
  ClassAmendmentInput,
  CloseApplicationInput,
  CreateApplicationInput,
  MoneyResponse,
  PackagePriceInput,
  PaymentInput,
  PriceRevisionInput,
  RefundInput,
  ReverseEntryInput,
  ScanInput,
  MedicalAppointmentInput,
  MedicalAppointmentPatch,
  MedicalDetails,
  MedicalResultInput,
  UpdateApplicationInput,
} from "@/types/licence-application";

// Our view of the application (or its branch/type) is out of date.
const STALE_CODES = new Set([
  "INVALID_APPLICATION_TRANSITION",
  "APPLICATION_NOT_FOUND",
  "BRANCH_CLOSED",
  "CONCURRENT_UPDATE",
  "APPLICATION_TYPE_NOT_AVAILABLE",
  "CUSTOMER_HAS_OPEN_APPLICATION",
  // Money or classes changed meanwhile: reload the figures.
  "APPLICATION_PRICE_REVISION_CONFLICT",
  "APPLICATION_FINANCIAL_CLOSURE_STALE",
  "APPLICATION_FINANCIAL_DISPOSITION_REQUIRED",
  "APPLICATION_FINANCIAL_DISPOSITION_NOT_APPLICABLE",
  "APPLICATION_PACKAGE_PRICE_ALREADY_AGREED",
  "APPLICATION_PACKAGE_PRICE_REQUIRED",
  // Activation checks: reload what they depend on.
  "APPLICATION_SNAPSHOT_PHOTO_REQUIRED",
  "APPLICATION_ACKNOWLEDGEMENT_REQUIRED",
  "PAYMENT_EXCEEDS_OUTSTANDING",
  "REFUND_EXCEEDS_CREDIT",
  "LEDGER_ENTRY_ALREADY_REVERSED",
  "LEDGER_ENTRY_NOT_FOUND",
  // Medical record changed underneath: reload the details.
  "MEDICAL_ASSESSMENT_NOT_FOUND",
  "MEDICAL_ASSESSMENT_NOT_EDITABLE",
  "MEDICAL_ASSESSMENT_NOT_SCHEDULED",
  "MEDICAL_RESULT_ALREADY_FINAL",
  "MEDICAL_ASSESSMENT_NOT_CANCELLABLE",
  "MEDICAL_RESULT_NOT_RECORDED",
  "MEDICAL_RESULT_ALREADY_CORRECTED",
  "VEHICLE_CLASS_NOT_ACTIVE",
  "APPLICATION_VEHICLE_CLASS_NOT_FOUND",
]);

/**
 * Store the response, then refetch everything about applications (lists, the
 * customer's history, and the detail itself so warnings are current).
 */
const applyResponse = (queryClient: QueryClient, response: ApplicationResponse) => {
  queryClient.setQueryData(
    queryKeys.applications.detail(response.application.id),
    response,
  );
  // Closing an application cancels its theory bookings and scheduled written / practical tests.
  void queryClient.invalidateQueries({ queryKey: queryKeys.theory.all });
  void queryClient.invalidateQueries({ queryKey: queryKeys.writtenTests.all });
  void queryClient.invalidateQueries({ queryKey: queryKeys.practicalTests.all });
  return queryClient.invalidateQueries({ queryKey: queryKeys.applications.all });
};

const refetchIfStale = (queryClient: QueryClient, error: ApiError) => {
  const code = getApiErrorCode(error);
  if (code === "APPLICATION_TYPE_NOT_AVAILABLE") {
    void queryClient.invalidateQueries({ queryKey: queryKeys.applications.types });
  }
  if (code && STALE_CODES.has(code)) {
    void queryClient.invalidateQueries({ queryKey: queryKeys.applications.all });
  }
};

const useApplicationMutation = <TVariables>(
  mutationFn: (variables: TVariables) => Promise<ApplicationResponse>,
) => {
  const queryClient = useQueryClient();
  return useMutation<ApplicationResponse, ApiError, TVariables>({
    mutationFn,
    onSuccess: (response) => applyResponse(queryClient, response),
    onError: (error) => refetchIfStale(queryClient, error),
  });
};

/** Creates a DRAFT in the tab's working branch. */
export const useCreateApplication = () => {
  const { branchId } = useActiveBranch();
  return useApplicationMutation((input: CreateApplicationInput) =>
    createApplication(branchId as string, input),
  );
};

export const useUpdateApplication = (id: string) =>
  useApplicationMutation((patch: UpdateApplicationInput) => updateApplication(id, patch));

export const useRefreshApplicantSnapshot = (id: string) =>
  useApplicationMutation(() => refreshApplicantSnapshot(id));

export const useSetDmtLodgement = (id: string) =>
  useApplicationMutation((input: DmtLodgementInput) => setDmtLodgement(id, input));

export const useCancelApplication = (id: string) =>
  useApplicationMutation((input: CloseApplicationInput) => cancelApplication(id, input));

export const useAbandonApplication = (id: string) =>
  useApplicationMutation((input: CloseApplicationInput) => abandonApplication(id, input));

/** Every class change; the price is confirmed each time. */
export const useAmendClasses = (id: string) =>
  useApplicationMutation((input: ClassAmendmentInput) => amendClasses(id, input));

/** Its response shape isn't documented, so reload the application after it. */
export const useAgreePackagePrice = (id: string) => {
  const queryClient = useQueryClient();
  return useMutation<unknown, ApiError, PackagePriceInput>({
    mutationFn: (input) => agreePackagePrice(id, input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.applications.all }),
    onError: (error) => refetchIfStale(queryClient, error),
  });
};

/**
 * Money changes: store the new summary on the detail straight away, then
 * refetch the application (its financialSequence), the history and lists.
 */
const useMoneyMutation = <TVariables>(
  id: string,
  mutationFn: (variables: TVariables) => Promise<MoneyResponse>,
) => {
  const queryClient = useQueryClient();
  return useMutation<MoneyResponse, ApiError, TVariables>({
    mutationFn,
    onSuccess: (response) => {
      const summary = response?.financialSummary;
      if (summary) {
        queryClient.setQueryData<ApplicationResponse>(
          queryKeys.applications.detail(id),
          (current) => (current ? { ...current, financialSummary: summary } : current),
        );
      }
      return queryClient.invalidateQueries({ queryKey: queryKeys.applications.all });
    },
    onError: (error) => refetchIfStale(queryClient, error),
  });
};

export const useRecordPayment = (id: string) =>
  useMoneyMutation(id, (input: PaymentInput) => recordPayment(id, input));

export const useRevisePrice = (id: string) =>
  useMoneyMutation(id, (input: PriceRevisionInput) => revisePrice(id, input));

export const useRecordRefund = (id: string) =>
  useMoneyMutation(id, (input: RefundInput) => recordRefund(id, input));

export const useReverseEntry = (id: string) =>
  useMoneyMutation(id, ({ entryId, ...input }: ReverseEntryInput & { entryId: string }) =>
    reverseEntry(id, entryId, input),
  );

/** Confirms a conditional stage with the DMT's answer; returns the new list. */
export const useConfirmStage = (id: string) => {
  const queryClient = useQueryClient();
  return useMutation<
    { items: ApplicationStage[] },
    ApiError,
    StageDeterminationInput & { stageId: string }
  >({
    mutationFn: ({ stageId, ...input }) => confirmStage(id, stageId, input),
    onSuccess: (data) => {
      queryClient.setQueryData(queryKeys.applications.stages(id), data);
    },
    onError: (error) => {
      // The stage list moved on (reset, class withdrawn, closed): reload it.
      void queryClient.invalidateQueries({ queryKey: queryKeys.applications.stages(id) });
      refetchIfStale(queryClient, error);
    },
  });
};

/** Records reviews (all or nothing); returns the updated review. */
export const useAcknowledgeGuidelines = (id: string) => {
  const queryClient = useQueryClient();
  return useMutation<
    EligibilityReview,
    ApiError,
    AcknowledgeInput
  >({
    mutationFn: (input) => acknowledgeGuidelines(id, input),
    onSuccess: (review) => {
      queryClient.setQueryData(queryKeys.applications.eligibility(id), review);
      return queryClient.invalidateQueries({ queryKey: queryKeys.applications.acknowledgements(id) });
    },
    onError: () =>
      queryClient.invalidateQueries({ queryKey: queryKeys.applications.eligibility(id) }),
  });
};

export const useActivateApplication = (id: string) =>
  useApplicationMutation(() => activateApplication(id));

export const useHoldApplication = (id: string) =>
  useApplicationMutation((reason: string) => holdApplication(id, reason));

export const useResumeApplication = (id: string) =>
  useApplicationMutation(() => resumeApplication(id));

/** Checklist writes return the checklist: store it; reload it on errors. */
const useDocumentMutation = <TVariables>(
  id: string,
  mutationFn: (variables: TVariables) => Promise<DocumentChecklist>,
) => {
  const queryClient = useQueryClient();
  return useMutation<DocumentChecklist, ApiError, TVariables>({
    mutationFn,
    onSuccess: (checklist) => {
      queryClient.setQueryData(queryKeys.applications.documents(id), checklist);
    },
    onError: (error) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.applications.documents(id) });
      refetchIfStale(queryClient, error);
    },
  });
};

export const useSetDocumentCollection = (id: string) =>
  useDocumentMutation(id, ({ documentId, ...input }: CollectionInput & { documentId: string }) =>
    setDocumentCollection(id, documentId, input as CollectionInput),
  );

export const useAddExtraDocument = (id: string) =>
  useDocumentMutation(id, (input: ExtraDocumentInput) => addExtraDocument(id, input));

export const useArchiveDocument = (id: string) =>
  useDocumentMutation(id, ({ documentId, reason }: { documentId: string; reason: string }) =>
    archiveDocument(id, documentId, reason),
  );

export type ScanUploadStep = "uploading" | "saving";

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Upload a scan and attach it: create the upload (BFF) → POST the original
 * bytes to storage → attach (BFF). The attach is retried once on
 * FILE_NOT_UPLOADED, since storage can lag slightly behind the upload.
 */
export const useAttachDocumentFile = (id: string) => {
  const [step, setStep] = useState<ScanUploadStep | null>(null);
  const mutation = useDocumentMutation(
    id,
    async ({
      documentId,
      file,
      contentType,
    }: {
      documentId: string;
      file: File;
      contentType: DocumentFileType;
    }) => {
      try {
        setStep("uploading");
        const ticket = await createUpload({
          purpose: "APPLICATION_DOCUMENT",
          contentType,
          sizeBytes: file.size,
          fileName: file.name,
        });
        await uploadToStorage(ticket, file);
        setStep("saving");
        try {
          return await attachDocumentFile(id, documentId, ticket.fileId);
        } catch (error) {
          if (getApiErrorCode(error) !== "FILE_NOT_UPLOADED") throw error;
          await wait(1000);
          return attachDocumentFile(id, documentId, ticket.fileId);
        }
      } finally {
        setStep(null);
      }
    },
  );
  return { ...mutation, step };
};

export const useRemoveDocumentFile = (id: string) =>
  useDocumentMutation(id, (documentId: string) => removeDocumentFile(id, documentId));

/**
 * Looks up a Student Training ID in the tab's working branch. A mutation:
 * a rate-limited lookup whose result (with a short-lived photo link) is
 * never cached. Changes nothing on the backend.
 */
export const useScanStudentId = () => {
  const { branchId } = useActiveBranch();
  return useMutation<Awaited<ReturnType<typeof scanStudentId>>, ApiError, ScanInput>({
    mutationFn: (input) => scanStudentId(branchId as string, input),
  });
};

// ── Medical assessment ─────────────────────────────────────────────────────

/**
 * Every medical write returns the details: store them, then refresh the rest
 * (stages, eligibility/guidelines, documents, the detail).
 */
const useMedicalMutation = <TVariables>(
  id: string,
  mutationFn: (variables: TVariables) => Promise<MedicalDetails>,
) => {
  const queryClient = useQueryClient();
  return useMutation<MedicalDetails, ApiError, TVariables>({
    mutationFn,
    onSuccess: (details) => {
      queryClient.setQueryData(queryKeys.applications.medical(id), details);
      return queryClient.invalidateQueries({
        queryKey: queryKeys.applications.all,
        predicate: (q) => q.queryKey[1] !== "medical",
      });
    },
    onError: (error) => refetchIfStale(queryClient, error),
  });
};

export const useScheduleMedical = (id: string) =>
  useMedicalMutation(id, (input: MedicalAppointmentInput) => scheduleMedical(id, input));

export const useUpdateMedical = (id: string) =>
  useMedicalMutation(id, ({ assessmentId, patch }: { assessmentId: string; patch: MedicalAppointmentPatch }) =>
    updateMedical(id, assessmentId, patch),
  );

export const useMarkMedicalAttended = (id: string) =>
  useMedicalMutation(id, (assessmentId: string) => markMedicalAttended(id, assessmentId));

export const useCancelMedical = (id: string) =>
  useMedicalMutation(id, ({ assessmentId, reason }: { assessmentId: string; reason: string }) =>
    cancelMedical(id, assessmentId, reason),
  );

export type MedicalResultRequest =
  | { mode: "record"; assessmentId: string; input: MedicalResultInput }
  | { mode: "past"; input: MedicalResultInput & { requestId: string } }
  | { mode: "correct"; assessmentId: string; input: MedicalResultInput & { requestId: string; reason: string } };

/**
 * Record / record past / correct. An optional certificate scan is uploaded
 * first (APPLICATION_DOCUMENT); its fileId is kept by the caller so a retry
 * doesn't upload again.
 */
export const useMedicalResult = (id: string) => {
  const [step, setStep] = useState<ScanUploadStep | null>(null);
  const mutation = useMedicalMutation(
    id,
    async ({
      request,
      file,
      onUploaded,
    }: {
      request: MedicalResultRequest;
      /** A new scan to upload, unless already uploaded (`input.certificateFileId`). */
      file?: { file: File; contentType: DocumentFileType };
      onUploaded?: (fileId: string) => void;
    }) => {
      try {
        let input = request.input;
        if (file && !input.certificateFileId) {
          setStep("uploading");
          const ticket = await createUpload({
            purpose: "APPLICATION_DOCUMENT",
            contentType: file.contentType,
            sizeBytes: file.file.size,
            fileName: file.file.name,
          });
          await uploadToStorage(ticket, file.file);
          onUploaded?.(ticket.fileId);
          input = { ...input, certificateFileId: ticket.fileId };
        }
        setStep("saving");
        const send = () => {
          switch (request.mode) {
            case "record":
              return recordMedicalResult(id, request.assessmentId, input);
            case "past":
              return recordPastMedical(id, { ...request.input, ...input });
            case "correct":
              return correctMedical(id, request.assessmentId, { ...request.input, ...input });
          }
        };
        try {
          return await send();
        } catch (error) {
          // The storage upload can take a moment to register.
          if (getApiErrorCode(error) !== "FILE_NOT_UPLOADED") throw error;
          await wait(1000);
          return send();
        }
      } finally {
        setStep(null);
      }
    },
  );
  return { ...mutation, step };
};
