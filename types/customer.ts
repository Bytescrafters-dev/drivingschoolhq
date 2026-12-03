import type { District } from "@/shared/constants/districts";

export type CustomerStatus = "ACTIVE" | "INACTIVE";
export type Gender = "MALE" | "FEMALE";
export type PreferredLanguage = "SINHALA" | "TAMIL" | "ENGLISH";
export type BloodGroup =
  | "A_POS"
  | "A_NEG"
  | "B_POS"
  | "B_NEG"
  | "AB_POS"
  | "AB_NEG"
  | "O_POS"
  | "O_NEG";
export type DrivingConditionType =
  | "HEARING_IMPAIRMENT"
  | "MONOCULAR_VISION"
  | "PHYSICAL_DISABILITY"
  | "OTHER";

/** Short operational note only (no medical detail), ≤ 200 characters. */
export type DrivingCondition = {
  type: DrivingConditionType;
  note: string | null;
};

type PersonRef = { id: string; fullName: string };

/** The current photo, if any. No URL: fetch a short-lived link to show it. */
export type ProfilePhotoRef = { fileId: string; uploadedAt: string };

/** `GET /tenant/customers/:id/profile-photo`: a link valid for ~5 minutes. */
export type PhotoLink = { url: string; expiresAt: string };

/** List and lookup rows. */
export type CustomerSummary = {
  id: string;
  /** Human-readable, e.g. "CUS-000001". Always use `id` in URLs. */
  customerNumber: string;
  lastName: string;
  otherNames: string;
  nameWithInitials: string;
  nicNumber: string | null;
  passportNumber: string | null;
  /** ISO alpha-2. */
  passportCountry: string | null;
  /** E.164. */
  phone: string;
  status: CustomerStatus;
  /** Where they were first registered: history only, never a restriction. */
  registeredBranch: { id: string; name: string };
  conditionTypes: DrivingConditionType[];
  /** Derived: true when there is at least one driving condition. */
  requiresSpecialDrivingAssessment: boolean;
  profilePhoto: ProfilePhotoRef | null;
  createdAt: string;
};

export type Customer = {
  id: string;
  customerNumber: string;
  registeredBranch: { id: string; name: string };
  lastName: string;
  otherNames: string;
  nameWithInitials: string;
  nicNumber: string | null;
  passportNumber: string | null;
  passportCountry: string | null;
  /** "YYYY-MM-DD". */
  dateOfBirth: string;
  gender: Gender;
  heightCm: number | null;
  bloodGroup: BloodGroup | null;
  phone: string;
  email: string | null;
  addressLine1: string;
  addressLine2: string | null;
  city: string;
  district: District;
  postalCode: string | null;
  /** ISO alpha-2, e.g. "LK". */
  nationality: string;
  preferredLanguage: PreferredLanguage | null;
  status: CustomerStatus;
  deactivatedAt: string | null;
  deactivatedBy: PersonRef | null;
  deactivationReason: string | null;
  createdBy: PersonRef;
  createdAt: string;
  updatedAt: string;
  drivingConditions: DrivingCondition[];
  requiresSpecialDrivingAssessment: boolean;
  profilePhoto: ProfilePhotoRef | null;
};

/** Non-blocking: the customer is saved; staff may fix the details. */
export type CustomerWarning = {
  code: "NIC_DOB_MISMATCH" | "NIC_GENDER_MISMATCH";
  message: string;
};

export type CustomerSaveResponse = {
  customer: Customer;
  warnings: CustomerWarning[];
};

export type CustomerLookup = {
  /** Null when the value isn't a valid NIC. */
  nic: {
    number: string;
    dateOfBirth: string | null;
    gender: Gender | null;
  } | null;
  /** Normalized passport form, or null when it can't be a passport. */
  passportNumber: string | null;
  matches: CustomerSummary[];
};

export type CreateCustomerInput = {
  lastName: string;
  otherNames: string;
  nameWithInitials: string;
  nicNumber?: string;
  passportNumber?: string;
  passportCountry?: string;
  dateOfBirth: string;
  gender: Gender;
  heightCm?: number;
  bloodGroup?: BloodGroup;
  phone: string;
  email?: string;
  addressLine1: string;
  addressLine2?: string;
  city: string;
  district: District;
  postalCode?: string;
  /** Omit rather than send null; the backend defaults to LK. */
  nationality?: string;
  preferredLanguage?: PreferredLanguage;
  drivingConditions?: { type: DrivingConditionType; note?: string }[];
};

type Clearable =
  | "email"
  | "addressLine2"
  | "postalCode"
  | "heightCm"
  | "bloodGroup"
  | "preferredLanguage"
  | "nicNumber"
  | "passportNumber"
  | "passportCountry";

/** Changed fields only; `null` clears an optional field. */
export type UpdateCustomerInput = Partial<
  Omit<CreateCustomerInput, Clearable | "drivingConditions">
> & { [K in Clearable]?: CreateCustomerInput[K] | null };

export type CustomerScope = "BRANCH" | "SCHOOL";
export type CustomerStatusFilter = CustomerStatus | "ALL";
export type CustomerSort = "createdAt" | "name" | "customerNumber";

export type CustomerListFilters = {
  scope: CustomerScope;
  /** Only with scope SCHOOL. */
  registeredBranchId: string | null;
  status: CustomerStatusFilter;
  search: string;
  sort: CustomerSort;
  page: number;
  pageSize: number;
};

/** The list returns only `total`; page and size come from the request. */
export type CustomerPage = { items: CustomerSummary[]; total: number };

/** `details` of the duplicate-identity 409. */
export type DuplicateCustomerDetails = {
  customerId: string;
  customerNumber: string;
};
