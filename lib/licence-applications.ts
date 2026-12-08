import { lkrToCents } from "@/lib/utils";
import { OPEN_STATUSES } from "@/shared/constants/licence-applications";
import { COST_PATTERN } from "@/shared/constants/vehicles";
import type {
  AdvancePaymentInput,
  ApplicationListFilters,
  FinancialDisposition,
  FinancialSummary,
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
