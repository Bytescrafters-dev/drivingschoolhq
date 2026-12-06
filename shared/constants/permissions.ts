/**
 * Tenant permission strings returned in `GET /tenant/auth/me` (`user.permissions`).
 * Extend as backend chunks add permissions.
 * Frontend checks are UX only; the backend is the authorization boundary.
 */
export const TenantPermission = {
  BRANCHES_MANAGE: "BRANCHES_MANAGE",
  STAFF_MANAGE: "STAFF_MANAGE",
  INSTRUCTORS_VIEW: "INSTRUCTORS_VIEW",
  INSTRUCTORS_MANAGE: "INSTRUCTORS_MANAGE",
  VEHICLES_VIEW: "VEHICLES_VIEW",
  VEHICLES_OPERATE: "VEHICLES_OPERATE",
  VEHICLES_MANAGE: "VEHICLES_MANAGE",
  CUSTOMERS_VIEW: "CUSTOMERS_VIEW",
  CUSTOMERS_MANAGE: "CUSTOMERS_MANAGE",
  CUSTOMERS_ADMIN: "CUSTOMERS_ADMIN",
  APPLICATIONS_VIEW: "APPLICATIONS_VIEW",
  APPLICATIONS_MANAGE: "APPLICATIONS_MANAGE",
  APPLICATIONS_ADMIN: "APPLICATIONS_ADMIN",
} as const;

export type TenantPermission =
  (typeof TenantPermission)[keyof typeof TenantPermission];
