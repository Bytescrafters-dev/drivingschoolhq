import { lkrToCents } from "@/lib/utils";
import { OPEN_STATUSES } from "@/shared/constants/licence-applications";
import { COST_PATTERN } from "@/shared/constants/vehicles";
import type {
  AdvancePaymentInput,
  ApplicationListFilters,
  FinancialDisposition,
  FinancialSummary,
  ApplicationDocument,
  ApplicationStage,
  CollectionInput,
  DocumentFile,
  DocumentHistoryKind,
  DocumentProgress,
  Guideline,
  AcknowledgementItem,
  HistoryItem,
  LedgerHistoryItem,
  PriceHistoryItem,
  PackagePriceInput,
  PaymentMethod,
  ApplicationStatus,
  EligibilityRule,
  ExistingLicence,
  ExistingLicenceInput,
} from "@/types/licence-application";

const VALID_STATUS_FILTERS = new Set([
  "ALL",
  "OPEN",
  "CLOSED",
  "DRAFT",
  "ACTIVE",
  "ON_HOLD",
  "COMPLETED",
  "REJECTED",
  "CANCELLED",
  "ABANDONED",
]);

/** True for a value the list API accepts (others return 400). */
export const isStatusFilter = (value: string | null): boolean =>
  value !== null && VALID_STATUS_FILTERS.has(value);

/**
 * Query string for the application list. `status` is always sent (the UI
 * defaults to OPEN, the API to ALL); defaults of the rest are omitted; a
 * search under 2 characters isn't sent.
 */
export const applicationListQuery = (filters: ApplicationListFilters): string => {
  const params = new URLSearchParams();
  params.set("status", filters.status);
  if (filters.applicationTypeId) {
    params.set("applicationTypeId", filters.applicationTypeId);
  }
  if (filters.vehicleClassCode) params.set("vehicleClassCode", filters.vehicleClassCode);
  const search = filters.search.trim();
  if (search.length >= 2) params.set("search", search.slice(0, 100));
  if (filters.sort !== "createdAt") params.set("sort", filters.sort);
  params.set("page", String(Math.max(1, filters.page)));
  params.set("pageSize", String(Math.min(Math.max(1, filters.pageSize), 100)));
  return params.toString();
};

export const isOpenStatus = (status: ApplicationStatus) =>
  OPEN_STATUSES.includes(status);

/** A customer has at most one open application; returns it if listed. */
export const openApplicationOf = <T extends { status: ApplicationStatus }>(
  items: readonly T[],
): T | null => items.find((a) => isOpenStatus(a.status)) ?? null;

/**
 * Who may close an application: a DRAFT can be cancelled with MANAGE;
 * ACTIVE/ON_HOLD cancel and any abandon need ADMIN. Closed ones: nobody.
 */
export const closePermissions = (
  status: ApplicationStatus,
  { canManage, canAdmin }: { canManage: boolean; canAdmin: boolean },
) => {
  if (!isOpenStatus(status)) return { canCancel: false, canAbandon: false };
  return {
    canCancel: status === "DRAFT" ? canManage || canAdmin : canAdmin,
    canAbandon: canAdmin,
  };
};

/** Guidelines that apply to the selected classes (empty = every class). */
export const rulesForClasses = (
  rules: EligibilityRule[],
  selectedCodes: string[],
): EligibilityRule[] =>
  rules
    .filter(
      (rule) =>
        rule.vehicleClasses.length === 0 ||
        rule.vehicleClasses.some((c) => selectedCodes.includes(c.code)),
    )
    .sort((a, b) => a.sortOrder - b.sortOrder);

const num = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) ? value : null;
const codes = (value: unknown) =>
  Array.isArray(value) ? value.filter((c): c is string => typeof c === "string") : [];
const orList = (list: string[]) =>
  list.length <= 1
    ? list.join("")
    : `${list.slice(0, -1).join(", ")} or ${list[list.length - 1]}`;
const plural = (n: number, unit: string) => `${n} ${unit}${n === 1 ? "" : "s"}`;

/**
 * A short reading of the rule's parameters, shown under the backend title.
 * Null when there's nothing to add (or the parameters aren't recognised).
 */
export const describeRule = (rule: Pick<EligibilityRule, "ruleType" | "parameters">) => {
  const p = rule.parameters ?? {};
  switch (rule.ruleType) {
    case "MINIMUM_AGE": {
      const years = num(p.years);
      return years === null ? null : `At least ${plural(years, "year")} old`;
    }
    case "MINIMUM_HEIGHT": {
      const cm = num(p.centimetres);
      return cm === null ? null : `At least ${cm} cm tall`;
    }
    case "EXISTING_LICENCE_REQUIRED":
      return "Holds a driving licence";
    case "EXISTING_VEHICLE_CLASS_REQUIRED": {
      const any = codes(p.anyOfClassCodes);
      return any.length ? `Holds class ${orList(any)}` : null;
    }
    case "MINIMUM_LICENCE_HOLDING_PERIOD": {
      const months = num(p.months);
      const qualifying = codes(p.qualifyingClassCodes);
      if (months === null) return null;
      return qualifying.length
        ? `Has held class ${orList(qualifying)} for ${plural(months, "month")}`
        : `Has held a licence for ${plural(months, "month")}`;
    }
    case "MINIMUM_PERMIT_HOLDING_PERIOD": {
      const months = num(p.months);
      return months === null ? null : `Learner permit held for ${plural(months, "month")}`;
    }
    case "MAXIMUM_PERMIT_VALIDITY": {
      const months = num(p.months);
      return months === null ? null : `Learner permit valid for up to ${plural(months, "month")}`;
    }
    case "MAXIMUM_MEDICAL_CERTIFICATE_AGE": {
      const months = num(p.months);
      return months === null
        ? null
        : `Medical certificate under ${plural(months, "month")} old`;
    }
    default:
      return null;
  }
};

/** Form shape for the existing-licence section (all optional strings). */
export type ExistingLicenceForm = {
  licenceNumber: string;
  currentCardIssuedAt: string;
  expiresAt: string;
  classes: { vehicleClassCode: string; firstObtainedAt: string }[];
};

export const emptyExistingLicence = (): ExistingLicenceForm => ({
  licenceNumber: "",
  currentCardIssuedAt: "",
  expiresAt: "",
  classes: [],
});

export const existingLicenceToForm = (
  licence: ExistingLicence | null,
): ExistingLicenceForm =>
  licence
    ? {
        licenceNumber: licence.licenceNumber ?? "",
        currentCardIssuedAt: licence.currentCardIssuedAt ?? "",
        expiresAt: licence.expiresAt ?? "",
        classes: licence.classes.map((c) => ({
          vehicleClassCode: c.vehicleClass.code,
          firstObtainedAt: c.firstObtainedAt ?? "",
        })),
      }
    : emptyExistingLicence();

/**
 * Payload for the existing licence: empty fields are omitted (unknown is
 * fine). Returns null when nothing at all was entered.
 */
export const existingLicenceToInput = (
  form: ExistingLicenceForm,
): ExistingLicenceInput | null => {
  const input: ExistingLicenceInput = {};
  const number = form.licenceNumber.trim();
  if (number) input.licenceNumber = number;
  if (form.currentCardIssuedAt) input.currentCardIssuedAt = form.currentCardIssuedAt;
  if (form.expiresAt) input.expiresAt = form.expiresAt;
  const classes = form.classes
    .filter((c) => c.vehicleClassCode)
    .map((c) =>
      c.firstObtainedAt
        ? { vehicleClassCode: c.vehicleClassCode, firstObtainedAt: c.firstObtainedAt }
        : { vehicleClassCode: c.vehicleClassCode },
    );
  if (classes.length) input.classes = classes;
  return Object.keys(input).length ? input : null;
};

/** Same codes, ignoring order. */
export const sameCodes = (a: string[], b: string[]) =>
  a.length === b.length && [...a].sort().join() === [...b].sort().join();

/**
 * Problems with an existing-licence form (all fields are optional):
 * valid dates; card issue and first-obtained dates not in the future;
 * expiry after issue; each held class once.
 */
export const existingLicenceIssues = (
  form: ExistingLicenceForm,
  today: string,
  isValidDate: (v: string) => boolean,
): { path: (string | number)[]; message: string }[] => {
  const issues: { path: (string | number)[]; message: string }[] = [];
  const checkDate = (value: string, path: (string | number)[], notFuture: boolean) => {
    if (!value) return;
    if (!isValidDate(value)) issues.push({ path, message: "Enter a valid date" });
    else if (notFuture && value > today) issues.push({ path, message: "Can't be in the future" });
  };
  checkDate(form.currentCardIssuedAt, ["currentCardIssuedAt"], true);
  checkDate(form.expiresAt, ["expiresAt"], false);
  if (
    form.currentCardIssuedAt &&
    form.expiresAt &&
    isValidDate(form.currentCardIssuedAt) &&
    isValidDate(form.expiresAt) &&
    form.expiresAt <= form.currentCardIssuedAt
  ) {
    issues.push({ path: ["expiresAt"], message: "Must be after the issue date" });
  }
  if (form.licenceNumber.trim().length > 50) {
    issues.push({ path: ["licenceNumber"], message: "At most 50 characters" });
  }
  const seen = new Set<string>();
  form.classes.forEach((c, i) => {
    if (!c.vehicleClassCode) {
      issues.push({ path: ["classes", i, "vehicleClassCode"], message: "Choose a class" });
    } else if (seen.has(c.vehicleClassCode)) {
      issues.push({ path: ["classes", i, "vehicleClassCode"], message: "Already listed" });
    }
    seen.add(c.vehicleClassCode);
    checkDate(c.firstObtainedAt, ["classes", i, "firstObtainedAt"], true);
  });
  return issues;
};

// ── Money (9C) ─────────────────────────────────────────────────────────────
// Amounts stay decimal strings. Comparisons go through integer cents, never
// floats; totals always come from the backend.

/** Why an amount is invalid, or null. Digits with up to 2 decimals only. */
export const amountIssue = (
  value: string,
  { allowZero }: { allowZero: boolean },
): string | null => {
  const v = value.trim();
  if (!v) return "Enter the amount";
  if (v.includes(",")) return "Leave out the commas, e.g. 25000";
  if (!COST_PATTERN.test(v)) return "Use digits with up to 2 decimals, e.g. 25000 or 25000.50";
  if (v.replace(/^0+/, "").length > 12) return "That amount is too large";
  if (!allowZero && lkrToCents(v) === 0) return "Must be more than 0";
  return null;
};

/** -1, 0 or 1 by value; null when either amount is malformed. */
export const compareAmounts = (a: string, b: string): -1 | 0 | 1 | null => {
  const x = lkrToCents(a);
  const y = lkrToCents(b);
  if (x === null || y === null) return null;
  return x === y ? 0 : x < y ? -1 : 1;
};

export const isZeroAmount = (value: string) => lkrToCents(value) === 0;
export const isPositiveAmount = (value: string) => (lkrToCents(value) ?? 0) > 0;

/** A run of 13–19 digits (spaces/dashes allowed): probably a card number. */
export const looksLikeCardNumber = (value: string) =>
  /(?:\d[ -]?){12,18}\d/.test(value);

const optional = (value: string) => {
  const v = value.trim();
  return v ? v : undefined;
};

export const packageToInput = (amount: string, notes: string): PackagePriceInput => {
  const n = optional(notes);
  return { amount: amount.trim(), ...(n ? { notes: n } : {}) };
};

export type AdvanceForm = {
  amount: string;
  method: PaymentMethod | "";
  /** datetime-local value (the browser's local time). */
  receivedAt: string;
  referenceNumber: string;
  notes: string;
};

/** The advance to send; `undefined` when nothing (or 0) was paid. */
export const advanceToInput = (form: AdvanceForm): AdvancePaymentInput | undefined => {
  if (!isPositiveAmount(form.amount.trim()) || !form.method) return undefined;
  const reference = optional(form.referenceNumber);
  const notes = optional(form.notes);
  return {
    amount: form.amount.trim(),
    method: form.method,
    receivedAt: new Date(form.receivedAt).toISOString(),
    ...(reference ? { referenceNumber: reference } : {}),
    ...(notes ? { notes } : {}),
  };
};

/**
 * What the close dialog asks about money: nothing, the outstanding amount
 * (keep as owed, or waive) or the customer's credit (refund later).
 */
export type ClosingBalance =
  | { kind: "none" }
  | { kind: "outstanding"; amount: string; choices: FinancialDisposition[] }
  | { kind: "credit"; amount: string; choices: FinancialDisposition[] };

export const closingBalance = (summary: FinancialSummary | null | undefined): ClosingBalance => {
  if (!summary || summary.settlement === "UNINITIALIZED") return { kind: "none" };
  if (isPositiveAmount(summary.outstanding)) {
    return {
      kind: "outstanding",
      amount: summary.outstanding,
      choices: ["KEEP_RECEIVABLE", "WAIVE_OUTSTANDING"],
    };
  }
  if (isPositiveAmount(summary.credit)) {
    return { kind: "credit", amount: summary.credit, choices: ["CREDIT_REFUND_PENDING"] };
  }
  return { kind: "none" };
};

/** Classes to add and withdraw to get from `current` to `next`. */
export const amendmentDiff = (current: string[], next: string[]) => ({
  add: next.filter((code) => !current.includes(code)),
  withdraw: current.filter((code) => !next.includes(code)),
});

// ── Financial history ──────────────────────────────────────────────────────

/** One timeline row: an item, plus the price change of a class amendment. */
export type HistoryRow = {
  item: HistoryItem;
  /** CLASS_AMENDMENT only: its linked PRICE_REVISED (shown together). */
  revision: PriceHistoryItem | null;
  /** PAYMENT / REFUND / WAIVER that a later REVERSAL cancelled. */
  reversed: boolean;
  /** REVERSAL only: the entry it cancels, when listed. */
  reverses: LedgerHistoryItem | null;
};

const isLedger = (item: HistoryItem): item is LedgerHistoryItem =>
  item.kind === "PAYMENT" ||
  item.kind === "REFUND" ||
  item.kind === "WAIVER" ||
  item.kind === "REVERSAL";

/**
 * Rows in the backend's order. A class amendment's price revision folds into
 * the amendment's row; reversed entries are marked.
 */
export const groupHistory = (items: HistoryItem[]): HistoryRow[] => {
  const revisionByAmendment = new Map<string, PriceHistoryItem>();
  const ledgerById = new Map<string, LedgerHistoryItem>();
  const reversedIds = new Set<string>();
  for (const item of items) {
    if (item.kind === "PRICE_REVISED" && item.classAmendmentId) {
      revisionByAmendment.set(item.classAmendmentId, item);
    }
    if (isLedger(item)) {
      ledgerById.set(item.id, item);
      if (item.kind === "REVERSAL" && item.reversesEntryId) reversedIds.add(item.reversesEntryId);
    }
  }
  const rows: HistoryRow[] = [];
  for (const item of items) {
    // Shown inside its amendment (when that amendment is listed).
    if (item.kind === "PRICE_REVISED" && item.classAmendmentId) {
      const linked = items.some((i) => i.kind === "CLASS_AMENDMENT" && i.id === item.classAmendmentId);
      if (linked) continue;
    }
    rows.push({
      item,
      revision: item.kind === "CLASS_AMENDMENT" ? (revisionByAmendment.get(item.id) ?? null) : null,
      reversed: isLedger(item) && item.kind !== "REVERSAL" && reversedIds.has(item.id),
      reverses:
        item.kind === "REVERSAL" && item.reversesEntryId
          ? (ledgerById.get(item.reversesEntryId) ?? null)
          : null,
    });
  }
  return rows;
};

/** Payments, refunds and waivers not yet reversed (waivers also need WAIVE). */
export const canReverseRow = (
  row: HistoryRow,
  { canCorrect, canWaive }: { canCorrect: boolean; canWaive: boolean },
): boolean => {
  const kind = row.item.kind;
  if (!canCorrect || row.reversed) return false;
  if (kind === "WAIVER") return canWaive;
  return kind === "PAYMENT" || kind === "REFUND";
};

/** The flat money form used by Record payment and Refund. */
export type MoneyForm = {
  amount: string;
  method: PaymentMethod | "";
  /** datetime-local value. */
  occurredAt: string;
  referenceNumber: string;
  notes: string;
  reason: string;
};

/** Common fields of a payment/refund body; null if the form is incomplete. */
export const moneyFields = (form: MoneyForm) => {
  if (!isPositiveAmount(form.amount.trim()) || !form.method) return null;
  const reference = optional(form.referenceNumber);
  const notes = optional(form.notes);
  return {
    amount: form.amount.trim(),
    method: form.method,
    at: new Date(form.occurredAt).toISOString(),
    ...(reference ? { referenceNumber: reference } : {}),
    ...(notes ? { notes } : {}),
  };
};

// ── Detail tabs ────────────────────────────────────────────────────────────

export type DetailTab = "overview" | "payments" | "stages" | "guidelines" | "documents";

/** `?tab=` value to show: unknown or hidden tabs fall back to overview. */
export const resolveDetailTab = (raw: string | null, visible: DetailTab[]): DetailTab =>
  raw && (visible as string[]).includes(raw) ? (raw as DetailTab) : "overview";

// ── Stages (9D) ────────────────────────────────────────────────────────────

export type StageGroups = {
  shared: ApplicationStage[];
  /** One group per class, in the backend's order. */
  classes: { vehicleClass: NonNullable<ApplicationStage["vehicleClass"]>; stages: ApplicationStage[] }[];
};

export const groupStages = (stages: ApplicationStage[]): StageGroups => {
  const shared: ApplicationStage[] = [];
  const byClass = new Map<string, StageGroups["classes"][number]>();
  for (const stage of stages) {
    if (!stage.vehicleClass) {
      shared.push(stage);
      continue;
    }
    const key = stage.vehicleClass.applicationVehicleClassId;
    const group = byClass.get(key) ?? { vehicleClass: stage.vehicleClass, stages: [] };
    group.stages.push(stage);
    byClass.set(key, group);
  }
  return { shared, classes: [...byClass.values()] };
};

/**
 * Conditional stages can be confirmed (again); theory training follows the
 * written test, and a withdrawn class's stages are frozen.
 */
export const canConfirmStage = (stage: ApplicationStage) =>
  stage.configuredApplicability === "CONDITIONAL" &&
  stage.stageType !== "THEORY_TRAINING" &&
  stage.vehicleClass?.status !== "WITHDRAWN";

/** Stages still waiting for the DMT's answer (withdrawn classes ignored). */
export const stagesToConfirm = (stages: ApplicationStage[]) =>
  stages.filter((s) => s.needsDetermination && s.vehicleClass?.status !== "WITHDRAWN").length;

// ── Guideline review (9D) ──────────────────────────────────────────────────

/** Unique per guideline and scope (a class guideline appears once per class). */
export const guidelineKey = (g: { rule: { id: string }; scope: { key: string } } | AcknowledgementItem) =>
  "rule" in g ? `${g.rule.id}|${g.scope.key}` : `${g.ruleId}|${g.scopeKey}`;

/** Needs a (new) acknowledgement before activation. */
export const needsReview = (g: Guideline) =>
  g.requiresAcknowledgement && g.acknowledgement.status !== "CURRENT";

/** The items to send, with the fingerprints as displayed. */
export const acknowledgementItems = (
  guidelines: Guideline[],
  selected: ReadonlySet<string>,
): AcknowledgementItem[] =>
  guidelines
    .filter((g) => selected.has(guidelineKey(g)))
    .map((g) => ({ ruleId: g.rule.id, scopeKey: g.scope.key, fingerprint: g.fingerprint }));

/** Keys from `details.stale` of ELIGIBILITY_REVIEW_STALE. */
export const staleKeys = (details: unknown): Set<string> => {
  const stale = (details as { stale?: unknown } | null | undefined)?.stale;
  if (!Array.isArray(stale)) return new Set();
  return new Set(
    stale
      .filter(
        (s): s is AcknowledgementItem =>
          typeof s === "object" && s !== null && typeof s.ruleId === "string" && typeof s.scopeKey === "string",
      )
      .map((s) => guidelineKey(s)),
  );
};

const humanize = (key: string) =>
  key.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^./, (c) => c.toUpperCase()).toLowerCase();

/**
 * The evidence in words: "Age 17 years", "Height 152 cm", "Held since
 * 2023-04-01 · 34 months". Unknown keys are listed plainly.
 */
export const describeObserved = (
  observed: Record<string, unknown> | null,
  formatDate: (value: string) => string = (v) => v,
): string[] => {
  if (!observed) return [];
  const parts: string[] = [];
  const used = new Set<string>();
  const n = (k: string) => (typeof observed[k] === "number" ? (observed[k] as number) : null);
  if (n("ageYears") !== null) {
    parts.push(`Age ${plural(n("ageYears") as number, "year")}`);
    used.add("ageYears");
  }
  if (n("heightCm") !== null) {
    parts.push(`Height ${n("heightCm")} cm`);
    used.add("heightCm");
  }
  if (typeof observed.qualifyingSince === "string") {
    parts.push(`Held since ${formatDate(observed.qualifyingSince)}`);
    used.add("qualifyingSince");
  }
  if (n("monthsHeld") !== null) {
    parts.push(plural(n("monthsHeld") as number, "month") + " held");
    used.add("monthsHeld");
  }
  for (const [key, value] of Object.entries(observed)) {
    if (used.has(key) || value === null || value === undefined) continue;
    if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
      parts.push(`${humanize(key)}: ${typeof value === "boolean" ? (value ? "yes" : "no") : value}`);
    } else if (Array.isArray(value) && value.every((v) => typeof v === "string")) {
      parts.push(`${humanize(key)}: ${value.join(", ") || "none"}`);
    }
  }
  return parts;
};

/** For UNKNOWN results: what to add, and where. */
export const missingInformation = (
  g: Pick<Guideline, "outcome" | "referenceDate"> & { rule: Pick<Guideline["rule"], "ruleType" | "evaluationPoint"> },
): { text: string; fix: "customer" | "dmtDate" | "existingLicence" | null } | null => {
  if (g.outcome !== "UNKNOWN") return null;
  if (g.rule.ruleType === "MINIMUM_HEIGHT") {
    return { text: "Height isn't recorded. Add it to the customer, then refresh the applicant details.", fix: "customer" };
  }
  if (g.rule.evaluationPoint === "DMT_APPLICATION" && !g.referenceDate) {
    return { text: "Enter the date lodged with the DMT.", fix: "dmtDate" };
  }
  if (
    g.rule.ruleType === "MINIMUM_LICENCE_HOLDING_PERIOD" ||
    g.rule.ruleType === "EXISTING_VEHICLE_CLASS_REQUIRED" ||
    g.rule.ruleType === "EXISTING_LICENCE_REQUIRED"
  ) {
    return { text: "Add the existing licence, with the date each class was first obtained.", fix: "existingLicence" };
  }
  return { text: "Some information needed for this check is missing.", fix: null };
};

// ── Activation (9D) ────────────────────────────────────────────────────────

export type ReadinessItem = {
  key: "price" | "photo" | "guidelines";
  /** null = we can't tell (e.g. no finance access): the backend decides. */
  done: boolean | null;
};

/** What activation checks, in the backend's order: price, photo, guidelines. */
export const activationReadiness = ({
  settlement,
  hasPhoto,
  acknowledgementsMissing,
}: {
  settlement: FinancialSummary["settlement"] | null;
  hasPhoto: boolean;
  acknowledgementsMissing: number | null;
}) => {
  const items: ReadinessItem[] = [
    { key: "price", done: settlement === null ? null : settlement !== "UNINITIALIZED" },
    { key: "photo", done: hasPhoto },
    { key: "guidelines", done: acknowledgementsMissing === null ? null : acknowledgementsMissing === 0 },
  ];
  return { items, blocked: items.some((i) => i.done === false) };
};

/** Keys of `details.missing` from APPLICATION_ACKNOWLEDGEMENT_REQUIRED. */
export const missingAcknowledgementKeys = (details: unknown): Set<string> => {
  const missing = (details as { missing?: unknown } | null | undefined)?.missing;
  if (!Array.isArray(missing)) return new Set();
  return new Set(
    missing
      .filter(
        (m): m is { ruleId: string; scopeKey: string } =>
          typeof m === "object" && m !== null && typeof m.ruleId === "string" && typeof m.scopeKey === "string",
      )
      .map((m) => `${m.ruleId}|${m.scopeKey}`),
  );
};

// ── Documents (9E) ─────────────────────────────────────────────────────────

/** "Required documents: 2 of 3 collected" (scans never count as collected). */
export const documentProgressText = (p: DocumentProgress) =>
  p.required === 0
    ? "No required documents"
    : `Required documents: ${p.requiredCollected} of ${p.required} collected`;

/** A full scan record (managers) vs `{ attachedAt }` only (everyone else). */
export const isFullFile = (file: ApplicationDocument["file"]): file is DocumentFile =>
  file !== null && "fileId" in file;

export const DOCUMENT_HISTORY_LABELS: Record<DocumentHistoryKind, string> = {
  ADDED: "Added",
  COLLECTED: "Collected",
  UNCOLLECTED: "Marked not collected",
  FILE_ATTACHED: "Scan attached",
  FILE_REMOVED: "Scan removed",
  REMOVED: "Removed",
};

/** Body for marking collected (optional note) or not (reason required). */
export const collectionInput = (collected: boolean, text: string): CollectionInput | null => {
  const value = text.trim();
  if (collected) return value ? { collected: true, notes: value } : { collected: true };
  return value ? { collected: false, reason: value } : null;
};

// ── Document scans (9E) ────────────────────────────────────────────────────

export const DOCUMENT_FILE_MAX_BYTES = 10 * 1024 * 1024;
export const DOCUMENT_FILE_TYPES = ["application/pdf", "image/jpeg", "image/png"] as const;
export type DocumentFileType = (typeof DOCUMENT_FILE_TYPES)[number];
export const DOCUMENT_FILE_ACCEPT = DOCUMENT_FILE_TYPES.join(",");

const EXTENSION_TYPES: Record<string, DocumentFileType> = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
};

/** The browser's type, or one inferred from the extension; null if not allowed. */
export const documentContentType = (file: { type: string; name: string }): DocumentFileType | null => {
  if ((DOCUMENT_FILE_TYPES as readonly string[]).includes(file.type)) return file.type as DocumentFileType;
  if (file.type) return null;
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  return EXTENSION_TYPES[ext] ?? null;
};

/** Why a chosen file can't be uploaded, or null. The backend checks the content too. */
export const documentFileIssue = (file: { type: string; name: string; size: number }): string | null => {
  if (!documentContentType(file)) return "Choose a PDF, JPEG or PNG file.";
  if (file.size === 0) return "That file is empty.";
  if (file.size > DOCUMENT_FILE_MAX_BYTES) return "Choose a file under 10 MB.";
  return null;
};

/** "1.2 MB", "340 KB". */
export const formatFileSize = (bytes: number) =>
  bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;

/** Upload errors in document wording (the shared copy talks about photos). */
export const documentUploadMessage = (code: string | undefined): string | null => {
  switch (code) {
    case "FILE_TYPE_NOT_ALLOWED":
    case "FILE_TOO_LARGE":
      return "Choose a PDF, JPEG or PNG under 10 MB.";
    case "FILE_TYPE_MISMATCH":
      return "The file's content doesn't match its type. Save it again as a PDF, JPEG or PNG.";
    case "STORAGE_UPLOAD_FAILED":
      return "The scan couldn't be uploaded. Check your connection and try again.";
    case "FILE_STORAGE_UNAVAILABLE":
      return "File storage is temporarily unavailable. Try again.";
    case "FILE_NOT_UPLOADED":
    case "FILE_ALREADY_USED":
    case "FILE_NOT_FOUND":
    case "FILE_SIZE_MISMATCH":
      return "The upload didn't go through. Try again.";
    default:
      return null;
  }
};

// ── Student Training ID: scan / lookup ────────────────────────────────────

const APPLICATION_NUMBER = /^LA-\d+$/i;

/**
 * One field for everything: a typed number ("LA-000123", any case) is a
 * number lookup; anything else (camera or USB scanner text) is sent as the
 * QR code exactly as read. Empty → null.
 */
export const scanLookupInput = (
  text: string,
): { applicationNumber: string } | { code: string } | null => {
  const value = text.trim();
  if (!value) return null;
  return APPLICATION_NUMBER.test(value)
    ? { applicationNumber: value.toUpperCase() }
    : { code: value };
};

/** Scan-specific wording; null = use the shared message. */
export const scanErrorMessage = (code: string | undefined, status?: number): string | null => {
  if (status === 429) return "Too many scans. Wait a minute and try again.";
  switch (code) {
    case "APPLICATION_NOT_FOUND":
      return "No application with this card in this branch. Working in another branch? Switch branch and scan again.";
    case "SCAN_CODE_INVALID":
      return "That QR isn't a Student Training ID.";
    case "VALIDATION_FAILED":
      return "Type the application number like LA-000123, or scan the card's QR.";
    default:
      return null;
  }
};
