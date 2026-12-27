"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { CarIcon, PlusIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ListPagination } from "@/components/common/list-pagination";
import { NoPermissionState } from "@/components/common/no-permission-state";
import { PageSectionHeader } from "@/components/common/page-section-header";
import { useActiveBranch } from "@/components/branches/active-branch-provider";
import { usePermissions } from "@/hooks/auth/usePermissions";
import { useBranchProfile } from "@/hooks/branches/useBranchProfile";
import { useVehicles } from "@/hooks/vehicles/useVehicles";
import {
  DEFAULT_PAGE_SIZE,
  PAGE_SIZE_OPTIONS,
} from "@/shared/constants/common";
import {
  settingsBranchProfile,
  vehicleDetail,
} from "@/shared/constants/pageUrls";
import { TenantPermission } from "@/shared/constants/permissions";
import {
  VEHICLE_STATUSES,
  VEHICLE_STATUS_LABELS,
} from "@/shared/constants/vehicles";
import { CERTIFICATE_STATUSES } from "@/lib/vehicles";
import type {
  TrainingCertificateStatus,
  VehicleHolding,
  VehicleListFilters,
  VehicleStatus,
} from "@/types/vehicle";
import { RegisterVehicleDialog } from "./register-vehicle-dialog";
import { VehicleFilters, type ClassFilterOption } from "./vehicle-filters";
import { VehiclesTable, VehiclesTableSkeleton } from "./vehicles-table";
import { useVehicleActions } from "./use-vehicle-actions";

const positiveInt = (value: string | null, fallback: number) => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : fallback;
};

const HOLDINGS: VehicleHolding[] = ["OWN", "BORROWED", "RENTED_IN"];
const parseHolding = (value: string | null): VehicleHolding | null =>
  HOLDINGS.includes(value as VehicleHolding) ? (value as VehicleHolding) : null;

const parseCertificate = (value: string | null): TrainingCertificateStatus | null =>
  CERTIFICATE_STATUSES.includes(value as TrainingCertificateStatus) ? (value as TrainingCertificateStatus) : null;

const parseStatus = (value: string | null): VehicleStatus | null =>
  VEHICLE_STATUSES.includes(value as VehicleStatus)
    ? (value as VehicleStatus)
    : null;

/** Reads (and sanitises) the list state from the URL. */
const useVehicleUrlState = () => {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const size = positiveInt(searchParams.get("size"), DEFAULT_PAGE_SIZE);

  const filters: VehicleListFilters = {
    status: parseStatus(searchParams.get("status")),
    holding: parseHolding(searchParams.get("holding")),
    certificateStatus: parseCertificate(searchParams.get("cert")),
    vehicleClass: searchParams.get("class"),
    search: searchParams.get("q") ?? "",
    page: positiveInt(searchParams.get("page"), 1),
    pageSize: PAGE_SIZE_OPTIONS.includes(size) ? size : DEFAULT_PAGE_SIZE,
  };

  /** Sets params; any change other than the page resets to page 1. */
  const update = useCallback(
    (changes: Record<string, string | null>) => {
      const params = new URLSearchParams(searchParams);
      for (const [key, value] of Object.entries(changes)) {
        if (value) params.set(key, value);
        else params.delete(key);
      }
      if (Object.keys(changes).some((k) => k !== "page")) params.delete("page");
      const query = params.toString();
      router.replace(query ? `${pathname}?${query}` : pathname, {
        scroll: false,
      });
    },
    [pathname, router, searchParams],
  );

  return { filters, update };
};

export const VehiclesView = () => {
  const router = useRouter();
  const { filters, update } = useVehicleUrlState();
  const { hasPermission, canWrite } = usePermissions();
  const canView = hasPermission(TenantPermission.VEHICLES_VIEW);
  const canManage = canWrite(TenantPermission.VEHICLES_MANAGE);
  const { branch, branchId } = useActiveBranch();

  const list = useVehicles(filters, canView);
  // Offered classes: filter options with no vehicles, and the empty state.
  const profile = useBranchProfile(canView ? (branchId ?? "") : "");
  const actions = useVehicleActions();
  const [registering, setRegistering] = useState(false);

  if (!canView) {
    return (
      <NoPermissionState message="Ask your school owner or admin for access to vehicles." />
    );
  }

  const branchName = branch?.name ?? "this branch";
  const hasFilters = Boolean(
    filters.status || filters.vehicleClass || filters.search || filters.holding || filters.certificateStatus,
  );

  // Facets ignore the class filter, so options stay stable while filtering.
  const facets = list.data?.classes ?? [];
  const classOptions: ClassFilterOption[] = [...facets];
  for (const c of profile.data?.offeredVehicleClasses ?? []) {
    if (!classOptions.some((o) => o.code === c.code)) {
      classOptions.push({ code: c.code, name: c.name, count: 0 });
    }
  }
  if (
    filters.vehicleClass &&
    !classOptions.some((o) => o.code === filters.vehicleClass)
  ) {
    classOptions.push({ code: filters.vehicleClass, name: "Not offered" });
  }

  const noLicence = profile.data ? profile.data.currentLicence === null : false;
  const registerButton = canManage && (
    <Button onClick={() => setRegistering(true)}>
      <PlusIcon />
      Register vehicle
    </Button>
  );

  return (
    <div className="flex flex-col gap-6">
      <PageSectionHeader
        title={`Vehicles — ${branchName}`}
        description="Vehicles registered to this branch."
        actions={registerButton}
      />

      <Tabs
        value={filters.status ?? "ALL"}
        onValueChange={(v) => update({ status: v === "ALL" ? null : v })}
      >
        <TabsList className="h-auto flex-wrap">
          <TabsTrigger value="ALL">All</TabsTrigger>
          {VEHICLE_STATUSES.map((s) => (
            <TabsTrigger key={s} value={s}>
              {VEHICLE_STATUS_LABELS[s]}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {/* Keyed by branch so the search box resets when switching branch. */}
      <VehicleFilters
        key={branchId}
        search={filters.search}
        vehicleClass={filters.vehicleClass}
        holding={filters.holding}
        certificate={filters.certificateStatus ?? null}
        classOptions={classOptions}
        onChange={(key, value) => update({ [key]: value })}
      />

      {list.isPending ? (
        <VehiclesTableSkeleton />
      ) : list.isError ? (
        <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed p-10 text-center">
          <p className="font-medium">Couldn&apos;t load vehicles</p>
          <p className="text-muted-foreground text-sm">
            Check your connection and try again.
          </p>
          <Button
            variant="outline"
            onClick={() => list.refetch()}
            disabled={list.isFetching}
          >
            {list.isFetching ? "Retrying..." : "Retry"}
          </Button>
        </div>
      ) : list.data.items.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed p-10 text-center">
          <CarIcon className="text-muted-foreground size-6" aria-hidden />
          {hasFilters ? (
            <>
              <p className="font-medium">No vehicles match these filters.</p>
              <Button
                variant="outline"
                className="mt-2"
                onClick={() =>
                  update({ status: null, class: null, q: null, holding: null, cert: null })
                }
              >
                Clear filters
              </Button>
            </>
          ) : (
            <>
              <p className="font-medium">
                No vehicles registered to this branch yet.
              </p>
              {noLicence && branchId ? (
                <>
                  <p className="text-muted-foreground text-sm">
                    Add the branch licence first: vehicles need a class the
                    branch offers.
                  </p>
                  <Button asChild variant="outline" className="mt-2">
                    <Link href={settingsBranchProfile(branchId)}>
                      Open branch profile
                    </Link>
                  </Button>
                </>
              ) : (
                registerButton && <div className="mt-2">{registerButton}</div>
              )}
            </>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <VehiclesTable
            vehicles={list.data.items}
            busyId={actions.busyId}
            onRecordReading={actions.recordReading}
            onSetStatus={actions.setStatus}
            onRetire={actions.openRetire}
            onReactivate={actions.reactivate}
          />
          <ListPagination
            id="vehicles-page-size"
            page={list.data.page}
            pageSize={list.data.pageSize}
            total={list.data.total}
            disabled={list.isFetching}
            onPageChange={(page) => update({ page: String(page) })}
            onPageSizeChange={(size) =>
              update({ size: size === DEFAULT_PAGE_SIZE ? null : String(size) })
            }
          />
        </div>
      )}

      <RegisterVehicleDialog
        open={registering}
        onOpenChange={setRegistering}
        branchName={branchName}
        onRegistered={(vehicle) => {
          toast.success(`${vehicle.registrationNumber} registered`);
          router.push(vehicleDetail(vehicle.id));
        }}
        onPlanLimit={actions.showPlanLimit}
      />
      {actions.dialogs}
    </div>
  );
};
