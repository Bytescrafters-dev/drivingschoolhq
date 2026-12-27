import {
  useMutation,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { useActiveBranch } from "@/components/branches/active-branch-provider";
import type { ApiError } from "@/lib/api/client";
import { getApiErrorCode } from "@/lib/api/error-messages";
import {
  correctOdometer,
  correctTrainingCertificate,
  recordTrainingCertificate,
  voidTrainingCertificate,
  recordMaintenance,
  updateMaintenance,
  reactivateVehicle,
  recordOdometer,
  registerVehicle,
  retireVehicle,
  setVehicleStatus,
  transferVehicle,
  updateVehicle,
} from "@/lib/api/vehicles";
import { queryKeys } from "@/shared/constants/query-keys";
import type {
  CorrectOdometerInput,
  CorrectTrainingCertificateInput,
  RecordTrainingCertificateInput,
  TrainingCertificateResult,
  CreateMaintenanceInput,
  RecordMaintenanceResponse,
  UpdateMaintenanceInput,
  UpdateMaintenanceResponse,
  CreateVehicleInput,
  RecordOdometerInput,
  SettableVehicleStatus,
  UpdateVehicleInput,
  Vehicle,
} from "@/types/vehicle";

// The cached vehicle is out of date.
const STALE_VEHICLE_CODES = new Set([
  // Saved by someone else at the same moment: refetch so a retry is fresh.
  "CONCURRENT_UPDATE",
  "VEHICLE_NOT_FOUND",
  "VEHICLE_RETIRED",
  "VEHICLE_ALREADY_RETIRED",
  "VEHICLE_NOT_RETIRED",
  "VEHICLE_ALREADY_IN_BRANCH",
  "BRANCH_CLOSED",
  "MAINTENANCE_RECORD_NOT_FOUND",
  "VEHICLE_HOME_BRANCH_ONLY",
  "VEHICLE_NOT_TENANT_OWNED",
  "TRAINING_CERTIFICATE_NOT_FOUND",
  "TRAINING_CERTIFICATE_STALE_VERSION",
  "TRAINING_CERTIFICATE_VOIDED",
]);

// Our view of the branches (status, licence, offered classes) is out of date.
const STALE_BRANCH_CODES = new Set([
  "BRANCH_NOT_FOUND",
  "BRANCH_PROFILE_INCOMPLETE",
  "VEHICLE_CLASS_NOT_OFFERED",
]);

/**
 * Sets the vehicle from the response, then refetches the rest of `vehicles`:
 * lists in every branch (a transfer changes two) and the odometer history.
 * Returned so `mutateAsync` resolves after the refetch.
 */
const applyVehicle = (queryClient: QueryClient, vehicle: Vehicle) => {
  queryClient.setQueryData(queryKeys.vehicles.detail(vehicle.id), vehicle);
  const detailKey = JSON.stringify(queryKeys.vehicles.detail(vehicle.id));
  return queryClient.invalidateQueries({
    queryKey: queryKeys.vehicles.all,
    predicate: (query) => JSON.stringify(query.queryKey) !== detailKey,
  });
};

const refetchIfStale = (queryClient: QueryClient, error: ApiError) => {
  const code = getApiErrorCode(error);
  if (!code) return;
  if (STALE_VEHICLE_CODES.has(code)) {
    void queryClient.invalidateQueries({ queryKey: queryKeys.vehicles.all });
  }
  if (STALE_BRANCH_CODES.has(code) || code === "BRANCH_CLOSED") {
    void queryClient.invalidateQueries({ queryKey: queryKeys.branches.all });
  }
};

const useVehicleMutation = <TVariables>(
  mutationFn: (variables: TVariables) => Promise<Vehicle>,
) => {
  const queryClient = useQueryClient();
  return useMutation<Vehicle, ApiError, TVariables>({
    mutationFn,
    onSuccess: (vehicle) => applyVehicle(queryClient, vehicle),
    onError: (error) => refetchIfStale(queryClient, error),
  });
};

/** Registers to the tab's active branch. */
export const useRegisterVehicle = () => {
  const { branchId } = useActiveBranch();
  return useVehicleMutation((input: CreateVehicleInput) =>
    registerVehicle(branchId as string, input),
  );
};

export const useUpdateVehicle = (id: string) =>
  useVehicleMutation((patch: UpdateVehicleInput) => updateVehicle(id, patch));

export const useTransferVehicle = (id: string) =>
  useVehicleMutation((branchId: string) => transferVehicle(id, branchId));

export const useRecordOdometer = (id: string) =>
  useVehicleMutation((input: RecordOdometerInput) => recordOdometer(id, input));

export const useCorrectOdometer = (id: string) =>
  useVehicleMutation((input: CorrectOdometerInput) =>
    correctOdometer(id, input),
  );

// Used from lists too, so the id is a variable.
export const useSetVehicleStatus = () =>
  useVehicleMutation(
    ({ id, status }: { id: string; status: SettableVehicleStatus }) =>
      setVehicleStatus(id, status),
  );

export const useRetireVehicle = () => useVehicleMutation(retireVehicle);

export const useReactivateVehicle = () => useVehicleMutation(reactivateVehicle);

/**
 * Maintenance responses carry the updated vehicle (odometer, service plan,
 * readiness): use it, then refetch the histories and lists.
 */
export const useRecordMaintenance = (id: string) => {
  const queryClient = useQueryClient();
  return useMutation<RecordMaintenanceResponse, ApiError, CreateMaintenanceInput>({
    mutationFn: (input) => recordMaintenance(id, input),
    onSuccess: (response) => applyVehicle(queryClient, response.vehicle),
    onError: (error) => refetchIfStale(queryClient, error),
  });
};

export const useUpdateMaintenance = (id: string) => {
  const queryClient = useQueryClient();
  return useMutation<
    UpdateMaintenanceResponse,
    ApiError,
    { recordId: string; patch: UpdateMaintenanceInput }
  >({
    mutationFn: ({ recordId, patch }) => updateMaintenance(id, recordId, patch),
    onSuccess: (response) => applyVehicle(queryClient, response.vehicle),
    onError: (error) => refetchIfStale(queryClient, error),
  });
};

/**
 * Certificate commands return the record and today's summary: refetch the vehicle (detail and
 * list rows carry the summary and flags) and the history.
 */
const useCertificateCommand = <TVariables>(fn: (variables: TVariables) => Promise<TrainingCertificateResult>) => {
  const queryClient = useQueryClient();
  return useMutation<TrainingCertificateResult, ApiError, TVariables>({
    mutationFn: fn,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.vehicles.all }),
    onError: (error) => refetchIfStale(queryClient, error),
  });
};

export const useRecordTrainingCertificate = (id: string) =>
  useCertificateCommand((input: RecordTrainingCertificateInput) => recordTrainingCertificate(id, input));

export const useCorrectTrainingCertificate = (id: string) =>
  useCertificateCommand(({ certificateId, input }: { certificateId: string; input: CorrectTrainingCertificateInput }) =>
    correctTrainingCertificate(id, certificateId, input),
  );

export const useVoidTrainingCertificate = (id: string) =>
  useCertificateCommand(({ certificateId, reason }: { certificateId: string; reason: string }) =>
    voidTrainingCertificate(id, certificateId, reason),
  );
