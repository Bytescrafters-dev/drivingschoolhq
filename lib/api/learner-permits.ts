import { apiFetch } from "@/lib/api/client";
import type {
  ContinuityInput,
  CorrectPermitInput,
  EntitlementInput,
  FeeInput,
  PermitCommandResult,
  PermitOverview,
  RecordPermitInput,
  SignedLink,
  StatusChangeInput,
  SubsequentPermitInput,
} from "@/types/learner-permit";

const BASE = "tenant/learner-permits";
const appPath = (applicationId: string, suffix = "") =>
  `tenant/licence-applications/${encodeURIComponent(applicationId)}/learner-permits${suffix}`;
const permitPath = (permitId: string, suffix = "") => `${BASE}/${encodeURIComponent(permitId)}${suffix}`;
const entitlementPath = (entitlementId: string, suffix: string) =>
  `${BASE}/entitlements/${encodeURIComponent(entitlementId)}${suffix}`;
const post = (path: string, body: unknown) =>
  apiFetch<PermitCommandResult>(path, { method: "POST", body: JSON.stringify(body) });

// ── Reads ──────────────────────────────────────────────────────────────────

/** Summary, per-class readiness for the date, permits and capabilities (LEARNER_PERMIT_VIEW). */
export const fetchLearnerPermits = (applicationId: string, date: string) =>
  apiFetch<PermitOverview>(appPath(applicationId, `?${new URLSearchParams({ date })}`));

/** A short-lived signed link to the copy (LEARNER_PERMIT_MANAGE). Refetch; never store. */
export const fetchPermitFileLink = (permitId: string) => apiFetch<SignedLink>(permitPath(permitId, "/file"));

// ── Commands (each returns today's overview) ───────────────────────────────

export const recordLearnerPermit = (applicationId: string, input: RecordPermitInput) =>
  post(appPath(applicationId), input);

/** The DMT endorsed more classes on the same document. */
export const addPermitEntitlements = (permitId: string, entitlements: EntitlementInput[]) =>
  post(permitPath(permitId, "/entitlements"), { entitlements });

/** Replacement, extension or reissue. */
export const recordSubsequentPermit = (permitId: string, input: SubsequentPermitInput) =>
  post(permitPath(permitId, "/subsequent"), input);

export const confirmPermitContinuity = (entitlementId: string, input: ContinuityInput) =>
  post(entitlementPath(entitlementId, "/confirm-continuity"), input);

export const reconfirmEntitlement = (entitlementId: string, reason: string) =>
  post(entitlementPath(entitlementId, "/reconfirm"), { reason });

export const attachPermitFile = (permitId: string, fileId: string) => post(permitPath(permitId, "/file"), { fileId });

export const addPermitFee = (permitId: string, input: FeeInput) => post(permitPath(permitId, "/fee"), input);

export const correctLearnerPermit = (permitId: string, input: CorrectPermitInput) =>
  post(permitPath(permitId, "/correct"), input);

export const recordPermitStatusChange = (permitId: string, input: StatusChangeInput) =>
  post(permitPath(permitId, "/record-status-change"), input);

export const voidLearnerPermit = (permitId: string, reason: string) => post(permitPath(permitId, "/void"), { reason });
