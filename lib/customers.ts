import { calendarDateToDate } from "@/lib/dates";
import { formatLkPhone, normalizeLkPhone } from "@/lib/phone";
import type { CustomerListFilters } from "@/types/customer";

const INTERNATIONAL_PHONE = /^(?:\+|00)[1-9]\d{6,14}$/;

/** Sri Lankan (`0771234567`) or international (`+44…`, `0044…`). */
export const isValidCustomerPhone = (input: string): boolean => {
  const compact = input.replace(/[\s\-()]/g, "");
  return (
    normalizeLkPhone(compact) !== null || INTERNATIONAL_PHONE.test(compact)
  );
};

/** Sri Lankan numbers as "077 123 4567"; international as stored (E.164). */
export const formatCustomerPhone = (phone: string) =>
  phone.startsWith("+94") ? formatLkPhone(phone) : phone;

/** Full age in years on `today`, from "YYYY-MM-DD"; null if unparseable. */
export const ageOn = (dateOfBirth: string, today = new Date()): number | null => {
  const dob = calendarDateToDate(dateOfBirth);
  if (!dob) return null;
  let age = today.getFullYear() - dob.getFullYear();
  const beforeBirthday =
    today.getMonth() < dob.getMonth() ||
    (today.getMonth() === dob.getMonth() && today.getDate() < dob.getDate());
  if (beforeBirthday) age -= 1;
  return age;
};

/**
 * Query string for the customer list. Defaults are omitted; the registering
 * branch is only sent with scope SCHOOL (otherwise the backend rejects it);
 * a search under 2 characters isn't sent.
 */
export const customerListQuery = (filters: CustomerListFilters): string => {
  const params = new URLSearchParams();
  if (filters.scope === "SCHOOL") {
    params.set("scope", "SCHOOL");
    if (filters.registeredBranchId) {
      params.set("registeredBranchId", filters.registeredBranchId);
    }
  }
  if (filters.status !== "ACTIVE") params.set("status", filters.status);
  const search = filters.search.trim();
  if (search.length >= 2) params.set("search", search.slice(0, 100));
  if (filters.sort !== "createdAt") params.set("sort", filters.sort);
  params.set("page", String(Math.max(1, filters.page)));
  params.set("pageSize", String(Math.min(Math.max(1, filters.pageSize), 100)));
  return params.toString();
};
