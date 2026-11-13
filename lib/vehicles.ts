import type {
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
