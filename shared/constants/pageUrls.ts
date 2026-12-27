export const DASHBOARD = "/";
export const MY_PROFILE = "/my-profile";
export const SETTINGS = "/settings";
export const LOGIN = "/login";
export const FORCE_CHANGE_PASSWORD = "/forceChangePassword";
export const SETTINGS_BRANCHES = "/settings/branches";
export const SETTINGS_STAFF = "/settings/staff";
export const settingsBranchProfile = (branchId: string) =>
  `${SETTINGS_BRANCHES}/${encodeURIComponent(branchId)}/profile`;
export const INSTRUCTORS = "/instructors";
export const MY_INSTRUCTOR_PROFILE = "/instructors/me";
export const instructorProfile = (userId: string) =>
  `${INSTRUCTORS}/${encodeURIComponent(userId)}`;
export const VEHICLES = "/vehicles";
export const vehicleDetail = (vehicleId: string) =>
  `${VEHICLES}/${encodeURIComponent(vehicleId)}`;
export const VEHICLE_LOANS = "/vehicles/loans";
export const VEHICLE_RENTALS_OUT = "/vehicles/rentals-out";
export const VEHICLE_RENTALS_IN = "/vehicles/rentals-in";
export const CUSTOMERS = "/customers";
export const CUSTOMERS_CREATE = "/customers/create";
export const customerDetail = (id: string) =>
  `${CUSTOMERS}/${encodeURIComponent(id)}`;
export const customerUpdate = (id: string) =>
  `${CUSTOMERS}/update/${encodeURIComponent(id)}`;
export const LICENCE_APPLICATIONS = "/licence-applications";
export const LICENCE_APPLICATIONS_CREATE = "/licence-applications/create";
/** Find an application by its Student Training ID (QR or number). */
export const LICENCE_APPLICATIONS_SCAN = "/licence-applications/scan";
/** Written test (theory) training. */
export const THEORY_TRAINING = "/theory-training";
export const THEORY_MY_SESSIONS = "/theory-training/my-sessions";
export const theorySessionDetail = (id: string) =>
  `${THEORY_TRAINING}/sessions/${encodeURIComponent(id)}`;
/** Practical (driving) training. */
export const PRACTICAL_TRAINING = "/practical-training";
export const PRACTICAL_MY_SESSIONS = "/practical-training/my-sessions";
export const practicalSessionDetail = (id: string) =>
  `${PRACTICAL_TRAINING}/sessions/${encodeURIComponent(id)}`;
export const applicationDetail = (id: string) =>
  `${LICENCE_APPLICATIONS}/${encodeURIComponent(id)}`;
/** The application's Stages tab with one stage opened (e.g. WRITTEN_TEST). */
export const applicationStage = (id: string, stageType: string) =>
  `${applicationDetail(id)}?tab=stages&stage=${encodeURIComponent(stageType)}`;
/** The application's Payments tab. */
export const applicationPayments = (id: string) => `${applicationDetail(id)}?tab=payments`;
/** The official DMT written exam. */
export const WRITTEN_TESTS = "/written-tests";
/** The official DMT practical test (trial). */
export const PRACTICAL_TESTS = "/practical-tests";
/** The application's practical test items in Stages (one per class). */
export const applicationPracticalTests = (id: string) => applicationStage(id, "PRACTICAL_TEST");
/** New application with the customer already chosen. */
export const applicationCreateFor = (customerId: string) =>
  `${LICENCE_APPLICATIONS_CREATE}?customerId=${encodeURIComponent(customerId)}`;
/** `?next=` value that sends a newly registered customer on to a new application. */
export const REGISTER_NEXT_APPLICATION = "application";
export const CUSTOMERS_CREATE_FOR_APPLICATION = `${CUSTOMERS_CREATE}?next=${REGISTER_NEXT_APPLICATION}`;
