import { apiFetch } from "@/lib/api/client";
import { vehicleListQuery } from "@/lib/vehicles";
import type {
  CorrectOdometerInput,
  CreateVehicleInput,
  OdometerPage,
  RecordOdometerInput,
  SettableVehicleStatus,
  UpdateVehicleInput,
  Vehicle,
  VehicleListFilters,
  VehiclePage,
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
