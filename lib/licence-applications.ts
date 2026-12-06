import { OPEN_STATUSES } from "@/shared/constants/licence-applications";
import type {
  ApplicationListFilters,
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
