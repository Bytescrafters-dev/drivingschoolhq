import type {
  BloodGroup,
  CustomerSort,
  DrivingConditionType,
  Gender,
  PreferredLanguage,
} from "@/types/customer";

export const GENDERS: Gender[] = ["MALE", "FEMALE"];
export const GENDER_LABELS: Record<Gender, string> = {
  MALE: "Male",
  FEMALE: "Female",
};

export const BLOOD_GROUPS: BloodGroup[] = [
  "A_POS",
  "A_NEG",
  "B_POS",
  "B_NEG",
  "AB_POS",
  "AB_NEG",
  "O_POS",
  "O_NEG",
];
export const BLOOD_GROUP_LABELS: Record<BloodGroup, string> = {
  A_POS: "A+",
  A_NEG: "A−",
  B_POS: "B+",
  B_NEG: "B−",
  AB_POS: "AB+",
  AB_NEG: "AB−",
  O_POS: "O+",
  O_NEG: "O−",
};

export const LANGUAGES: PreferredLanguage[] = ["SINHALA", "TAMIL", "ENGLISH"];
export const LANGUAGE_LABELS: Record<PreferredLanguage, string> = {
  SINHALA: "Sinhala",
  TAMIL: "Tamil",
  ENGLISH: "English",
};

export const CONDITION_TYPES: DrivingConditionType[] = [
  "HEARING_IMPAIRMENT",
  "MONOCULAR_VISION",
  "PHYSICAL_DISABILITY",
  "OTHER",
];
export const CONDITION_LABELS: Record<DrivingConditionType, string> = {
  HEARING_IMPAIRMENT: "Hearing impairment",
  MONOCULAR_VISION: "Monocular vision",
  PHYSICAL_DISABILITY: "Physical disability",
  OTHER: "Other",
};

export const CUSTOMER_SORTS: { value: CustomerSort; label: string }[] = [
  { value: "createdAt", label: "Newest first" },
  { value: "name", label: "Name" },
  { value: "customerNumber", label: "Customer number" },
];
