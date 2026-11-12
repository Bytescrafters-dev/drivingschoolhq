import type { PaginatedResponse } from "@/types/pagination";

export type VehicleStatus = "ACTIVE" | "MAINTENANCE" | "UNAVAILABLE" | "RETIRED";
/** Statuses set from the status menu (RETIRED has its own actions). */
export type SettableVehicleStatus = Exclude<VehicleStatus, "RETIRED">;
export type VehicleOwnershipType = "TENANT_OWNED" | "EXTERNAL";
export type TransmissionType = "MANUAL" | "AUTOMATIC";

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
  /** The home branch no longer offers the class. */
  | { code: "VEHICLE_CLASS_NOT_OFFERED" };

/** Never block; none for retired vehicles. */
export type VehicleWarning =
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
  canOperate: boolean;
  canManage: boolean;
  createdAt: string;
  updatedAt: string;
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
