import { z } from "zod";
import type { UseFormReturn } from "react-hook-form";
import { ApiError } from "@/lib/api/client";
import {
  getApiErrorCode,
  getApiErrorMessage,
} from "@/lib/api/error-messages";
import { isValidCustomerPhone } from "@/lib/customers";
import { dateToCalendarDate, isValidCalendarDate } from "@/lib/dates";
import { normalizeNic } from "@/lib/nic";
import { normalizeLkPhone, toLocalPhone } from "@/lib/phone";
import { DEFAULT_COUNTRY } from "@/shared/constants/countries";
import { CONDITION_TYPES, GENDERS } from "@/shared/constants/customers";
import { DISTRICTS } from "@/shared/constants/districts";
import type {
  BloodGroup,
  CreateCustomerInput,
  Customer,
  DrivingConditionType,
  DuplicateCustomerDetails,
  Gender,
  PreferredLanguage,
  UpdateCustomerInput,
} from "@/types/customer";

// The customer form's rules and payloads (no UI), mirroring the backend
// contract in plans/tenant-customer-management.md §4.

// Radix Select can't hold an empty value: optional selects use "none".
export const NONE = "none";
const PASSPORT = /^[A-Z0-9]{5,20}$/;

/** Passport numbers: spaces and hyphens removed, upper-case. */
export const normalizePassport = (value: string) =>
  value.replace(/[\s-]/g, "").toUpperCase();

export const customerSchema = z
  .object({
    nicNumber: z.string().trim(),
    passportNumber: z.string().trim(),
    passportCountry: z.string(),
    lastName: z.string().trim().min(1, "Last name is required").max(100, "At most 100 characters"),
    otherNames: z.string().trim().min(1, "Other names are required").max(150, "At most 150 characters"),
    nameWithInitials: z
      .string()
      .trim()
      .min(1, "Name with initials is required")
      .max(150, "At most 150 characters"),
    dateOfBirth: z.string(),
    gender: z.enum(GENDERS as [Gender], { message: "Choose a gender" }),
    heightCm: z.string().trim(),
    bloodGroup: z.string(),
    phone: z.string().trim().min(1, "Phone is required"),
    email: z.string().trim(),
    addressLine1: z.string().trim().min(1, "Address is required").max(200, "At most 200 characters"),
    addressLine2: z.string().trim().max(200, "At most 200 characters"),
    city: z.string().trim().min(1, "City is required").max(100, "At most 100 characters"),
    district: z.enum(DISTRICTS, { message: "Choose a district" }),
    postalCode: z.string().trim(),
    nationality: z.string().min(1, "Choose the nationality"),
    preferredLanguage: z.string(),
    conditions: z.array(
      z.object({
        type: z.enum(CONDITION_TYPES as [DrivingConditionType]),
        selected: z.boolean(),
        note: z.string().trim().max(200, "At most 200 characters"),
      }),
    ),
  })
  .superRefine((v, ctx) => {
    const add = (path: (string | number)[], message: string) =>
      ctx.addIssue({ code: "custom", path, message });

    // Identity: a NIC, a passport, or both.
    if (!v.nicNumber && !v.passportNumber) {
      add(["nicNumber"], "Enter a NIC or a passport number");
    }
    if (v.nicNumber && !normalizeNic(v.nicNumber)) {
      add(["nicNumber"], "Enter a NIC like 912345678V or 199123405678");
    }
    if (v.passportNumber) {
      if (!PASSPORT.test(normalizePassport(v.passportNumber))) {
        add(["passportNumber"], "Use 5–20 letters and digits");
      }
      if (!v.passportCountry) add(["passportCountry"], "Choose the passport's country");
    }

    // Date of birth: a real date, not in the future, not before 1900.
    if (!v.dateOfBirth) add(["dateOfBirth"], "Enter the date of birth");
    else if (!isValidCalendarDate(v.dateOfBirth)) add(["dateOfBirth"], "Enter a valid date");
    else if (v.dateOfBirth > dateToCalendarDate(new Date())) {
      add(["dateOfBirth"], "Can't be in the future");
    } else if (v.dateOfBirth < "1900-01-01") {
      add(["dateOfBirth"], "Can't be before 1900");
    }

    if (v.heightCm) {
      const h = Number(v.heightCm);
      if (!/^\d+$/.test(v.heightCm) || h < 50 || h > 250) {
        add(["heightCm"], "Enter a height from 50 to 250 cm");
      }
    }
    if (v.phone && !isValidCustomerPhone(v.phone)) {
      add(["phone"], "Enter a Sri Lankan (077 123 4567) or international (+44…) number");
    }
    if (v.email && !z.email().safeParse(v.email).success) {
      add(["email"], "Enter a valid email");
    }
    if (v.postalCode && !/^\d{5}$/.test(v.postalCode)) {
      add(["postalCode"], "Use 5 digits");
    }
  });
export type CustomerFormValues = z.infer<typeof customerSchema>;
export type CustomerForm = UseFormReturn<CustomerFormValues>;

const emptyConditions = () =>
  CONDITION_TYPES.map((type) => ({ type, selected: false, note: "" }));

/** Values for a new customer, optionally prefilled from the lookup. */
export const newCustomerValues = (prefill: {
  nicNumber?: string;
  passportNumber?: string;
  passportCountry?: string;
  dateOfBirth?: string | null;
  gender?: Gender | null;
}): Partial<CustomerFormValues> => ({
  nicNumber: prefill.nicNumber ?? "",
  passportNumber: prefill.passportNumber ?? "",
  passportCountry: prefill.passportCountry ?? "",
  lastName: "",
  otherNames: "",
  nameWithInitials: "",
  dateOfBirth: prefill.dateOfBirth ?? "",
  gender: prefill.gender ?? undefined,
  heightCm: "",
  bloodGroup: NONE,
  phone: "",
  email: "",
  addressLine1: "",
  addressLine2: "",
  city: "",
  postalCode: "",
  nationality: DEFAULT_COUNTRY,
  preferredLanguage: NONE,
  conditions: emptyConditions(),
});

export const customerToValues = (c: Customer): CustomerFormValues => ({
  nicNumber: c.nicNumber ?? "",
  passportNumber: c.passportNumber ?? "",
  passportCountry: c.passportCountry ?? "",
  lastName: c.lastName,
  otherNames: c.otherNames,
  nameWithInitials: c.nameWithInitials,
  dateOfBirth: c.dateOfBirth,
  gender: c.gender,
  heightCm: c.heightCm === null ? "" : String(c.heightCm),
  bloodGroup: c.bloodGroup ?? NONE,
  phone: c.phone.startsWith("+94") ? toLocalPhone(c.phone) : c.phone,
  email: c.email ?? "",
  addressLine1: c.addressLine1,
  addressLine2: c.addressLine2 ?? "",
  city: c.city,
  district: c.district,
  postalCode: c.postalCode ?? "",
  nationality: c.nationality,
  preferredLanguage: c.preferredLanguage ?? NONE,
  // Conditions are edited separately (PUT) on the profile.
  conditions: emptyConditions(),
});

/** Sri Lankan numbers in "+94…" form; international as typed (compacted). */
const phoneValue = (phone: string) =>
  normalizeLkPhone(phone) ?? phone.replace(/[\s\-()]/g, "");

/** Register payload: empty optional fields are omitted. */
export const toCreateInput = (f: CustomerFormValues): CreateCustomerInput => {
  const input: CreateCustomerInput = {
    lastName: f.lastName,
    otherNames: f.otherNames,
    nameWithInitials: f.nameWithInitials,
    dateOfBirth: f.dateOfBirth,
    gender: f.gender,
    phone: phoneValue(f.phone),
    addressLine1: f.addressLine1,
    city: f.city,
    district: f.district,
    // Asked explicitly on the form (never inferred from the NIC/passport).
    nationality: f.nationality,
  };
  if (f.nicNumber) input.nicNumber = normalizeNic(f.nicNumber) ?? f.nicNumber;
  if (f.passportNumber) {
    input.passportNumber = normalizePassport(f.passportNumber);
    input.passportCountry = f.passportCountry;
  }
  if (f.heightCm) input.heightCm = Number(f.heightCm);
  if (f.bloodGroup !== NONE) input.bloodGroup = f.bloodGroup as BloodGroup;
  if (f.email) input.email = f.email;
  if (f.addressLine2) input.addressLine2 = f.addressLine2;
  if (f.postalCode) input.postalCode = f.postalCode;
  if (f.preferredLanguage !== NONE) {
    input.preferredLanguage = f.preferredLanguage as PreferredLanguage;
  }
  const conditions = f.conditions
    .filter((c) => c.selected)
    .map((c) => ({ type: c.type, ...(c.note ? { note: c.note } : {}) }));
  if (conditions.length > 0) input.drivingConditions = conditions;
  return input;
};

/**
 * Edit payload: changed fields only; cleared optional fields become null.
 * Clearing the passport also clears its country (backend rule).
 */
export const toUpdateInput = (
  f: CustomerFormValues,
  initial: CustomerFormValues,
): UpdateCustomerInput => {
  const patch: UpdateCustomerInput = {};
  const text = [
    "lastName",
    "otherNames",
    "nameWithInitials",
    "dateOfBirth",
    "addressLine1",
    "city",
  ] as const;
  for (const key of text) if (f[key] !== initial[key]) patch[key] = f[key];
  if (f.gender !== initial.gender) patch.gender = f.gender;
  if (f.district !== initial.district) patch.district = f.district;
  if (f.nationality !== initial.nationality) patch.nationality = f.nationality;
  if (f.phone !== initial.phone) patch.phone = phoneValue(f.phone);

  if (f.nicNumber !== initial.nicNumber) {
    patch.nicNumber = f.nicNumber ? (normalizeNic(f.nicNumber) ?? f.nicNumber) : null;
  }
  if (!f.passportNumber) {
    if (initial.passportNumber) patch.passportNumber = null;
  } else if (
    f.passportNumber !== initial.passportNumber ||
    f.passportCountry !== initial.passportCountry
  ) {
    patch.passportNumber = normalizePassport(f.passportNumber);
    patch.passportCountry = f.passportCountry;
  }

  const optional = ["email", "addressLine2", "postalCode"] as const;
  for (const key of optional) {
    if (f[key] !== initial[key]) patch[key] = f[key] || null;
  }
  if (f.heightCm !== initial.heightCm) {
    patch.heightCm = f.heightCm ? Number(f.heightCm) : null;
  }
  if (f.bloodGroup !== initial.bloodGroup) {
    patch.bloodGroup = f.bloodGroup === NONE ? null : (f.bloodGroup as BloodGroup);
  }
  if (f.preferredLanguage !== initial.preferredLanguage) {
    patch.preferredLanguage =
      f.preferredLanguage === NONE ? null : (f.preferredLanguage as PreferredLanguage);
  }
  return patch;
};

export const FIELD_CODES = new Set([
  "CUSTOMER_IDENTITY_REQUIRED",
  "INVALID_CUSTOMER_IDENTITY",
  "PASSPORT_COUNTRY_REQUIRED",
  "INVALID_DATE_OF_BIRTH",
  "DUPLICATE_DRIVING_CONDITION",
  "CUSTOMER_NIC_ALREADY_EXISTS",
  "CUSTOMER_PASSPORT_ALREADY_EXISTS",
]);

/** The existing customer behind a duplicate-identity 409, if any. */
export const duplicateOf = (error: unknown): DuplicateCustomerDetails | null => {
  const code = getApiErrorCode(error);
  if (
    !(error instanceof ApiError) ||
    (code !== "CUSTOMER_NIC_ALREADY_EXISTS" &&
      code !== "CUSTOMER_PASSPORT_ALREADY_EXISTS")
  ) {
    return null;
  }
  const d = error.details as Partial<DuplicateCustomerDetails> | undefined;
  return d?.customerId && d.customerNumber
    ? { customerId: d.customerId, customerNumber: d.customerNumber }
    : null;
};

/** Puts backend field errors on the form. Returns true when handled. */
export const applyCustomerFieldError = (
  form: CustomerForm,
  error: unknown,
): boolean => {
  const code = getApiErrorCode(error);
  const message = getApiErrorMessage(error) ?? "";
  const duplicate = duplicateOf(error);
  switch (code) {
    case "CUSTOMER_IDENTITY_REQUIRED":
    case "INVALID_CUSTOMER_IDENTITY":
      form.setError("nicNumber", { message });
      return true;
    case "PASSPORT_COUNTRY_REQUIRED":
      form.setError("passportCountry", { message });
      return true;
    case "INVALID_DATE_OF_BIRTH":
      form.setError("dateOfBirth", { message });
      return true;
    case "DUPLICATE_DRIVING_CONDITION":
      form.setError("conditions", { message });
      return true;
    case "CUSTOMER_NIC_ALREADY_EXISTS":
      form.setError("nicNumber", {
        message: duplicate
          ? `Already registered as ${duplicate.customerNumber}`
          : message,
      });
      return true;
    case "CUSTOMER_PASSPORT_ALREADY_EXISTS":
      form.setError("passportNumber", {
        message: duplicate
          ? `Already registered as ${duplicate.customerNumber}`
          : message,
      });
      return true;
  }
  return false;
};

