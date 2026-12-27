import type { WrittenTestFilters } from "@/types/written-test";
import type { FollowUpMode, PracticalTestFilters } from "@/types/practical-test";
import type { InstructorProfileState } from "@/types/instructor";
import type { CustomerListFilters } from "@/types/customer";
import type { ApplicationListFilters } from "@/types/licence-application";
import type { StaffListFilters } from "@/types/staff";
import type { TheorySessionFilters } from "@/types/theory-training";
import type { PracticalSessionFilters, ResourceQuery } from "@/types/practical-training";
import type { MaintenanceFilters, VehicleListFilters } from "@/types/vehicle";
import type {
  BookingKind,
  BookingListFilters,
  LoanListFilters,
} from "@/types/vehicle-booking";

export const queryKeys = {
  me: ["tenant", "me"] as const,
  // The official written test. Application-side data lives under `applications`.
  writtenTests: {
    all: ["written-tests"] as const,
    /** Branch-scoped. */
    list: (branchId: string, filters: WrittenTestFilters) => ["written-tests", "list", branchId, filters] as const,
    attempt: (id: string) => ["written-tests", "attempt", id] as const,
  },
  // The official practical test. Application-side data lives under `applications`.
  practicalTests: {
    all: ["practical-tests"] as const,
    /** Branch-scoped. */
    day: (branchId: string, filters: PracticalTestFilters) => ["practical-tests", "day", branchId, filters] as const,
    /** Branch-scoped. */
    followUps: (branchId: string, mode: FollowUpMode, page: number) =>
      ["practical-tests", "follow-ups", branchId, mode, page] as const,
    attempt: (id: string) => ["practical-tests", "attempt", id] as const,
    /** The trial-day card (signed photo link inside: refetched, not kept). */
    trialDay: (applicationId: string, date: string) => ["practical-tests", "trial-day", applicationId, date] as const,
  },
  // Theory (written test) training. Any write invalidates `theory.all`.
  theory: {
    all: ["theory"] as const,
    /** Branch-scoped. */
    sessions: (branchId: string, filters: TheorySessionFilters) =>
      ["theory", "sessions", branchId, filters] as const,
    session: (id: string) => ["theory", "session", id] as const,
    /** Branch-scoped. */
    trainers: (branchId: string) => ["theory", "trainers", branchId] as const,
    eligibleApplications: (sessionId: string, search: string) =>
      ["theory", "eligible-applications", sessionId, search] as const,
    /** Branch-scoped. */
    followUps: (branchId: string) => ["theory", "follow-ups", branchId] as const,
    /** The signed-in user's sessions (not branch-scoped). */
    mySessions: (scope: string, page: number, pageSize: number) =>
      ["theory", "my-sessions", scope, page, pageSize] as const,
  },
  // Practical (driving) training. Any write invalidates `practical.all`.
  practical: {
    all: ["practical"] as const,
    /** Branch-scoped. */
    sessions: (branchId: string, filters: PracticalSessionFilters) =>
      ["practical", "sessions", branchId, filters] as const,
    session: (id: string) => ["practical", "session", id] as const,
    /** Live driving conditions of the people booked. */
    readiness: (id: string) => ["practical", "readiness", id] as const,
    /** Branch-scoped. */
    eligibleVehicles: (branchId: string, query: ResourceQuery) =>
      ["practical", "eligible-vehicles", branchId, query] as const,
    /** Branch-scoped. */
    eligibleInstructors: (branchId: string, query: ResourceQuery) =>
      ["practical", "eligible-instructors", branchId, query] as const,
    eligibleApplications: (sessionId: string, search: string) =>
      ["practical", "eligible-applications", sessionId, search] as const,
    /** Branch-scoped. */
    followUps: (branchId: string) => ["practical", "follow-ups", branchId] as const,
    /** The signed-in instructor's sessions (not branch-scoped). */
    mySessions: (scope: string, page: number, pageSize: number) =>
      ["practical", "my-sessions", scope, page, pageSize] as const,
  },
  branches: {
    all: ["branches"] as const,
    list: (includeClosed: boolean) => ["branches", { includeClosed }] as const,
    detail: (id: string) => ["branches", id] as const,
    profile: (id: string) => ["branches", id, "profile"] as const,
  },
  /** Reference data: never changes during a session. */
  vehicleClasses: ["vehicle-classes"] as const,
  /** Branch-scoped: validates the tab's active branch. */
  branchContext: (branchId: string) => ["branch-context", branchId] as const,
  staff: {
    all: ["staff"] as const,
    list: (filters: StaffListFilters) => ["staff", "list", filters] as const,
    detail: (id: string) => ["staff", id] as const,
    options: ["staff", "options"] as const,
  },
  instructors: {
    all: ["instructors"] as const,
    /** Branch-scoped. `status` null = all. */
    list: (branchId: string, status: InstructorProfileState | null) =>
      ["instructors", "list", branchId, status] as const,
    /** Branch-scoped. */
    candidates: (branchId: string) =>
      ["instructors", "candidates", branchId] as const,
    detail: (userId: string) => ["instructors", "detail", userId] as const,
    mine: ["instructors", "me"] as const,
  },
  customers: {
    all: ["customers"] as const,
    /** Branch-scoped (scope BRANCH = registered at `branchId`). */
    list: (branchId: string, filters: CustomerListFilters) =>
      ["customers", "list", branchId, filters] as const,
    detail: (id: string) => ["customers", "detail", id] as const,
    lookup: (identity: string, passportCountry: string | null) =>
      ["customers", "lookup", identity, passportCountry] as const,
    /** Keyed by the photo's fileId: a new photo means a new link. */
    photo: (fileId: string) => ["customers", "photo", fileId] as const,
  },
  applications: {
    all: ["applications"] as const,
    /** Written test overview + paged history. */
    writtenTests: (id: string, page: number) => ["applications", "written-tests", id, page] as const,
    /** Readiness for a proposed exam date (always fresh). */
    examReadiness: (id: string, date: string) => ["applications", "exam-readiness", id, date] as const,
    types: ["applications", "types"] as const,
    /** Branch-scoped: availability depends on the working branch. */
    options: (branchId: string, typeId: string) =>
      ["applications", "options", branchId, typeId] as const,
    /** Branch-scoped. */
    list: (branchId: string, filters: ApplicationListFilters) =>
      ["applications", "list", branchId, filters] as const,
    detail: (id: string) => ["applications", "detail", id] as const,
    /** The pinned configuration never changes. */
    configuration: (id: string) => ["applications", "configuration", id] as const,
    photo: (applicationId: string, fileId: string) =>
      ["applications", "photo", applicationId, fileId] as const,
    customer: (customerId: string) =>
      ["applications", "customer", customerId] as const,
    /** The live financial summary (also part of the detail response). */
    finance: (id: string) => ["applications", "finance", id] as const,
    financeHistory: (id: string) => ["applications", "finance-history", id] as const,
    stages: (id: string) => ["applications", "stages", id] as const,
    eligibility: (id: string) => ["applications", "eligibility", id] as const,
    acknowledgements: (id: string) => ["applications", "acknowledgements", id] as const,
    documents: (id: string) => ["applications", "documents", id] as const,
    /** A short-lived scan link: fetched per viewing, never kept. */
    documentFile: (id: string, documentId: string, fileId: string) =>
      ["applications", "document-file", id, documentId, fileId] as const,
    /** Medical details and history (MEDICAL_ASSESSMENTS_VIEW). */
    medical: (id: string) => ["applications", "medical", id] as const,
    /** Theory stage summary + paged history. */
    theory: (id: string, page: number) => ["applications", "theory", id, page] as const,
    // Learner permits for a date (commands return today's).
    learnerPermitsOf: (id: string) => ["applications", "learner-permits", id] as const,
    learnerPermits: (id: string, date: string) => ["applications", "learner-permits", id, date] as const,
    // A signed link to a permit copy: refetched, never stored.
    permitFile: (permitId: string) => ["applications", "permit-file", permitId] as const,
    /** The licence issuance stage (record, history, capabilities). */
    licenceIssuance: (id: string) => ["applications", "licence-issuance", id] as const,
    /** The final step: what blocks recording / completing (always fresh). */
    finalization: (id: string) => ["applications", "finalization", id] as const,
    // A signed link to the endorsement copy: refetched, never stored.
    issuanceFile: (issuanceId: string) => ["applications", "issuance-file", issuanceId] as const,
    availableSessions: (id: string) => ["applications", "available-sessions", id] as const,
    /** Practical training per class (overview, history, bookable sessions). */
    practical: (id: string) => ["applications", "practical", id] as const,
    practicalHistory: (id: string, classId: string, page: number) =>
      ["applications", "practical-history", id, classId, page] as const,
    /** Official practical test overview + paged history. */
    practicalTests: (id: string, page: number, pageSize: number) =>
      ["applications", "practical-tests", id, page, pageSize] as const,
    /** Readiness for a proposed test date (always fresh). */
    practicalTestReadiness: (id: string, date: string) =>
      ["applications", "practical-test-readiness", id, date] as const,
    practicalAvailable: (id: string, classId: string) =>
      ["applications", "practical-available", id, classId] as const,
    /**
     * Card data (audited as a print): fetched per preview, never kept. Not
     * under "applications", so invalidating applications never re-prints.
     */
    studentId: (id: string) => ["student-id", id] as const,
  },
  vehicles: {
    all: ["vehicles"] as const,
    /** Branch-scoped: vehicles whose home branch is `branchId`. */
    list: (branchId: string, filters: VehicleListFilters) =>
      ["vehicles", "list", branchId, filters] as const,
    detail: (id: string) => ["vehicles", "detail", id] as const,
    /** DMT training vehicle certificate history (paged). */
    trainingCertificates: (id: string, page: number) => ["vehicles", "training-certificates", id, page] as const,
    odometer: (id: string, page: number, pageSize: number) =>
      ["vehicles", "odometer", id, page, pageSize] as const,
    maintenance: (id: string, filters: MaintenanceFilters) =>
      ["vehicles", "maintenance", id, filters] as const,
    // Bookings live under "vehicles": any booking change affects vehicles
    // (usage, readiness, odometer) and lists in two branches.
    bookings: (id: string, filters: BookingListFilters) =>
      ["vehicles", "bookings", id, filters] as const,
    loanTargets: (id: string) => ["vehicles", "loan-targets", id] as const,
    /** Branch-scoped. */
    loans: (branchId: string, filters: LoanListFilters) =>
      ["vehicles", "loans", branchId, filters] as const,
    /** Branch-scoped. */
    rentalsOut: (branchId: string, filters: BookingListFilters) =>
      ["vehicles", "rentals-out", branchId, filters] as const,
    /** Branch-scoped. */
    rentalsIn: (branchId: string, filters: BookingListFilters) =>
      ["vehicles", "rentals-in", branchId, filters] as const,
    external: (search: string) => ["vehicles", "external", search] as const,
    booking: (kind: BookingKind, id: string) =>
      ["vehicles", "booking", kind, id] as const,
  },
};
