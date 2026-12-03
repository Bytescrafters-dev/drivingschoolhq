import { apiFetch } from "@/lib/api/client";
import { customerListQuery } from "@/lib/customers";
import type {
  CreateCustomerInput,
  Customer,
  CustomerListFilters,
  CustomerLookup,
  CustomerPage,
  CustomerSaveResponse,
  DrivingCondition,
  PhotoLink,
  UpdateCustomerInput,
} from "@/types/customer";

// Customers belong to the whole school. Only the list and register are
// branch-scoped (X-Branch-Id = the working branch).

const json = (body: unknown) => JSON.stringify(body);
const customerPath = (id: string, suffix = "") =>
  `tenant/customers/${encodeURIComponent(id)}${suffix}`;

/** Exact NIC or passport match across the whole school (incl. inactive). */
export const lookupCustomer = (identity: string, passportCountry?: string) => {
  const params = new URLSearchParams({ identity: identity.trim() });
  if (passportCountry) params.set("passportCountry", passportCountry);
  return apiFetch<CustomerLookup>(`tenant/customers/lookup?${params}`);
};

export const fetchCustomers = (branchId: string, filters: CustomerListFilters) =>
  apiFetch<CustomerPage>(`tenant/customers?${customerListQuery(filters)}`, {
    branchId,
  });

export const fetchCustomer = (id: string) => apiFetch<Customer>(customerPath(id));

/** The working branch (`branchId`) becomes the registering branch. */
export const createCustomer = (branchId: string, input: CreateCustomerInput) =>
  apiFetch<CustomerSaveResponse>("tenant/customers", {
    method: "POST",
    body: json(input),
    branchId,
  });

/** Changed fields only; `warnings` reflect the saved state. */
export const updateCustomer = (id: string, patch: UpdateCustomerInput) =>
  apiFetch<CustomerSaveResponse>(customerPath(id), {
    method: "PATCH",
    body: json(patch),
  });

/** Replaces the whole set; `[]` removes them all. */
export const setDrivingConditions = (
  id: string,
  conditions: { type: DrivingCondition["type"]; note?: string }[],
) =>
  apiFetch<Customer>(customerPath(id, "/driving-conditions"), {
    method: "PUT",
    body: json({ conditions }),
  });

export const deactivateCustomer = (id: string, reason: string) =>
  apiFetch<Customer>(customerPath(id, "/deactivate"), {
    method: "POST",
    body: json({ reason }),
  });

export const reactivateCustomer = (id: string) =>
  apiFetch<Customer>(customerPath(id, "/reactivate"), { method: "POST" });

/** A short-lived (~5 min) link to the current photo; 404 when none. */
export const fetchCustomerPhotoLink = (id: string) =>
  apiFetch<PhotoLink>(customerPath(id, "/profile-photo"));

/** Attaches an uploaded file (each upload can be attached once). */
export const attachCustomerPhoto = (id: string, fileId: string) =>
  apiFetch<Customer>(customerPath(id, "/profile-photo"), {
    method: "PUT",
    body: json({ fileId }),
  });

/** Removes the current photo (the file itself is kept by the backend). */
export const removeCustomerPhoto = (id: string) =>
  apiFetch<Customer>(customerPath(id, "/profile-photo"), { method: "DELETE" });
