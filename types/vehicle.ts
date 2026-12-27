import type { PaginatedResponse } from "@/types/pagination";
import type { VehicleBooking } from "@/types/vehicle-booking";

export type VehicleStatus = "ACTIVE" | "MAINTENANCE" | "UNAVAILABLE" | "RETIRED";
/** Statuses set from the status menu (RETIRED has its own actions). */
export type SettableVehicleStatus = Exclude<VehicleStatus, "RETIRED">;
export type VehicleOwnershipType = "TENANT_OWNED" | "EXTERNAL";
export type TransmissionType = "MANUAL" | "AUTOMATIC";
/** How the viewer relates to the vehicle. */
export type VehicleViewerAccess = "HOME" | "BORROWER" | "RENTER";
/** Fleet list holding filter (omitted = all). */
export type VehicleHolding = "OWN" | "BORROWED" | "RENTED_IN";

export type OdometerSource =
  | "INITIAL"
  | "MANUAL"
  | "CORRECTION"
  | "MAINTENANCE"
  | "TRAINING_SESSION_START"
  | "TRAINING_SESSION_END"
  | "INTERNAL_LOAN_HANDOVER"
  | "INTERNAL_LOAN_RETURN"
  | "RENTAL_IN_HANDOVER"
  | "RENTAL_IN_RETURN"
  | "RENTAL_OUT_HANDOVER"
  | "RENTAL_OUT_RETURN";

export type VehicleBlocker =
  | { code: "VEHICLE_RETIRED" }
  | { code: "VEHICLE_IN_MAINTENANCE" }
  | { code: "VEHICLE_UNAVAILABLE" }
  /** The branch holding it doesn't offer the class. */
  | { code: "VEHICLE_CLASS_NOT_OFFERED" }
  /** Lent to another branch (home branch's view). */
  | { code: "VEHICLE_ON_LOAN" }
  /** With an outside renter. */
  | { code: "VEHICLE_RENTED_OUT" }
  /** Outside vehicle between rentals. */
  | { code: "VEHICLE_NOT_ON_RENTAL" };

/** Service due soon / overdue; the matching side (date or km) is set. */
export type ServiceWarning =
  | {
      code: "SERVICE_DUE_SOON";
      dueOn: string | null;
      dueAtKm: number | null;
      daysLeft: number | null;
      kmLeft: number | null;
    }
  | {
      code: "SERVICE_OVERDUE";
      dueOn: string | null;
      dueAtKm: number | null;
      daysOverdue: number | null;
      kmOverdue: number | null;
    };

/** Never block; none for retired vehicles. */
export type VehicleWarning =
  | ServiceWarning
  | { code: "REVENUE_LICENCE_NOT_RECORDED" }
  | { code: "REVENUE_LICENCE_EXPIRED"; expiredOn: string }
  | { code: "REVENUE_LICENCE_EXPIRING"; expiresOn: string; daysLeft: number }
  | { code: "INSURANCE_NOT_RECORDED" }
  | { code: "INSURANCE_EXPIRED"; expiredOn: string }
  | { code: "INSURANCE_EXPIRING"; expiresOn: string; daysLeft: number };

export type VehicleReadiness = {
  /** False when any blocker exists. */
  usable: boolean;
  blockers: VehicleBlocker[];
  warnings: VehicleWarning[];
};

export type Vehicle = {
  id: string;
  /** Canonical, e.g. "CAA-3250". */
  registrationNumber: string;
  ownershipType: VehicleOwnershipType;
  homeBranch: { id: string; name: string; status: "ACTIVE" | "CLOSED" } | null;
  vehicleClass: { code: string; name: string };
  make: string;
  model: string;
  year: number | null;
  transmission: TransmissionType | null;
  hasDualControls: boolean;
  status: VehicleStatus;
  retiredAt: string | null;
  currentOdometerKm: number | null;
  /** Dates are 'YYYY-MM-DD'. */
  revenueLicence: { number: string | null; expiresOn: string | null };
  insurance: {
    provider: string | null;
    policyNumber: string | null;
    expiresOn: string | null;
  };
  readiness: VehicleReadiness;
  /** Null until a maintenance record sets a next service. */
  service: VehicleService | null;
  /** The loan/rental that has it away from home now. */
  usage: VehicleBooking | null;
  /** Earliest scheduled loan/rental. */
  nextBooking: VehicleBooking | null;
  viewerAccess: VehicleViewerAccess;
  /** The DMT training vehicle certificate today; null for outside (rented-in) vehicles. */
  trainingVehicleCertificate: TrainingCertificateSummary | null;
  /** Record / renew / correct (home branch, open, not retired). Not `canOperate`. */
  canRecordTrainingCertificate: boolean;
  /** Void (VEHICLES_MANAGE, home branch). */
  canVoidTrainingCertificate: boolean;
  canOperate: boolean;
  canManage: boolean;
  createdAt: string;
  updatedAt: string;
};

// ── DMT training vehicle certificate (informational: never blocks or warns) ──

export type TrainingCertificateStatus = "NOT_RECORDED" | "VALID" | "EXPIRING_SOON" | "EXPIRED";

export type TrainingCertificateSummary = {
  status: TrainingCertificateStatus;
  currentCertificate: {
    id: string;
    certificateNumber: string | null;
    issuedDate: string;
    expiryDate: string;
  } | null;
  /** 0 on the expiry day; null without a current certificate. */
  daysUntilExpiry: number | null;
  /** The latest expiry before today, YYYY-MM-DD. */
  lastExpiredOn: string | null;
};

export type TrainingCertificate = {
  id: string;
  certificateNumber: string | null;
  inspectionDate: string | null;
  issuedDate: string;
  /** The last valid day. */
  expiryDate: string;
  notes: string | null;
  recordStatus: "RECORDED" | "VOIDED";
  voidReason: string | null;
  voidedAt: string | null;
  voidedBy: { id: string; fullName: string } | null;
  /** Send as expectedVersion to correct. */
  version: number;
  recordedBy: { id: string; fullName: string };
  recordedAt: string;
  updatedAt: string;
};

/** Newest issue first, voided included. */
export type TrainingCertificatePage = PaginatedResponse<TrainingCertificate> & {
  trainingVehicleCertificate: TrainingCertificateSummary | null;
};

export type RecordTrainingCertificateInput = {
  requestId: string;
  certificateNumber?: string | null;
  inspectionDate?: string | null;
  issuedDate: string;
  expiryDate: string;
  notes?: string | null;
};

/** Changed fields only: `null` clears number / inspection / notes. */
export type CorrectTrainingCertificateInput = {
  expectedVersion: number;
  reason: string;
  certificateNumber?: string | null;
  inspectionDate?: string | null;
  issuedDate?: string;
  expiryDate?: string;
  notes?: string | null;
};

export type TrainingCertificateResult = {
  certificate: TrainingCertificate;
  trainingVehicleCertificate: TrainingCertificateSummary;
  /** Record only: a retry of an earlier request. */
  replayed?: boolean;
};

export type CreateVehicleInput = {
  registrationNumber: string;
  vehicleClass: string;
  make: string;
  model: string;
  year?: number;
  transmission?: TransmissionType;
  hasDualControls?: boolean;
  initialOdometerKm?: number;
  revenueLicenceNumber?: string;
  revenueLicenceExpiresOn?: string;
  insuranceProvider?: string;
  insurancePolicyNumber?: string;
  insuranceExpiresOn?: string;
};

type ClearableField =
  | "year"
  | "transmission"
  | "revenueLicenceNumber"
  | "revenueLicenceExpiresOn"
  | "insuranceProvider"
  | "insurancePolicyNumber"
  | "insuranceExpiresOn";

/** Changed fields only; `null` clears an optional field. */
export type UpdateVehicleInput = Partial<
  Omit<CreateVehicleInput, "initialOdometerKm" | ClearableField>
> & { [K in ClearableField]?: CreateVehicleInput[K] | null };

export type VehicleListFilters = {
  status: VehicleStatus | null;
  /** Vehicles list only (other pickers leave it out). */
  certificateStatus?: TrainingCertificateStatus | null;
  holding: VehicleHolding | null;
  vehicleClass: string | null;
  search: string;
  page: number;
  pageSize: number;
};

/** A class present in the branch's fleet (ignores the class filter and paging). */
export type ClassFacet = { code: string; name: string; count: number };

export type VehiclePage = PaginatedResponse<Vehicle> & {
  classes: ClassFacet[];
};

export type OdometerReading = {
  id: string;
  readingKm: number;
  /** ISO date-time. */
  recordedAt: string;
  sourceType: OdometerSource;
  sourceId: string | null;
  recordedByTenantUserId: string | null;
  recordedBy: { id: string; fullName: string } | null;
  notes: string | null;
  createdAt: string;
};

export type OdometerPage = PaginatedResponse<OdometerReading>;

export type RecordOdometerInput = {
  readingKm: number;
  /** ISO date-time; defaults to now on the server. */
  recordedAt?: string;
  notes?: string;
};

export type CorrectOdometerInput = { readingKm: number; notes: string };

// ── Maintenance (chunk 8c-2) ────────────────────────────────────────────────

export type MaintenanceType = "ROUTINE_SERVICE" | "REPAIR" | "INSPECTION" | "OTHER";

/** From the latest record that set a next service date and/or km. */
export type VehicleService = {
  /** ISO date-time of the record that set the plan. */
  lastServiceAt: string;
  lastServiceType: MaintenanceType;
  /** 'YYYY-MM-DD' */
  nextServiceDate: string | null;
  nextServiceOdometerKm: number | null;
  /** Negative when overdue. */
  daysUntilService: number | null;
  /** Negative when overdue; null without a current odometer. */
  kmUntilService: number | null;
};

/** Completed work; never deleted. `performedAt`/`odometerKm` are fixed. */
export type MaintenanceRecord = {
  id: string;
  vehicleId: string;
  maintenanceType: MaintenanceType;
  /** ISO date-time. */
  performedAt: string;
  odometerKm: number | null;
  description: string;
  serviceProvider: string | null;
  /** LKR with 2 decimals, e.g. "15000.00". */
  cost: string | null;
  /** 'YYYY-MM-DD' */
  nextServiceDate: string | null;
  nextServiceOdometerKm: number | null;
  notes: string | null;
  recordedBy: { id: string; fullName: string } | null;
  createdAt: string;
  updatedAt: string;
};

export type CreateMaintenanceInput = {
  maintenanceType: MaintenanceType;
  description: string;
  performedAt?: string;
  odometerKm?: number;
  serviceProvider?: string;
  cost?: string;
  nextServiceDate?: string;
  nextServiceOdometerKm?: number;
  notes?: string;
};

/** Changed fields only; `null` clears. Date and km can't change. */
export type UpdateMaintenanceInput = Partial<{
  maintenanceType: MaintenanceType;
  description: string;
  serviceProvider: string | null;
  cost: string | null;
  nextServiceDate: string | null;
  nextServiceOdometerKm: number | null;
  notes: string | null;
}>;

export type MaintenanceFilters = {
  type: MaintenanceType | null;
  page: number;
  pageSize: number;
};

export type MaintenancePage = PaginatedResponse<MaintenanceRecord>;

export type RecordMaintenanceResponse = {
  record: MaintenanceRecord;
  vehicle: Vehicle;
  /** False when backdated: the km stays on the record only. */
  odometerRecorded: boolean;
};

export type UpdateMaintenanceResponse = {
  record: MaintenanceRecord;
  vehicle: Vehicle;
};
