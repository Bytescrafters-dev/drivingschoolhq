import type { ApiError } from "@/lib/api/client";

/**
 * Warnings staff may knowingly go ahead with (theory and practical training,
 * and scheduling the official practical test).
 * 409 TRAINING_ACKNOWLEDGEMENT_REQUIRED / TRAINING_WARNINGS_CHANGED (and the
 * PRACTICAL_TEST_ pair) carry
 * `{ acknowledgementRequired, warnings: { code, message, ...details }[], fingerprint }`;
 * the same request is sent again with `acknowledgement`.
 */
export type TrainingWarning = { code: string; message: string } & Record<string, unknown>;

/** Sent back with the repeated request. */
export type WarningAcknowledgement = { warnings: string[]; fingerprint: string };

export type PendingWarnings = {
  warnings: TrainingWarning[];
  fingerprint: string;
  /** The facts changed since the last list was accepted. */
  changed: boolean;
};

export const ACKNOWLEDGEMENT_CODES = [
  "TRAINING_ACKNOWLEDGEMENT_REQUIRED",
  "TRAINING_WARNINGS_CHANGED",
  "PRACTICAL_TEST_ACKNOWLEDGEMENT_REQUIRED",
  "PRACTICAL_TEST_WARNINGS_CHANGED",
] as const;

/** The warnings to show for a 409, or null when the error is something else. */
export const pendingWarningsOf = (error: unknown): PendingWarnings | null => {
  const e = error as Partial<ApiError> | null | undefined;
  if (!e || e.status !== 409 || !ACKNOWLEDGEMENT_CODES.includes(e.code as (typeof ACKNOWLEDGEMENT_CODES)[number])) {
    return null;
  }
  const d = e.details as { warnings?: unknown; fingerprint?: unknown } | null | undefined;
  if (!d || typeof d.fingerprint !== "string" || !Array.isArray(d.warnings)) return null;
  const warnings = d.warnings.filter(
    (w): w is TrainingWarning =>
      Boolean(w) && typeof w === "object" && typeof (w as { code?: unknown }).code === "string",
  );
  if (warnings.length === 0) return null;
  return {
    warnings: warnings.map((w) => ({ ...w, message: typeof w.message === "string" ? w.message : "" })),
    fingerprint: d.fingerprint,
    changed: e.code === "TRAINING_WARNINGS_CHANGED" || e.code === "PRACTICAL_TEST_WARNINGS_CHANGED",
  };
};

/** Shown in the warnings dialog, not as a form error. */
export const isAcknowledgementError = (error: unknown) => pendingWarningsOf(error) !== null;

/** Every code shown, and the fingerprint. */
export const acknowledgementOf = (pending: PendingWarnings): WarningAcknowledgement => ({
  warnings: [...new Set(pending.warnings.map((w) => w.code))],
  fingerprint: pending.fingerprint,
});

/** Spread into a request body (nothing when there's no answer). */
export const withAcknowledgement = (answer: WarningAcknowledgement | null | undefined) =>
  answer ? { acknowledgement: answer } : {};

export const TRAINING_WARNING_TITLES: Record<string, string> = {
  INSTRUCTOR_SCHEDULE_OVERLAP: "The instructor has other training then",
  APPLICANT_SCHEDULE_OVERLAP: "The applicant has other training then",
  SESSION_CAPACITY_EXCEEDED: "Over the session's capacity",
  CAPACITY_BELOW_ENROLMENT: "Capacity below the bookings",
  CAPACITY_INCREASED_AFTER_ACCEPTANCE: "Capacity raised after the instructor accepted",
  UNUSUAL_START_TIME: "Unusual start time",
  DRIVING_READINESS_REVIEW: "Driving conditions to review",
  PRACTICAL_TRAINING_INCOMPLETE: "Practical training not completed",
  WRITTEN_TEST_NOT_PASSED: "No written test pass recorded",
};

/** A heading for a warning (its code when unknown). */
export const warningTitle = (code: string) => TRAINING_WARNING_TITLES[code] ?? code.replace(/_/g, " ").toLowerCase();
