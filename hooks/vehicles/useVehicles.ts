import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useActiveBranch } from "@/components/branches/active-branch-provider";
import {
  fetchMaintenance,
  fetchOdometerHistory,
  fetchVehicle,
  fetchVehicles,
} from "@/lib/api/vehicles";
import { queryKeys } from "@/shared/constants/query-keys";
import type { MaintenanceFilters, VehicleListFilters } from "@/types/vehicle";

/** The active branch's fleet; refetches when the branch changes. */
export const useVehicles = (filters: VehicleListFilters, enabled = true) => {
  const { branchId, isReady } = useActiveBranch();
  return useQuery({
    queryKey: queryKeys.vehicles.list(branchId ?? "", filters),
    queryFn: () => fetchVehicles(branchId as string, filters),
    enabled: enabled && isReady,
    // Keep the previous page visible while the next one loads.
    placeholderData: keepPreviousData,
  });
};

/** One vehicle; a 404 is final (not retried by the default policy). */
export const useVehicle = (id: string | null) =>
  useQuery({
    queryKey: queryKeys.vehicles.detail(id ?? ""),
    queryFn: () => fetchVehicle(id as string),
    enabled: Boolean(id),
  });

export const useVehicleOdometer = (
  id: string,
  page: number,
  pageSize: number,
) =>
  useQuery({
    queryKey: queryKeys.vehicles.odometer(id, page, pageSize),
    queryFn: () => fetchOdometerHistory(id, page, pageSize),
    placeholderData: keepPreviousData,
  });

/** Maintenance history, newest first. */
export const useVehicleMaintenance = (id: string, filters: MaintenanceFilters) =>
  useQuery({
    queryKey: queryKeys.vehicles.maintenance(id, filters),
    queryFn: () => fetchMaintenance(id, filters),
    placeholderData: keepPreviousData,
  });
