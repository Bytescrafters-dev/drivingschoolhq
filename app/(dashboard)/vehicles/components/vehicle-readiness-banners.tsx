import { daysCount, daysLeftLabel } from "@/components/licences/expiry";
import {
  ReadinessBannerList,
  type ReadinessBanner,
} from "@/components/licences/readiness-banner-list";
import { describeUsage } from "@/lib/bookings";
import { formatCalendarDate, formatDate } from "@/lib/dates";
import type { Vehicle } from "@/types/vehicle";

type Actions = {
  onReactivate: () => void;
  onSetActive: () => void;
  onChangeClass: () => void;
  onUpdateCompliance: () => void;
};

/** Vehicle readiness codes → banners. Actions follow the vehicle's flags. */
export const VehicleReadinessBanners = ({
  vehicle,
  canEdit,
  actions,
}: {
  vehicle: Vehicle;
  /** Details/compliance edits (not for borrowing staff). */
  canEdit: boolean;
  actions: Actions;
}) => {
  const { readiness, canOperate, canManage } = vehicle;
  // The class check applies to the branch holding it (a borrower's own).
  const branchName =
    vehicle.viewerAccess === "BORROWER"
      ? "This branch"
      : (vehicle.homeBranch?.name ?? "The home branch");
  const banners: ReadinessBanner[] = [];

  for (const blocker of readiness.blockers) {
    switch (blocker.code) {
      case "VEHICLE_RETIRED":
        banners.push({
          key: blocker.code,
          tone: "muted",
          title: vehicle.retiredAt
            ? `Retired on ${formatDate(vehicle.retiredAt)}`
            : "Retired",
          description:
            "This vehicle is read-only and doesn't use a vehicle seat. Reactivate it to use it again.",
          action: canManage
            ? { label: "Reactivate", onClick: actions.onReactivate }
            : undefined,
        });
        break;
      case "VEHICLE_IN_MAINTENANCE":
      case "VEHICLE_UNAVAILABLE":
        banners.push({
          key: blocker.code,
          tone: "amber",
          title:
            blocker.code === "VEHICLE_IN_MAINTENANCE"
              ? "In maintenance"
              : "Unavailable",
          description: "It can't be used until it's set back to Active.",
          action: canOperate
            ? { label: "Set active", onClick: actions.onSetActive }
            : undefined,
        });
        break;
      case "VEHICLE_CLASS_NOT_OFFERED":
        banners.push({
          key: blocker.code,
          tone: "red",
          title: `${branchName} no longer offers class ${vehicle.vehicleClass.code}`,
          description:
            "It can't be used for this branch's training. Re-offer the class in the branch profile, transfer the vehicle, or change its class.",
          action: canEdit
            ? { label: "Change class", onClick: actions.onChangeClass }
            : undefined,
        });
        break;
      case "VEHICLE_ON_LOAN":
      case "VEHICLE_RENTED_OUT":
        banners.push({
          key: blocker.code,
          tone: "muted",
          title: "Not available here",
          description: `${describeUsage(vehicle) ?? "It's away from its home branch"}. It can't be used by this branch until it's returned.`,
        });
        break;
      case "VEHICLE_NOT_ON_RENTAL":
        banners.push({
          key: blocker.code,
          tone: "muted",
          title: "Not on rental",
          description:
            "This rented vehicle can only be used during an active rental.",
        });
        break;
    }
  }

  const update = canEdit
    ? { label: "Update compliance", onClick: actions.onUpdateCompliance }
    : undefined;
  // SERVICE_* warnings are shown by the service summary card instead.
  for (const warning of readiness.warnings) {
    const isLicence = warning.code.startsWith("REVENUE_LICENCE");
    const name = isLicence ? "Revenue licence" : "Insurance";
    switch (warning.code) {
      case "REVENUE_LICENCE_NOT_RECORDED":
      case "INSURANCE_NOT_RECORDED":
        banners.push({
          key: warning.code,
          tone: "amber",
          title: `${name} not recorded`,
          description: `Add the ${name.toLowerCase()} details. This is a reminder only; nothing is blocked.`,
          action: update,
        });
        break;
      case "REVENUE_LICENCE_EXPIRED":
      case "INSURANCE_EXPIRED":
        banners.push({
          key: warning.code,
          tone: "red",
          title: `${name} expired`,
          description: `It expired on ${formatCalendarDate(warning.expiredOn)}. Record the renewed details. Nothing is blocked.`,
          action: update,
        });
        break;
      case "REVENUE_LICENCE_EXPIRING":
      case "INSURANCE_EXPIRING":
        banners.push({
          key: warning.code,
          tone: "amber",
          title: `${name} expires ${daysLeftLabel(warning.daysLeft)}`,
          description: `It expires on ${formatCalendarDate(warning.expiresOn)} (${daysCount(warning.daysLeft)}).`,
          action: update,
        });
        break;
    }
  }

  return <ReadinessBannerList banners={banners} />;
};
