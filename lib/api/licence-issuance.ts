import { apiFetch } from "@/lib/api/client";
import type { ApplicationResponse } from "@/types/licence-application";
import type {
  CompleteApplicationInput,
  CorrectIssuanceInput,
  FinalizationReadiness,
  IssuanceOverview,
  RecordIssuanceInput,
  SignedLink,
} from "@/types/licence-issuance";

const appPath = (applicationId: string, suffix: string) =>
  `tenant/licence-applications/${encodeURIComponent(applicationId)}/${suffix}`;
const issuancePath = (issuanceId: string, suffix: string) =>
  `tenant/licence-issuances/${encodeURIComponent(issuanceId)}/${suffix}`;
const send = <T>(path: string, method: "POST" | "PUT", body: unknown) =>
  apiFetch<T>(path, { method, body: JSON.stringify(body) });

// ── Reads (APPLICATIONS_VIEW) ──────────────────────────────────────────────

/** The current record, every earlier one, the class facts and capabilities. */
export const fetchLicenceIssuance = (applicationId: string) =>
  apiFetch<IssuanceOverview>(appPath(applicationId, "licence-issuance"));

/** Label, blockers, open appointments, settlement and capabilities for the final step. */
export const fetchFinalizationReadiness = (applicationId: string) =>
  apiFetch<FinalizationReadiness>(appPath(applicationId, "finalization-readiness"));

/** A short-lived signed link to the copy (LICENCE_ISSUANCE_RECORD). Refetch; never store. */
export const fetchIssuanceFileLink = (issuanceId: string) => apiFetch<SignedLink>(issuancePath(issuanceId, "file"));

// ── Issuance commands (each returns the overview) ──────────────────────────

export const recordLicenceIssuance = (applicationId: string, input: RecordIssuanceInput) =>
  send<IssuanceOverview>(appPath(applicationId, "licence-issuance"), "POST", input);

export const attachIssuanceDocument = (issuanceId: string, fileId: string) =>
  send<IssuanceOverview>(issuancePath(issuanceId, "document"), "PUT", { fileId });

export const correctLicenceIssuance = (issuanceId: string, input: CorrectIssuanceInput) =>
  send<IssuanceOverview>(issuancePath(issuanceId, "correct"), "POST", input);

export const voidLicenceIssuance = (issuanceId: string, expectedVersion: number, reason: string) =>
  send<IssuanceOverview>(issuancePath(issuanceId, "void"), "POST", { expectedVersion, reason });

// ── Completion (APPLICATIONS_COMPLETE): returns the application ────────────

export const completeApplication = (applicationId: string, input: CompleteApplicationInput) =>
  send<ApplicationResponse>(appPath(applicationId, "complete"), "POST", input);
