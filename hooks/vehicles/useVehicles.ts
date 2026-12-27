import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useActiveBranch } from "@/components/branches/active-branch-provider";
import {
  useReadOnlySelect,
  type ActionMask,
} from "@/hooks/auth/useReadOnly";
import {
  fetchMaintenance,
  fetchOdometerHistory,
  fetchTrainingCertificates,
  fetchVehicle,
  fetchVehicles,
} from "@/lib/api/vehicles";
import { queryKeys } from "@/shared/constants/query-keys";
import type {
  MaintenanceFilters,
  Vehicle,
  VehicleListFilters,
  VehiclePage,
} from "@/types/vehicle";

// Read-only mode (suspended school) switches the per-item action flags off.
const maskPage = (page: VehiclePage, mask: ActionMask): VehiclePage =>
  ({ ...page, items: page.items.map(mask) });
const maskOne = (vehicle: Vehicle, mask: ActionMask) => mask(vehicle);

/** The active branch's fleet; refetches when the branch changes. */
export const useVehicles = (filters: VehicleListFilters, enabled = true) => {
  const { branchId, isReady } = useActiveBranch();
  const select = useReadOnlySelect(maskPage);
  return useQuery({
    queryKey: queryKeys.vehicles.list(branchId ?? "", filters),
    queryFn: () => fetchVehicles(branchId as string, filters),
    select,
    enabled: enabled && isReady,
    // Keep the previous page visible while the next one loads.
    placeholderData: keepPreviousData,
  });
};

/** One vehicle; a 404 is final (not retried by the default policy). */
export const useVehicle = (id: string | null) => {
  const select = useReadOnlySelect(maskOne);
  return useQuery({
    queryKey: queryKeys.vehicles.detail(id ?? ""),
    queryFn: () => fetchVehicle(id as string),
    select,
    enabled: Boolean(id),
  });
};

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

export const TRAINING_CERTIFICATE_PAGE_SIZE = 10;

/** Today's certificate summary and the history (newest issue first, voided included). */
export const useTrainingCertificates = (id: string, page: number, enabled: boolean) =>
  useQuery({
    queryKey: queryKeys.vehicles.trainingCertificates(id, page),
    queryFn: () => fetchTrainingCertificates(id, page, TRAINING_CERTIFICATE_PAGE_SIZE),
    enabled,
    placeholderData: keepPreviousData,
  });
