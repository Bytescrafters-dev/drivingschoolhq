import { isValidCalendarDate } from "@/lib/dates";
import type {
  CompleteApplicationInput,
  CorrectIssuanceInput,
  FinalizationReadiness,
  IssuanceClassFact,
  IssuanceStageSummary,
  LicenceIssuance,
  RecordIssuanceInput,
} from "@/types/licence-issuance";

export const ISSUANCE_LIMITS = { reference: 100, notes: 1000, correctReason: 1000, voidReason: 500, completeNotes: 500, waiverReason: 500 };

const trimOrNull = (value: string) => value.trim() || null;

/** The collapsed line of the Licence issuance item. */
export const issuanceHeaderText = (summary: IssuanceStageSummary) =>
  summary.endorsementConfirmed
    ? `Endorsement recorded · ${summary.classCodes.join(", ")}`
    : "Endorsement not recorded";

/** Classes the endorsement must cover: every class not withdrawn. */
export const coveredClasses = (classes: IssuanceClassFact[]) => classes.filter((c) => c.classStatus !== "WITHDRAWN");

// ── The evidence form (record, and record & complete) ──────────────────────

export type EvidenceForm = {
  issuedDate: string;
  expiryDate: string;
  officialReference: string;
  notes: string;
  /** Per class id: the endorsed date when it differs from the issue date ("" = not given). */
  endorsed: Record<string, string>;
  confirmed: boolean;
};

export const emptyEvidence = (today: string): EvidenceForm => ({
  issuedDate: today,
  expiryDate: "",
  officialReference: "",
  notes: "",
  endorsed: {},
  confirmed: false,
});

export type EvidenceIssues = Partial<Record<"issuedDate" | "expiryDate" | "officialReference" | "notes" | "confirmed", string>> & {
  endorsed?: Record<string, string>;
};

type DatedClass = { applicationVehicleClassId: string; vehicleClassCode: string; practicalTestPassDate: string | null };

/** The backend's date rules, so most mistakes show next to their field. */
const dateIssues = (
  f: Pick<EvidenceForm, "issuedDate" | "expiryDate" | "endorsed">,
  classes: DatedClass[],
  today: string,
): EvidenceIssues => {
  const issues: EvidenceIssues = {};
  if (!isValidCalendarDate(f.issuedDate)) issues.issuedDate = "Enter the issue date";
  else if (f.issuedDate > today) issues.issuedDate = "The issue date can't be in the future";
  else {
    const late = classes.find((c) => c.practicalTestPassDate && c.practicalTestPassDate > f.issuedDate);
    if (late) issues.issuedDate = `Class ${late.vehicleClassCode} passed its practical test later (${late.practicalTestPassDate})`;
  }
  if (f.expiryDate) {
    if (!isValidCalendarDate(f.expiryDate)) issues.expiryDate = "Enter a valid date";
    else if (isValidCalendarDate(f.issuedDate) && f.expiryDate <= f.issuedDate) {
      issues.expiryDate = "The expiry must be after the issue date";
    }
  }
  const endorsed: Record<string, string> = {};
  for (const c of classes) {
    const value = f.endorsed[c.applicationVehicleClassId] ?? "";
    if (!value) continue;
    if (!isValidCalendarDate(value)) endorsed[c.applicationVehicleClassId] = "Enter a valid date";
    else if ((c.practicalTestPassDate && value < c.practicalTestPassDate) || (isValidCalendarDate(f.issuedDate) && value > f.issuedDate)) {
      endorsed[c.applicationVehicleClassId] = "Between the practical test pass and the issue date";
    }
  }
  if (Object.keys(endorsed).length) issues.endorsed = endorsed;
  return issues;
};

const textIssues = (f: Pick<EvidenceForm, "officialReference" | "notes">): EvidenceIssues => ({
  ...(f.officialReference.trim().length > ISSUANCE_LIMITS.reference ? { officialReference: "Up to 100 characters" } : {}),
  ...(f.notes.trim().length > ISSUANCE_LIMITS.notes ? { notes: "Up to 1000 characters" } : {}),
});

export const evidenceIssues = (f: EvidenceForm, classes: IssuanceClassFact[], today: string): EvidenceIssues => ({
  ...dateIssues(f, coveredClasses(classes), today),
  ...textIssues(f),
  ...(f.confirmed ? {} : { confirmed: "Confirm that the DMT endorsed the learner permit" }),
});

export const hasIssues = (issues: EvidenceIssues) => Object.keys(issues).length > 0;

/** Every covered class once; the default learner permit entitlement is linked by the server. */
export const evidenceInput = (f: EvidenceForm, classes: IssuanceClassFact[], requestId: string): RecordIssuanceInput => {
  const optional = (key: "expiryDate" | "officialReference" | "notes") => {
    const value = trimOrNull(f[key]);
    return value ? { [key]: value } : {};
  };
  return {
    requestId,
    confirmedEndorsedLearnerPermit: f.confirmed,
    issuedDate: f.issuedDate,
    ...optional("expiryDate"),
    ...optional("officialReference"),
    ...optional("notes"),
    classes: coveredClasses(classes).map((c) => {
      const endorsed = f.endorsed[c.applicationVehicleClassId];
      return { applicationVehicleClassId: c.applicationVehicleClassId, ...(endorsed ? { endorsedDate: endorsed } : {}) };
    }),
  };
};

// ── Correction ─────────────────────────────────────────────────────────────

export type CorrectionForm = Omit<EvidenceForm, "confirmed"> & { reason: string };

export const correctionFormOf = (i: LicenceIssuance): CorrectionForm => ({
  issuedDate: i.issuedDate,
  expiryDate: i.expiryDate ?? "",
  officialReference: i.officialReference ?? "",
  notes: i.notes ?? "",
  endorsed: Object.fromEntries(i.classes.map((c) => [c.applicationVehicleClassId, c.endorsedDate ?? ""])),
  reason: "",
});

export const correctionIssues = (f: CorrectionForm, i: LicenceIssuance, today: string): EvidenceIssues & { reason?: string } => {
  const issues: EvidenceIssues & { reason?: string } = { ...dateIssues(f, i.classes, today), ...textIssues(f) };
  const reason = f.reason.trim();
  if (!reason) issues.reason = "Give a reason";
  else if (reason.length > ISSUANCE_LIMITS.correctReason) issues.reason = "Up to 1000 characters";
  return issues;
};

/** Only what changed; a blanked optional field sends `null`. Null when nothing changed. */
export const correctionInput = (f: CorrectionForm, i: LicenceIssuance): CorrectIssuanceInput | null => {
  const patch: Omit<CorrectIssuanceInput, "expectedVersion" | "reason"> = {};
  if (f.issuedDate !== i.issuedDate) patch.issuedDate = f.issuedDate;
  if ((f.expiryDate || null) !== i.expiryDate) patch.expiryDate = f.expiryDate || null;
  if (trimOrNull(f.officialReference) !== i.officialReference) patch.officialReference = trimOrNull(f.officialReference);
  if (trimOrNull(f.notes) !== i.notes) patch.notes = trimOrNull(f.notes);
  const changedClasses = i.classes.filter(
    (c) => (f.endorsed[c.applicationVehicleClassId] || null) !== c.endorsedDate,
  );
  if (changedClasses.length) {
    // The same classes always; only changed dates are sent (others keep theirs).
    patch.classes = i.classes.map((c) =>
      changedClasses.includes(c)
        ? { applicationVehicleClassId: c.applicationVehicleClassId, endorsedDate: f.endorsed[c.applicationVehicleClassId] || null }
        : { applicationVehicleClassId: c.applicationVehicleClassId },
    );
  }
  if (Object.keys(patch).length === 0) return null;
  return { expectedVersion: i.version, reason: f.reason.trim(), ...patch };
};

/** "issuedDate: 2027-03-08 → 2027-03-09" lines for a CORRECTED event. */
export const issuanceEventChanges = (previous: unknown, next: unknown, labels: Record<string, string>): string[] => {
  if (!previous || !next || typeof previous !== "object" || typeof next !== "object") return [];
  const before = previous as Record<string, unknown>;
  const after = next as Record<string, unknown>;
  const show = (v: unknown) => (v === null || v === undefined || v === "" ? "—" : typeof v === "object" ? "changed" : String(v));
  return Object.keys(after)
    .filter((k) => k in labels && JSON.stringify(before[k]) !== JSON.stringify(after[k]))
    .map((k) => `${labels[k]}: ${show(before[k])} → ${show(after[k])}`);
};

// ── Completion ─────────────────────────────────────────────────────────────

/**
 * The complete body for a mode. The financial sequence (finance viewers only) comes from the
 * readiness just shown; a waiver also sends the disposition and its reason.
 */
export const completeInput = ({
  mode,
  readiness,
  notes,
  waiverReason,
  evidence,
}: {
  mode: "confirm" | "waive" | "record";
  readiness: FinalizationReadiness;
  notes: string;
  waiverReason: string;
  evidence?: RecordIssuanceInput;
}): CompleteApplicationInput => {
  const sequence = readiness.financialSettlement.financialSequence;
  const issuanceId = readiness.issuance.endorsementConfirmed ? readiness.issuance.issuanceId : undefined;
  return {
    ...(mode !== "record" && issuanceId ? { licenceIssuanceId: issuanceId } : {}),
    ...(trimOrNull(notes) ? { notes: notes.trim() } : {}),
    ...(sequence !== undefined ? { expectedFinancialSequence: sequence } : {}),
    ...(mode === "waive" ? { financialDisposition: "WAIVE_OUTSTANDING" as const, financialReason: waiverReason.trim() } : {}),
    ...(mode === "record" && evidence ? { evidence } : {}),
  };
};
