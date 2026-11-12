import { ApiError } from "@/lib/api/client";

const MESSAGES: Record<string, string> = {
  INVALID_CREDENTIALS: "Incorrect DS code, email or password.",
  TENANT_CLOSED:
    "This driving school's account has been closed. Contact DrivingSchoolHQ support.",
  TOO_MANY_REQUESTS: "Too many attempts. Wait a minute and try again.",
  CURRENT_PASSWORD_INCORRECT: "Your current password is incorrect.",
  PASSWORD_REUSED: "Choose a password different from your current one.",
  TENANT_PERMISSION_DENIED: "You don't have permission to do this.",
  SESSION_EXPIRED: "Your session has expired. Please log in again.",
  BRANCH_NOT_FOUND: "This branch doesn't exist or you can't access it.",
  BRANCH_NAME_TAKEN: "A branch with this name already exists.",
  BRANCH_CLOSED: "This branch is closed.",
  BRANCH_ALREADY_CLOSED: "This branch is already closed.",
  BRANCH_NOT_CLOSED: "This branch is already open.",
  LAST_ACTIVE_BRANCH: "A school must keep at least one active branch.",
  PLAN_LIMIT_REACHED:
    "Your plan's limit is reached. Contact DrivingSchoolHQ to upgrade.",
  INVALID_PHONE: "Enter a valid Sri Lankan phone number.",
  BRANCH_ACCESS_DENIED: "You no longer have access to this branch.",
  NO_ACTIVE_BRANCH:
    "None of your branches is open right now. Ask your school owner or admin.",
  STAFF_NOT_FOUND: "This staff member doesn't exist or you can't access them.",
  STAFF_MANAGEMENT_DENIED: "You can't change this person.",
  CANNOT_MANAGE_SELF: "Use My profile to change your own account.",
  ROLE_NOT_ASSIGNABLE: "You can't assign that role.",
  BRANCH_ACCESS_NOT_GRANTABLE: "You can't grant access to that branch.",
  BRANCH_SELECTION_INVALID:
    "Check the branch selection: choose at least one open branch and a default among them.",
  TENANT_USER_EMAIL_TAKEN: "Someone in your school already uses this email.",
  TENANT_USER_NIC_TAKEN: "Someone in your school already has this NIC.",
  INVALID_NIC: "Enter a valid NIC (9 digits with V or X, or 12 digits).",
  STAFF_ALREADY_DISABLED: "This person is already disabled.",
  STAFF_ALREADY_ACTIVE: "This person is already active.",
  PHONE_REQUIRED: "The owner must keep a phone number.",
  INVALID_LICENCE_DATES: "Expiry must be after the issue date.",
  UNKNOWN_VEHICLE_CLASS:
    "One of the vehicle classes isn't recognised. Reload and try again.",
  BRANCH_LICENCE_MISSING: "Add this branch's licence first.",
  INSTRUCTOR_MANAGEMENT_DENIED:
    "You can't change this person's instructor profile.",
  INSTRUCTOR_NOT_FOUND: "Instructor not found.",
  INSTRUCTOR_PROFILE_EXISTS: "This person already has an instructor profile.",
  INSTRUCTOR_PROFILE_MISSING: "This person has no instructor profile yet.",
  STAFF_DISABLED: "Enable this staff member first.",
  INVALID_REGISTRATION_NUMBER:
    "Enter it without the province, e.g. CAA-3250.",
  VEHICLE_REGISTRATION_TAKEN: "This registration number is already registered.",
  INVALID_DATE: "Enter a valid date.",
  ODOMETER_IN_FUTURE: "The reading can't be in the future.",
  ODOMETER_OUT_OF_ORDER: "The reading can't be dated before the latest one.",
  ODOMETER_DECREASE:
    "The reading is lower than the current odometer. Use Correct reading if it was wrong.",
  VEHICLE_NOT_FOUND: "Vehicle not found.",
  BRANCH_PROFILE_INCOMPLETE:
    "Add this branch's licence in the branch profile first.",
  VEHICLE_CLASS_NOT_OFFERED: "This branch doesn't offer that vehicle class.",
  VEHICLE_RETIRED: "This vehicle is retired. Reactivate it first.",
  VEHICLE_ALREADY_RETIRED: "This vehicle is already retired.",
  VEHICLE_NOT_RETIRED: "This vehicle is already active.",
  VEHICLE_ALREADY_IN_BRANCH: "The vehicle is already registered to that branch.",
  MAINTENANCE_IN_FUTURE: "Maintenance can't be dated in the future.",
  INVALID_NEXT_SERVICE:
    "The next service must be after this maintenance (later date, higher km).",
  INVALID_AMOUNT: "Enter an amount like 15000 or 15000.50.",
  MAINTENANCE_RECORD_NOT_FOUND:
    "This maintenance record changed. The history has been reloaded.",
  BRANCH_HAS_VEHICLES: "Transfer or retire this branch's vehicles first.",
  VEHICLE_CLASS_NOT_PERMITTED:
    "The branch grade changed. Review the classes again.",
};

/**
 * User-facing message for an error from the BFF/backend.
 * Known codes map to fixed copy; `BAD_REQUEST` and unknown codes fall back to
 * the backend message.
 */
export const getApiErrorMessage = (
  error: unknown,
  fallback = "Something went wrong. Try again.",
): string | null => {
  if (!error) return null;
  if (error instanceof ApiError) {
    if (error.code && MESSAGES[error.code]) return MESSAGES[error.code];
    if (error.status === 429) return MESSAGES.TOO_MANY_REQUESTS;
    return error.message || fallback;
  }
  return fallback;
};

/** The backend error code, when `error` is an `ApiError` that carries one. */
export const getApiErrorCode = (error: unknown): string | undefined =>
  error instanceof ApiError ? error.code : undefined;

/**
 * Codes handled app-wide by the QueryProvider (toast/refetch/redirect).
 * Feature UIs should not show a second message for these.
 */
const GLOBALLY_HANDLED_CODES = new Set([
  "SESSION_EXPIRED",
  "PASSWORD_CHANGE_REQUIRED",
  "TENANT_PERMISSION_DENIED",
  "BRANCH_ACCESS_DENIED",
]);

export const isGloballyHandledError = (error: unknown): boolean => {
  const code = getApiErrorCode(error);
  return code !== undefined && GLOBALLY_HANDLED_CODES.has(code);
};
