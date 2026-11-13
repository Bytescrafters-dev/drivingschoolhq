import { format } from "date-fns";
import type { Vehicle } from "@/types/vehicle";
import type { RateType, VehicleBooking } from "@/types/vehicle-booking";

const HOUR_MS = 60 * 60 * 1000;

/**
 * Display-only estimate from the planned period, mirroring the backend:
 * FLAT = amount; PER_HOUR = started hours × amount; PER_DAY = started
 * 24-hour days × amount (min 1); FREE = 0; PER_KM = null (known on return).
 * Returns null when it can't be worked out yet.
 */
export const estimateAmount = (
  rateType: RateType | null | undefined,
  amount: string,
  startsAt: string,
  endsAt: string,
): number | null => {
  if (!rateType) return null;
  if (rateType === "FREE") return 0;
  if (rateType === "PER_KM") return null;
  const rate = Number(amount);
  if (amount === "" || !Number.isFinite(rate)) return null;
  if (rateType === "FLAT") return rate;
  const ms = new Date(endsAt).getTime() - new Date(startsAt).getTime();
  if (!Number.isFinite(ms) || ms <= 0) return null;
  const hours = Math.ceil(ms / HOUR_MS);
  if (rateType === "PER_HOUR") return hours * rate;
  return Math.max(1, Math.ceil(hours / 24)) * rate;
};

const short = (iso: string) => format(new Date(iso), "d MMM");
const shortTime = (iso: string) => format(new Date(iso), "d MMM HH:mm");

/** "15 Nov 09:00 → 17 Nov 18:00". */
export const formatPeriod = (startsAt: string, endsAt: string) =>
  `${shortTime(startsAt)} → ${shortTime(endsAt)}`;

/** "15 Nov". */
export const formatShortDate = (iso: string) => short(iso);

/** Who has the vehicle away from home now, from the viewer's side. */
export const describeUsage = (
  vehicle: Pick<Vehicle, "usage" | "viewerAccess" | "homeBranch">,
): string | null => {
  const usage = vehicle.usage;
  if (!usage) return null;
  const until = `until ${short(usage.endsAt)}`;
  switch (usage.type) {
    case "INTERNAL_LOAN":
      return vehicle.viewerAccess === "BORROWER"
        ? `On loan from ${vehicle.homeBranch?.name ?? "its home branch"} ${until}`
        : `On loan to ${usage.branch?.name ?? "another branch"} ${until}`;
    case "RENTAL_OUT":
      return `Rented out to ${usage.renterName ?? "an outside renter"} ${until}`;
    default:
      return `Rented in ${until}`;
  }
};

/** Who the booking is with, for timelines ("Kandy", "Lanka Films"). */
export const bookingCounterparty = (booking: VehicleBooking) =>
  booking.type === "RENTAL_OUT"
    ? // Hidden unless the viewer works in the home branch.
      (booking.renterName ?? "Outside renter")
    : (booking.branch?.name ?? "—");
