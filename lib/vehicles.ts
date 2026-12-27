import { formatCalendarDate, isValidCalendarDate } from "@/lib/dates";
import type {
  CorrectTrainingCertificateInput,
  RecordTrainingCertificateInput,
  TrainingCertificate,
  TrainingCertificateStatus,
  TrainingCertificateSummary,
  ServiceWarning,
  Vehicle,
  VehicleListFilters,
  VehicleService,
} from "@/types/vehicle";

const KM = new Intl.NumberFormat("en-LK", { maximumFractionDigits: 0 });

/** 12345 → "12,345 km"; null → "—". */
export const formatKm = (km: number | null | undefined) =>
  km === null || km === undefined ? "—" : `${KM.format(km)} km`;

/** Query string for the fleet list; empty filters are omitted. */
export const vehicleListQuery = (filters: VehicleListFilters): string => {
  const params = new URLSearchParams();
  if (filters.status) params.set("status", filters.status);
  if (filters.certificateStatus) params.set("certificateStatus", filters.certificateStatus);
  if (filters.holding) params.set("holding", filters.holding);
  if (filters.vehicleClass) params.set("vehicleClass", filters.vehicleClass);
  const search = filters.search.trim();
  if (search) params.set("search", search.slice(0, 100));
  params.set("page", String(Math.max(1, filters.page)));
  params.set(
    "pageSize",
    String(Math.min(Math.max(1, filters.pageSize), 100)),
  );
  return params.toString();
};

const LKR = new Intl.NumberFormat("en-LK", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** "15000" → "LKR 15,000.00"; null → "—". */
export const formatLkr = (cost: string | null | undefined) => {
  if (cost === null || cost === undefined || cost === "") return "—";
  const n = Number(cost);
  return Number.isFinite(n) ? `LKR ${LKR.format(n)}` : cost;
};

const plural = (n: number, unit: string) => `${n} ${unit}${n === 1 ? "" : "s"}`;

/** Time / distance to the next service, e.g. "in 12 days", "300 km left". */
export const serviceDue = (
  service: VehicleService,
): { date: string | null; km: string | null } => {
  const days = service.daysUntilService;
  const km = service.kmUntilService;
  return {
    date:
      days === null
        ? null
        : days === 0
          ? "due today"
          : days > 0
            ? `in ${plural(days, "day")}`
            : `${plural(-days, "day")} overdue`,
    km:
      km === null
        ? null
        : km >= 0
          ? `${KM.format(km)} km left`
          : `${KM.format(-km)} km overdue`,
  };
};

/** The vehicle's due-soon / overdue warning, if any. */
export const serviceWarning = (vehicle: Vehicle): ServiceWarning | undefined =>
  vehicle.readiness.warnings.find(
    (w): w is ServiceWarning =>
      w.code === "SERVICE_DUE_SOON" || w.code === "SERVICE_OVERDUE",
  );

// ── DMT training vehicle certificate (informational only) ──────────────────

/** "Not recorded" (never "Expired"), "Valid until …", "Expiring in N days", "Expiry day", "Expired on …". */
export const certificateStatusText = (summary: TrainingCertificateSummary): string => {
  const current = summary.currentCertificate;
  switch (summary.status) {
    case "NOT_RECORDED":
      return "Not recorded";
    case "VALID":
      return current ? `Valid until ${formatCalendarDate(current.expiryDate)}` : "Valid";
    case "EXPIRING_SOON":
      if (summary.daysUntilExpiry === 0) return "Expiry day";
      return summary.daysUntilExpiry === null
        ? "Expiring soon"
        : `Expiring in ${summary.daysUntilExpiry} day${summary.daysUntilExpiry === 1 ? "" : "s"}`;
    case "EXPIRED":
      return summary.lastExpiredOn ? `Expired on ${formatCalendarDate(summary.lastExpiredOn)}` : "Expired";
  }
};

export const CERTIFICATE_STATUSES: TrainingCertificateStatus[] = ["NOT_RECORDED", "VALID", "EXPIRING_SOON", "EXPIRED"];

export const CERTIFICATE_LIMITS = { number: 50, notes: 1000, reason: 500 };

export type CertificateForm = {
  certificateNumber: string;
  inspectionDate: string;
  issuedDate: string;
  expiryDate: string;
  notes: string;
};
export type CertificateIssues = Partial<Record<keyof CertificateForm | "reason", string>>;

export const emptyCertificate = (today: string): CertificateForm => ({
  certificateNumber: "",
  inspectionDate: "",
  issuedDate: today,
  expiryDate: "",
  notes: "",
});

export const certificateFormOf = (c: TrainingCertificate): CertificateForm => ({
  certificateNumber: c.certificateNumber ?? "",
  inspectionDate: c.inspectionDate ?? "",
  issuedDate: c.issuedDate,
  expiryDate: c.expiryDate,
  notes: c.notes ?? "",
});

/** The backend's rules; an expiry in the past is allowed (history). */
export const certificateIssues = (f: CertificateForm, today: string): CertificateIssues => {
  const issues: CertificateIssues = {};
  if (!isValidCalendarDate(f.issuedDate)) issues.issuedDate = "Enter the issue date";
  else if (f.issuedDate > today) issues.issuedDate = "Can't be in the future";
  if (!isValidCalendarDate(f.expiryDate)) issues.expiryDate = "Enter the expiry date";
  else if (isValidCalendarDate(f.issuedDate) && f.expiryDate < f.issuedDate) issues.expiryDate = "Can't be before the issue date";
  if (f.inspectionDate) {
    if (!isValidCalendarDate(f.inspectionDate)) issues.inspectionDate = "Enter a valid date";
    else if (isValidCalendarDate(f.issuedDate) && f.inspectionDate > f.issuedDate) {
      issues.inspectionDate = "Can't be after the issue date";
    }
  }
  if (f.certificateNumber.trim().length > CERTIFICATE_LIMITS.number) issues.certificateNumber = "Up to 50 characters";
  if (f.notes.trim().length > CERTIFICATE_LIMITS.notes) issues.notes = "Up to 1000 characters";
  return issues;
};

const blankToNull = (v: string) => v.trim() || null;

/** Blank optional fields are left out. `requestId` is added by the caller. */
export const certificateInput = (f: CertificateForm): Omit<RecordTrainingCertificateInput, "requestId"> => ({
  ...(blankToNull(f.certificateNumber) ? { certificateNumber: f.certificateNumber.trim() } : {}),
  ...(f.inspectionDate ? { inspectionDate: f.inspectionDate } : {}),
  issuedDate: f.issuedDate,
  expiryDate: f.expiryDate,
  ...(blankToNull(f.notes) ? { notes: f.notes.trim() } : {}),
});

/** Only changed fields (`null` clears number / inspection / notes). Null when nothing changed. */
export const certificateCorrection = (
  f: CertificateForm,
  c: TrainingCertificate,
  reason: string,
): CorrectTrainingCertificateInput | null => {
  const patch: Omit<CorrectTrainingCertificateInput, "expectedVersion" | "reason"> = {};
  if (blankToNull(f.certificateNumber) !== c.certificateNumber) patch.certificateNumber = blankToNull(f.certificateNumber);
  if ((f.inspectionDate || null) !== c.inspectionDate) patch.inspectionDate = f.inspectionDate || null;
  if (f.issuedDate !== c.issuedDate) patch.issuedDate = f.issuedDate;
  if (f.expiryDate !== c.expiryDate) patch.expiryDate = f.expiryDate;
  if (blankToNull(f.notes) !== c.notes) patch.notes = blankToNull(f.notes);
  if (Object.keys(patch).length === 0) return null;
  return { expectedVersion: c.version, reason: reason.trim(), ...patch };
};

/** Backend date codes shown next to their field. */
export const CERTIFICATE_FIELD_CODES: Record<string, keyof CertificateForm> = {
  TRAINING_CERTIFICATE_ISSUED_IN_FUTURE: "issuedDate",
  TRAINING_CERTIFICATE_EXPIRY_BEFORE_ISSUE: "expiryDate",
  TRAINING_CERTIFICATE_INSPECTION_AFTER_ISSUE: "inspectionDate",
};
