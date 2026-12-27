"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import {
  ArchiveIcon,
  InfoIcon,
  ArrowRightLeftIcon,
  ChevronDownIcon,
  PencilIcon,
  RotateCcwIcon,
  SearchXIcon,
} from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { NoPermissionState } from "@/components/common/no-permission-state";
import { AMBER_ALERT } from "@/components/licences/expiry";
import { usePermissions } from "@/hooks/auth/usePermissions";
import { useVehicle } from "@/hooks/vehicles/useVehicles";
import { ApiError } from "@/lib/api/client";
import { describeUsage, formatShortDate } from "@/lib/bookings";
import { formatDateTime } from "@/lib/dates";
import { VEHICLES } from "@/shared/constants/pageUrls";
import { TenantPermission } from "@/shared/constants/permissions";
import {
  SETTABLE_VEHICLE_STATUSES,
  TRANSMISSION_LABELS,
  VEHICLE_STATUS_LABELS,
} from "@/shared/constants/vehicles";
import type { SettableVehicleStatus, Vehicle } from "@/types/vehicle";
import type { BookingKind } from "@/types/vehicle-booking";
import { BookingFlags } from "./bookings/booking-badges";
import { BookingSheet } from "./bookings/booking-sheet";
import { BookingsCard } from "./bookings/bookings-card";
import { LendVehicleDialog } from "./bookings/lend-vehicle-dialog";
import { RentOutDialog } from "./bookings/rent-out-dialog";
import { EditVehicleDialog } from "./edit-vehicle-dialog";
import { MaintenanceCard } from "./maintenance-card";
import {
  MaintenanceDialog,
  type MaintenanceDialogState,
} from "./maintenance-dialog";
import { ServiceSummaryCard } from "./service-summary-card";
import { OdometerCard } from "./odometer-card";
import { TrainingCertificateCard } from "./training-certificate-card";
import { TransferVehicleDialog } from "./transfer-vehicle-dialog";
import { useVehicleActions } from "./use-vehicle-actions";
import {
  ClassNotOfferedBadge,
  ComplianceChip,
  VehicleStatusBadge,
  isClassNotOffered,
} from "./vehicle-badges";
import { VehicleReadinessBanners } from "./vehicle-readiness-banners";

const Crumbs = ({ current }: { current: string }) => (
  <Breadcrumb>
    <BreadcrumbList>
      <BreadcrumbItem>
        <BreadcrumbLink asChild>
          <Link href={VEHICLES}>Vehicles</Link>
        </BreadcrumbLink>
      </BreadcrumbItem>
      <BreadcrumbSeparator />
      <BreadcrumbItem>
        <BreadcrumbPage>{current}</BreadcrumbPage>
      </BreadcrumbItem>
    </BreadcrumbList>
  </Breadcrumb>
);

const Field = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="grid gap-1">
    <dt className="text-muted-foreground text-xs">{label}</dt>
    <dd className="text-sm font-medium wrap-break-word">{children}</dd>
  </div>
);

const orDash = (value: string | number | null | undefined) =>
  value === null || value === undefined || value === "" ? "—" : value;

const StatusMenu = ({
  vehicle,
  busy,
  onSetStatus,
}: {
  vehicle: Vehicle;
  busy: boolean;
  onSetStatus: (status: SettableVehicleStatus) => void;
}) => (
  <DropdownMenu>
    <DropdownMenuTrigger asChild>
      <Button variant="outline" disabled={busy}>
        Set status
        <ChevronDownIcon />
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end">
      <DropdownMenuRadioGroup
        value={vehicle.status}
        onValueChange={(value) => {
          if (value !== vehicle.status) {
            onSetStatus(value as SettableVehicleStatus);
          }
        }}
      >
        {SETTABLE_VEHICLE_STATUSES.map((status) => (
          <DropdownMenuRadioItem key={status} value={status}>
            {VEHICLE_STATUS_LABELS[status]}
          </DropdownMenuRadioItem>
        ))}
      </DropdownMenuRadioGroup>
    </DropdownMenuContent>
  </DropdownMenu>
);

export const VehicleDetailView = ({ vehicleId }: { vehicleId: string }) => {
  const { hasPermission } = usePermissions();
  const canView = hasPermission(TenantPermission.VEHICLES_VIEW);
  const query = useVehicle(canView ? vehicleId : null);
  const actions = useVehicleActions();
  const [editing, setEditing] = useState<{
    focus: "details" | "compliance";
  } | null>(null);
  const [transferring, setTransferring] = useState(false);
  const [maintenance, setMaintenance] = useState<MaintenanceDialogState | null>(
    null,
  );
  const [booking, setBooking] = useState<{
    kind: BookingKind;
    id: string;
  } | null>(null);
  const [newBooking, setNewBooking] = useState<"lend" | "rentOut" | null>(null);

  if (!canView) {
    return (
      <NoPermissionState message="Ask your school owner or admin for access to vehicles." />
    );
  }

  if (query.error instanceof ApiError && query.error.status === 404) {
    return (
      <>
        <Crumbs current="Vehicle" />
        <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed p-10 text-center">
          <SearchXIcon className="text-muted-foreground size-6" aria-hidden />
          <p className="font-medium">Vehicle not found</p>
          <p className="text-muted-foreground text-sm">
            It doesn&apos;t exist, or it belongs to a branch you can&apos;t work
            in.
          </p>
          <Button asChild variant="outline" className="mt-2">
            <Link href={VEHICLES}>Back to vehicles</Link>
          </Button>
        </div>
      </>
    );
  }

  if (query.isError) {
    return (
      <>
        <Crumbs current="Vehicle" />
        <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed p-10 text-center">
          <p className="font-medium">Couldn&apos;t load this vehicle</p>
          <Button
            variant="outline"
            onClick={() => query.refetch()}
            disabled={query.isFetching}
          >
            Retry
          </Button>
        </div>
      </>
    );
  }

  if (query.isPending) {
    return (
      <div className="grid gap-6" aria-busy="true">
        <Skeleton className="h-5 w-48" />
        <Skeleton className="h-8 w-72" />
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-60 w-full" />
        <span className="sr-only">Loading vehicle</span>
      </div>
    );
  }

  const vehicle = query.data;
  const retired = vehicle.status === "RETIRED";
  const isBorrower = vehicle.viewerAccess === "BORROWER";
  const isOwn = vehicle.ownershipType === "TENANT_OWNED";
  // What the viewer may do. Retired vehicles are read-only (flags agree).
  // Borrowing staff only set status and record readings; the rest stays
  // with the home branch.
  const canOperate = vehicle.canOperate && !retired;
  const canEditVehicle = canOperate && !isBorrower;
  const canMaintain = canEditVehicle && isOwn;
  const canManage = vehicle.canManage && isOwn;
  const canBook = canManage && !retired && vehicle.viewerAccess === "HOME";
  const busy = actions.busyId === vehicle.id;
  const usage = describeUsage(vehicle);
  const editDetails = canEditVehicle
    ? () => setEditing({ focus: "details" })
    : undefined;
  const editCompliance = canEditVehicle
    ? () => setEditing({ focus: "compliance" })
    : undefined;
  const openBooking = (kind: BookingKind, id: string) =>
    setBooking({ kind, id });

  return (
    <>
      <Crumbs current={vehicle.registrationNumber} />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="font-mono text-xl font-semibold tracking-tight">
              {vehicle.registrationNumber}
            </h2>
            <VehicleStatusBadge status={vehicle.status} />
            {isClassNotOffered(vehicle) && <ClassNotOfferedBadge />}
          </div>
          <p className="text-muted-foreground text-sm">
            Class {vehicle.vehicleClass.code} ({vehicle.vehicleClass.name}) ·{" "}
            {vehicle.make} {vehicle.model}
            {vehicle.year && ` · ${vehicle.year}`}
          </p>
          {vehicle.homeBranch && (
            <p className="flex flex-wrap items-center gap-2 text-sm">
              Home branch: {vehicle.homeBranch.name}
              {vehicle.homeBranch.status === "CLOSED" && (
                <Badge variant="outline" className="text-muted-foreground">
                  Closed
                </Badge>
              )}
            </p>
          )}
          {usage && (
            <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
              {usage}
              {vehicle.usage && (
                <BookingFlags
                  overdue={vehicle.usage.overdue}
                  handoverLate={vehicle.usage.handoverLate}
                />
              )}
            </p>
          )}
          {vehicle.nextBooking && (
            <p className="text-muted-foreground text-sm">
              Booked from {formatShortDate(vehicle.nextBooking.startsAt)}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {editDetails && (
            <Button variant="outline" onClick={editDetails}>
              <PencilIcon />
              Edit
            </Button>
          )}
          {canOperate && (
            <>
              <StatusMenu
                vehicle={vehicle}
                busy={busy}
                onSetStatus={(status) => actions.setStatus(vehicle, status)}
              />
            </>
          )}
          {canManage && !retired && (
            <Button variant="outline" onClick={() => setTransferring(true)}>
              <ArrowRightLeftIcon />
              Transfer
            </Button>
          )}
          {canManage &&
            (retired ? (
              <Button
                variant="outline"
                onClick={() => actions.reactivate(vehicle)}
                disabled={busy}
              >
                <RotateCcwIcon />
                Reactivate
              </Button>
            ) : (
              <Button
                variant="outline"
                className="text-destructive"
                onClick={() => actions.openRetire(vehicle)}
              >
                <ArchiveIcon />
                Retire
              </Button>
            ))}
        </div>
      </div>

      {!isOwn && (
        <Alert>
          <InfoIcon />
          <AlertTitle>Rented vehicle — no home branch</AlertTitle>
          <AlertDescription>
            It belongs to an outside provider and doesn&apos;t count toward your
            plan&apos;s vehicle limit. Your branch can change its details and
            readings only during an open rental. Maintenance, lending and
            renting out don&apos;t apply.
          </AlertDescription>
        </Alert>
      )}

      {isBorrower && (
        <Alert className={AMBER_ALERT}>
          <InfoIcon />
          <AlertTitle>
            On loan from {vehicle.homeBranch?.name ?? "its home branch"}
          </AlertTitle>
          <AlertDescription>
            Details, compliance and maintenance are managed by{" "}
            {vehicle.homeBranch?.name ?? "the home branch"}. While the loan is
            active you can set the status and record odometer readings.
          </AlertDescription>
        </Alert>
      )}

      <VehicleReadinessBanners
        vehicle={vehicle}
        canEdit={canEditVehicle}
        actions={{
          onReactivate: () => actions.reactivate(vehicle),
          onSetActive: () => actions.setStatus(vehicle, "ACTIVE"),
          onChangeClass: () => setEditing({ focus: "details" }),
          onUpdateCompliance: () => setEditing({ focus: "compliance" }),
        }}
      />

      <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
        <Card>
          <CardHeader>
            <CardTitle>Details</CardTitle>
            {editDetails && (
              <CardAction>
                <Button variant="ghost" size="sm" onClick={editDetails}>
                  <PencilIcon />
                  Edit
                </Button>
              </CardAction>
            )}
          </CardHeader>
          <CardContent>
            <dl className="grid gap-4 sm:grid-cols-2">
              <Field label="Vehicle class">
                {vehicle.vehicleClass.code} — {vehicle.vehicleClass.name}
              </Field>
              <Field label="Make">{vehicle.make}</Field>
              <Field label="Model">{vehicle.model}</Field>
              <Field label="Year">{orDash(vehicle.year)}</Field>
              <Field label="Transmission">
                {vehicle.transmission
                  ? TRANSMISSION_LABELS[vehicle.transmission]
                  : "—"}
              </Field>
              <Field label="Dual controls">
                {vehicle.hasDualControls ? "Yes" : "No"}
              </Field>
              <Field label="Home branch">
                {isOwn
                  ? orDash(vehicle.homeBranch?.name)
                  : "None (rented vehicle)"}
              </Field>
              <Field label="Registered">
                {formatDateTime(vehicle.createdAt)}
              </Field>
            </dl>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Revenue licence &amp; insurance</CardTitle>
            {editCompliance && (
              <CardAction>
                <Button variant="ghost" size="sm" onClick={editCompliance}>
                  <PencilIcon />
                  Edit
                </Button>
              </CardAction>
            )}
          </CardHeader>
          <CardContent>
            <dl className="grid gap-4 sm:grid-cols-2">
              <Field label="Revenue licence number">
                {orDash(vehicle.revenueLicence.number)}
              </Field>
              <Field label="Revenue licence expires">
                {retired ? (
                  "—"
                ) : (
                  <ComplianceChip vehicle={vehicle} which="revenueLicence" />
                )}
              </Field>
              <Field label="Insurance provider">
                {orDash(vehicle.insurance.provider)}
              </Field>
              <Field label="Policy number">
                {orDash(vehicle.insurance.policyNumber)}
              </Field>
              <Field label="Insurance expires">
                {retired ? (
                  "—"
                ) : (
                  <ComplianceChip vehicle={vehicle} which="insurance" />
                )}
              </Field>
            </dl>
          </CardContent>
        </Card>
      </div>

      <TrainingCertificateCard vehicle={vehicle} />

      <OdometerCard
        vehicle={vehicle}
        onRecord={canOperate ? () => actions.recordReading(vehicle) : undefined}
        onCorrect={
          canEditVehicle ? () => actions.correctReading(vehicle) : undefined
        }
      />

      <BookingsCard
        vehicleId={vehicle.id}
        onOpenBooking={({ kind, id }) => openBooking(kind, id)}
        onLend={canBook ? () => setNewBooking("lend") : undefined}
        onRentOut={canBook ? () => setNewBooking("rentOut") : undefined}
      />

      {isOwn && (
        <ServiceSummaryCard
          vehicle={vehicle}
          onRecordService={
            canMaintain
              ? () =>
                  setMaintenance({
                    kind: "create",
                    presetType: "ROUTINE_SERVICE",
                  })
              : undefined
          }
        />
      )}

      {isOwn && (
        <MaintenanceCard
          vehicleId={vehicle.id}
          onRecord={
            canMaintain ? () => setMaintenance({ kind: "create" }) : undefined
          }
          onEdit={
            canMaintain
              ? (record) => setMaintenance({ kind: "edit", record })
              : undefined
          }
        />
      )}

      <LendVehicleDialog
        vehicle={vehicle}
        open={canBook && newBooking === "lend"}
        onOpenChange={(open) => !open && setNewBooking(null)}
        onBooked={(loan) => {
          toast.success(`Loan to ${loan.borrowerBranch.name} booked`, {
            action: {
              label: "View",
              onClick: () => openBooking("loan", loan.id),
            },
          });
        }}
      />
      <RentOutDialog
        vehicle={vehicle}
        open={canBook && newBooking === "rentOut"}
        onOpenChange={(open) => !open && setNewBooking(null)}
        onBooked={(rental) => {
          toast.success(`Rental to ${rental.renter.name} booked`, {
            action: {
              label: "View",
              onClick: () => openBooking("rentalOut", rental.id),
            },
          });
        }}
      />
      <BookingSheet
        booking={booking}
        onOpenChange={(open) => !open && setBooking(null)}
      />

      <MaintenanceDialog
        vehicle={vehicle}
        state={canMaintain ? maintenance : null}
        onOpenChange={(open) => !open && setMaintenance(null)}
        onCorrectOdometer={() => actions.correctReading(vehicle)}
        onMarkInMaintenance={() => actions.setStatus(vehicle, "MAINTENANCE")}
      />
      <EditVehicleDialog
        vehicle={editing && canEditVehicle ? vehicle : null}
        focus={editing?.focus}
        onOpenChange={(open) => !open && setEditing(null)}
      />
      <TransferVehicleDialog
        vehicle={transferring && canManage && !retired ? vehicle : null}
        onOpenChange={setTransferring}
      />
      {actions.dialogs}
    </>
  );
};
