import { apiFetch } from "@/lib/api/client";
import { applicationListQuery } from "@/lib/licence-applications";
import type { PhotoLink } from "@/types/customer";
import type {
  Application,
  ApplicationConfiguration,
  ApplicationListFilters,
  ApplicationPage,
  ApplicationResponse,
  ApplicationSummary,
  ApplicationTypeItem,
  ClassAmendmentInput,
  CloseApplicationInput,
  CreateApplicationInput,
  FinancialSummary,
  PackagePriceInput,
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
export const setDmtApplicationDate = (id: string, date: string | null) =>
  mutate(appPath(id, "/dmt-application-date"), { method: "PUT", body: json({ date }) });

export const cancelApplication = (id: string, input: CloseApplicationInput) =>
  mutate(appPath(id, "/cancel"), { method: "POST", body: json(input) });

export const abandonApplication = (id: string, input: CloseApplicationInput) =>
  mutate(appPath(id, "/abandon"), { method: "POST", body: json(input) });

/** All the customer's applications in branches you can access, newest first. */
export const fetchCustomerApplications = (customerId: string) =>
  apiFetch<{ items: ApplicationSummary[] }>(
    `tenant/customers/${encodeURIComponent(customerId)}/licence-applications`,
  );
