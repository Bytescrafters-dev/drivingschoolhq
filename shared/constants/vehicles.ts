import type {
  MaintenanceType,
  OdometerSource,
  SettableVehicleStatus,
  TransmissionType,
  VehicleStatus,
} from "@/types/vehicle";

export const VEHICLE_STATUS_LABELS: Record<VehicleStatus, string> = {
  ACTIVE: "Active",
  MAINTENANCE: "Maintenance",
  UNAVAILABLE: "Unavailable",
  RETIRED: "Retired",
};

export const VEHICLE_STATUSES: VehicleStatus[] = [
  "ACTIVE",
  "MAINTENANCE",
  "UNAVAILABLE",
  "RETIRED",
];

export const SETTABLE_VEHICLE_STATUSES: SettableVehicleStatus[] = [
  "ACTIVE",
  "MAINTENANCE",
  "UNAVAILABLE",
];

export const TRANSMISSIONS: TransmissionType[] = ["MANUAL", "AUTOMATIC"];

export const TRANSMISSION_LABELS: Record<TransmissionType, string> = {
  MANUAL: "Manual",
  AUTOMATIC: "Automatic",
};

export const ODOMETER_SOURCE_LABELS: Record<OdometerSource, string> = {
  INITIAL: "Initial reading",
  MANUAL: "Manual reading",
  CORRECTION: "Correction",
  MAINTENANCE: "Maintenance",
  TRAINING_SESSION_START: "Training start",
  TRAINING_SESSION_END: "Training end",
  INTERNAL_LOAN_HANDOVER: "Loan handover",
  INTERNAL_LOAN_RETURN: "Loan return",
  RENTAL_IN_HANDOVER: "Rental-in handover",
  RENTAL_IN_RETURN: "Rental-in return",
  RENTAL_OUT_HANDOVER: "Rental-out handover",
  RENTAL_OUT_RETURN: "Rental-out return",
};

export const MAX_ODOMETER_KM = 9_999_999;

export const MAINTENANCE_TYPES: MaintenanceType[] = [
  "ROUTINE_SERVICE",
  "REPAIR",
  "INSPECTION",
  "OTHER",
];

export const MAINTENANCE_TYPE_LABELS: Record<MaintenanceType, string> = {
  ROUTINE_SERVICE: "Routine service",
  REPAIR: "Repair",
  INSPECTION: "Inspection",
  OTHER: "Other",
};

/** LKR amount with up to 2 decimals, e.g. "15000" or "15000.50". */
export const COST_PATTERN = /^\d+(\.\d{1,2})?$/;
