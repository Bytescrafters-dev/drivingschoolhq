import { apiFetch } from "@/lib/api/client";
import { applicationListQuery } from "@/lib/licence-applications";
import type { PhotoLink } from "@/types/customer";
import type {
  ApplicationColorLabel,
  DmtLodgementInput,
  Application,
  ApplicationConfiguration,
  ApplicationListFilters,
  ApplicationPage,
  ApplicationResponse,
  ApplicationSummary,
  AcknowledgeInput,
  AcknowledgementRecord,
  ApplicationStage,
  ApplicationTypeItem,
  EligibilityReview,
  StageDeterminationInput,
  ClassAmendmentInput,
  CollectionInput,
  DocumentChecklist,
  ExtraDocumentInput,
  CloseApplicationInput,
  CreateApplicationInput,
  FinancialHistory,
  FinancialSummary,
  MoneyResponse,
  PackagePriceInput,
  PaymentInput,
  PriceRevisionInput,
  RefundInput,
  ReverseEntryInput,
  MedicalAppointmentInput,
  MedicalAppointmentPatch,
  MedicalDetails,
  MedicalResultInput,
  ScanInput,
  ScanResult,
  StudentIdCard,
  UpdateApplicationInput,
} from "@/types/licence-application";

// The list, options and create use the working branch (X-Branch-Id);
// everything on /:id uses the application's own branch.

const json = (body: unknown) => JSON.stringify(body);

/**
 * Create, detail and class amendments return `{ application, warnings,
 * financialSummary? }`; other mutations may return the bare application.
 * Accept either.
 */
export const toApplicationResponse = (
  raw: ApplicationResponse | Application,
): ApplicationResponse =>
  "application" in raw
    ? {
        application: raw.application,
        warnings: raw.warnings ?? [],
        ...(raw.financialSummary ? { financialSummary: raw.financialSummary } : {}),
        ...(raw.advancePayment !== undefined ? { advancePayment: raw.advancePayment } : {}),
      }
    : { application: raw, warnings: [] };

const mutate = (path: string, init: RequestInit) =>
  apiFetch<ApplicationResponse | Application>(path, init).then(toApplicationResponse);
const appPath = (id: string, suffix = "") =>
  `tenant/licence-applications/${encodeURIComponent(id)}${suffix}`;

/** Types usable now, in display order (empty = nothing published yet). */
export const fetchApplicationTypes = () =>
  apiFetch<{ items: ApplicationTypeItem[] }>("tenant/licence-application-types");

/** Creation options for the working branch (class availability depends on it). */
export const fetchApplicationOptions = (branchId: string, applicationTypeId: string) =>
  apiFetch<ApplicationConfiguration>(
    `tenant/licence-applications/options?${new URLSearchParams({ applicationTypeId })}`,
    { branchId },
  );

/** Creates a DRAFT that belongs to the working branch. */
export const createApplication = (branchId: string, input: CreateApplicationInput) =>
  apiFetch<ApplicationResponse | Application>("tenant/licence-applications", {
    method: "POST",
    body: json(input),
    branchId,
  }).then(toApplicationResponse);

export const fetchApplications = (branchId: string, filters: ApplicationListFilters) =>
  apiFetch<ApplicationPage>(`tenant/licence-applications?${applicationListQuery(filters)}`, {
    branchId,
  });

export const fetchApplication = (id: string) => apiFetch<ApplicationResponse>(appPath(id));

/** The configuration the application is pinned to (never the current one). */
export const fetchApplicationConfiguration = (id: string) =>
  apiFetch<ApplicationConfiguration>(appPath(id, "/configuration"));

/** Short-lived link to the snapshot photo; 404 APPLICANT_PHOTO_NOT_SET. */
export const fetchApplicantPhotoLink = (id: string) =>
  apiFetch<PhotoLink>(appPath(id, "/applicant-photo"));

/** Needs APPLICATION_FINANCE_VIEW. */
export const fetchFinancialSummary = (id: string) =>
  apiFetch<FinancialSummary>(appPath(id, "/financial-summary"));

/** Every price, money and class event, oldest first. */
export const fetchFinancialHistory = (id: string) =>
  apiFetch<FinancialHistory>(appPath(id, "/financial-history"));

export const recordPayment = (id: string, input: PaymentInput) =>
  apiFetch<MoneyResponse>(appPath(id, "/payments"), { method: "POST", body: json(input) });

export const revisePrice = (id: string, input: PriceRevisionInput) =>
  apiFetch<MoneyResponse>(appPath(id, "/package-price-revisions"), {
    method: "POST",
    body: json(input),
  });

export const recordRefund = (id: string, input: RefundInput) =>
  apiFetch<MoneyResponse>(appPath(id, "/refunds"), { method: "POST", body: json(input) });

export const reverseEntry = (id: string, entryId: string, input: ReverseEntryInput) =>
  apiFetch<MoneyResponse>(
    appPath(id, `/ledger-entries/${encodeURIComponent(entryId)}/reverse`),
    { method: "POST", body: json(input) },
  );

/** In display order: shared stages, then per class. */
export const fetchApplicationStages = (id: string) =>
  apiFetch<{ items: ApplicationStage[] }>(appPath(id, "/stages"));

/** Conditional stages only; returns the updated stage list. */
export const confirmStage = (id: string, stageId: string, input: StageDeterminationInput) =>
  apiFetch<{ items: ApplicationStage[] }>(
    appPath(id, `/stages/${encodeURIComponent(stageId)}/determination`),
    { method: "POST", body: json(input) },
  );

/** Needs APPLICATIONS_MANAGE (shows age and height evidence). */
export const fetchEligibility = (id: string) =>
  apiFetch<EligibilityReview>(appPath(id, "/eligibility"));

/** All or nothing; returns the updated review. */
export const acknowledgeGuidelines = (id: string, input: AcknowledgeInput) =>
  apiFetch<EligibilityReview>(appPath(id, "/eligibility/acknowledgements"), {
    method: "POST",
    body: json(input),
  });

/** Newest first. */
export const fetchAcknowledgementHistory = (id: string) =>
  apiFetch<{ items: AcknowledgementRecord[] }>(appPath(id, "/eligibility/acknowledgements"));

/** First price for drafts saved before pricing existed (UNINITIALIZED). */
export const agreePackagePrice = (id: string, input: PackagePriceInput) =>
  apiFetch<unknown>(appPath(id, "/package-price"), { method: "POST", body: json(input) });

/** Adds/withdraws classes and confirms the price (DRAFT, ACTIVE, ON_HOLD). */
export const amendClasses = (id: string, input: ClassAmendmentInput) =>
  mutate(appPath(id, "/class-amendments"), { method: "POST", body: json(input) });

/** DRAFT only: the existing licence. */
export const updateApplication = (id: string, patch: UpdateApplicationInput) =>
  mutate(appPath(id), { method: "PATCH", body: json(patch) });

/** DRAFT only: re-captures the applicant from the customer record. */
export const refreshApplicantSnapshot = (id: string) =>
  mutate(appPath(id, "/refresh-applicant-snapshot"), { method: "POST" });

/** "YYYY-MM-DD", or null to clear. */
/** Selects or clears one colour label; returns the resulting set. */
export const setApplicationLabel = (id: string, color: ApplicationColorLabel, selected: boolean) =>
  apiFetch<{ labels: ApplicationColorLabel[] }>(appPath(id, "/labels"), {
    method: "PATCH",
    body: json({ color, selected }),
  });

/** The DMT lodgement: date and (optional) barcode. */
export const setDmtLodgement = (id: string, input: DmtLodgementInput) =>
  mutate(appPath(id, "/dmt-application-date"), { method: "PUT", body: json(input) });

export const cancelApplication = (id: string, input: CloseApplicationInput) =>
  mutate(appPath(id, "/cancel"), { method: "POST", body: json(input) });

export const abandonApplication = (id: string, input: CloseApplicationInput) =>
  mutate(appPath(id, "/abandon"), { method: "POST", body: json(input) });

// Documents (9E): every write returns the checklist.
const docPath = (id: string, documentId: string, suffix = "") =>
  appPath(id, `/documents/${encodeURIComponent(documentId)}${suffix}`);

export const fetchDocuments = (id: string) =>
  apiFetch<DocumentChecklist>(appPath(id, "/documents"));

export const setDocumentCollection = (id: string, documentId: string, input: CollectionInput) =>
  apiFetch<DocumentChecklist>(docPath(id, documentId, "/collection"), {
    method: "PATCH",
    body: json(input),
  });

/** Attaches an uploaded scan (replaces any current one; history keeps it). */
export const attachDocumentFile = (id: string, documentId: string, fileId: string) =>
  apiFetch<DocumentChecklist>(docPath(id, documentId, "/file"), {
    method: "PUT",
    body: json({ fileId }),
  });

/** Removes the scan; the item stays collected if it was. */
export const removeDocumentFile = (id: string, documentId: string) =>
  apiFetch<DocumentChecklist>(docPath(id, documentId, "/file"), { method: "DELETE" });

/** Short-lived inline link (audited). Open at once; never store it. */
export const fetchDocumentFileLink = (id: string, documentId: string) =>
  apiFetch<PhotoLink>(docPath(id, documentId, "/file"));

/** An optional item for this application only. */
export const addExtraDocument = (id: string, input: ExtraDocumentInput) =>
  apiFetch<DocumentChecklist>(appPath(id, "/documents"), { method: "POST", body: json(input) });

/** Extra items only; keeps its history and scan. */
export const archiveDocument = (id: string, documentId: string, reason: string) =>
  apiFetch<DocumentChecklist>(docPath(id, documentId, "/archive"), {
    method: "POST",
    body: json({ reason }),
  });

/** DRAFT → ACTIVE; locks the applicant snapshot. */
export const activateApplication = (id: string) =>
  mutate(appPath(id, "/activate"), { method: "POST" });

/** ACTIVE → ON_HOLD. */
export const holdApplication = (id: string, reason: string) =>
  mutate(appPath(id, "/hold"), { method: "POST", body: json({ reason }) });

/** ON_HOLD → ACTIVE. */
export const resumeApplication = (id: string) =>
  mutate(appPath(id, "/resume"), { method: "POST" });

/** All the customer's applications in branches you can access, newest first. */
export const fetchCustomerApplications = (customerId: string) =>
  apiFetch<{ items: ApplicationSummary[] }>(
    `tenant/customers/${encodeURIComponent(customerId)}/licence-applications`,
  );

// ── Student Training ID ────────────────────────────────────────────────────

/** Card data for printing. Audited as a print on every call. */
export const fetchStudentId = (id: string) => apiFetch<StudentIdCard>(appPath(id, "/student-id"));

/** Finds an application in the working branch by QR text or number. */
export const scanStudentId = (branchId: string, input: ScanInput) =>
  apiFetch<ScanResult>("tenant/licence-applications/scan", {
    method: "POST",
    body: json(input),
    branchId,
  });

// ── Medical assessment ─────────────────────────────────────────────────────
// Every write returns the full details shape.

const medicalPath = (id: string, suffix = "") => appPath(id, `/medical-assessments${suffix}`);
const assessmentPath = (id: string, assessmentId: string, suffix = "") =>
  medicalPath(id, `/${encodeURIComponent(assessmentId)}${suffix}`);

export const fetchMedicalAssessments = (id: string) => apiFetch<MedicalDetails>(medicalPath(id));

export const scheduleMedical = (id: string, input: MedicalAppointmentInput) =>
  apiFetch<MedicalDetails>(medicalPath(id), { method: "POST", body: json(input) });

export const updateMedical = (id: string, assessmentId: string, patch: MedicalAppointmentPatch) =>
  apiFetch<MedicalDetails>(assessmentPath(id, assessmentId), { method: "PATCH", body: json(patch) });

export const markMedicalAttended = (id: string, assessmentId: string) =>
  apiFetch<MedicalDetails>(assessmentPath(id, assessmentId, "/mark-attended"), { method: "POST" });

export const cancelMedical = (id: string, assessmentId: string, reason: string) =>
  apiFetch<MedicalDetails>(assessmentPath(id, assessmentId, "/cancel"), {
    method: "POST",
    body: json({ reason }),
  });

/** The result of a scheduled / attended appointment. */
export const recordMedicalResult = (id: string, assessmentId: string, input: MedicalResultInput) =>
  apiFetch<MedicalDetails>(assessmentPath(id, assessmentId, "/record-result"), {
    method: "POST",
    body: json(input),
  });

/** An assessment that already happened (no appointment). */
export const recordPastMedical = (id: string, input: MedicalResultInput & { requestId: string }) =>
  apiFetch<MedicalDetails>(medicalPath(id, "/completed"), { method: "POST", body: json(input) });

/** A new record replacing a recorded result; the old one stays as superseded. */
export const correctMedical = (
  id: string,
  assessmentId: string,
  input: MedicalResultInput & { requestId: string; reason: string },
) =>
  apiFetch<MedicalDetails>(assessmentPath(id, assessmentId, "/correct"), {
    method: "POST",
    body: json(input),
  });
