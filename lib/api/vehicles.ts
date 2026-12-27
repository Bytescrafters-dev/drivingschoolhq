import { apiFetch } from "@/lib/api/client";
import { vehicleListQuery } from "@/lib/vehicles";
import type {
  CorrectOdometerInput,
  CreateMaintenanceInput,
  CreateVehicleInput,
  MaintenanceFilters,
  MaintenancePage,
  RecordMaintenanceResponse,
  UpdateMaintenanceInput,
  UpdateMaintenanceResponse,
  OdometerPage,
  RecordOdometerInput,
  SettableVehicleStatus,
  UpdateVehicleInput,
  Vehicle,
  VehicleListFilters,
  VehiclePage,
  CorrectTrainingCertificateInput,
  RecordTrainingCertificateInput,
  TrainingCertificatePage,
  TrainingCertificateResult,
} from "@/types/vehicle";

// Only the list and register are branch-scoped (X-Branch-Id).

const json = (body: unknown) => JSON.stringify(body);
const vehiclePath = (id: string, suffix = "") =>
  `tenant/vehicles/${encodeURIComponent(id)}${suffix}`;

export const fetchVehicles = (branchId: string, filters: VehicleListFilters) =>
  apiFetch<VehiclePage>(`tenant/vehicles?${vehicleListQuery(filters)}`, {
    branchId,
  });

/** Registers to `branchId` (the active branch). */
export const registerVehicle = (branchId: string, input: CreateVehicleInput) =>
  apiFetch<Vehicle>("tenant/vehicles", {
    method: "POST",
    body: json(input),
    branchId,
  });

export const fetchVehicle = (id: string) => apiFetch<Vehicle>(vehiclePath(id));

// DMT training vehicle certificate (VEHICLES_VIEW to read; writes from the home branch).
const certificatePath = (id: string, suffix = "") => vehiclePath(id, `/training-certificates${suffix}`);

export const fetchTrainingCertificates = (id: string, page: number, pageSize: number) =>
  apiFetch<TrainingCertificatePage>(
    certificatePath(id, `?${new URLSearchParams({ page: String(page), pageSize: String(pageSize) })}`),
  );

export const recordTrainingCertificate = (id: string, input: RecordTrainingCertificateInput) =>
  apiFetch<TrainingCertificateResult>(certificatePath(id), { method: "POST", body: json(input) });

export const correctTrainingCertificate = (id: string, certificateId: string, input: CorrectTrainingCertificateInput) =>
  apiFetch<TrainingCertificateResult>(certificatePath(id, `/${encodeURIComponent(certificateId)}/correct`), {
    method: "POST",
    body: json(input),
  });

export const voidTrainingCertificate = (id: string, certificateId: string, reason: string) =>
  apiFetch<TrainingCertificateResult>(certificatePath(id, `/${encodeURIComponent(certificateId)}/void`), {
    method: "POST",
    body: json({ reason }),
  });

export const updateVehicle = (id: string, patch: UpdateVehicleInput) =>
  apiFetch<Vehicle>(vehiclePath(id), { method: "PATCH", body: json(patch) });

export const setVehicleStatus = (id: string, status: SettableVehicleStatus) =>
  apiFetch<Vehicle>(vehiclePath(id, "/status"), {
    method: "POST",
    body: json({ status }),
  });

export const retireVehicle = (id: string) =>
  apiFetch<Vehicle>(vehiclePath(id, "/retire"), { method: "POST" });

export const reactivateVehicle = (id: string) =>
  apiFetch<Vehicle>(vehiclePath(id, "/reactivate"), { method: "POST" });

/** Permanently moves the vehicle's home branch. */
export const transferVehicle = (id: string, branchId: string) =>
  apiFetch<Vehicle>(vehiclePath(id, "/transfer"), {
    method: "POST",
    body: json({ branchId }),
  });

export const recordOdometer = (id: string, input: RecordOdometerInput) =>
  apiFetch<Vehicle>(vehiclePath(id, "/odometer"), {
    method: "POST",
    body: json(input),
  });

export const correctOdometer = (id: string, input: CorrectOdometerInput) =>
  apiFetch<Vehicle>(vehiclePath(id, "/odometer/corrections"), {
    method: "POST",
    body: json(input),
  });

export const fetchOdometerHistory = (
  id: string,
  page: number,
  pageSize: number,
) =>
  apiFetch<OdometerPage>(
    `${vehiclePath(id, "/odometer")}?page=${page}&pageSize=${Math.min(pageSize, 100)}`,
  );

/** Newest first. */
export const fetchMaintenance = (id: string, filters: MaintenanceFilters) => {
  const params = new URLSearchParams();
  if (filters.type) params.set("type", filters.type);
  params.set("page", String(Math.max(1, filters.page)));
  params.set("pageSize", String(Math.min(Math.max(1, filters.pageSize), 100)));
  return apiFetch<MaintenancePage>(
    `${vehiclePath(id, "/maintenance")}?${params}`,
  );
};

/** May also record a Maintenance odometer reading (`odometerRecorded`). */
export const recordMaintenance = (id: string, input: CreateMaintenanceInput) =>
  apiFetch<RecordMaintenanceResponse>(vehiclePath(id, "/maintenance"), {
    method: "POST",
    body: json(input),
  });

/** Date and km can't change; send changed fields only. */
export const updateMaintenance = (
  id: string,
  recordId: string,
  patch: UpdateMaintenanceInput,
) =>
  apiFetch<UpdateMaintenanceResponse>(
    vehiclePath(id, `/maintenance/${encodeURIComponent(recordId)}`),
    { method: "PATCH", body: json(patch) },
  );
