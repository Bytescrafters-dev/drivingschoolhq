import type { VehicleListFilters } from "@/types/vehicle";

const KM = new Intl.NumberFormat("en-LK", { maximumFractionDigits: 0 });

/** 12345 → "12,345 km"; null → "—". */
export const formatKm = (km: number | null | undefined) =>
  km === null || km === undefined ? "—" : `${KM.format(km)} km`;

/** Query string for the fleet list; empty filters are omitted. */
export const vehicleListQuery = (filters: VehicleListFilters): string => {
  const params = new URLSearchParams();
  if (filters.status) params.set("status", filters.status);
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
