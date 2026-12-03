"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { Controller, useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircleIcon } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { CountryPicker } from "@/components/common/country-picker";
import { FieldError, errorProps } from "@/components/common/field-error";
import {
  FormErrorAlert,
  SubmitButton,
} from "@/components/common/form-feedback";
import { getApiErrorCode } from "@/lib/api/error-messages";
import { dateToCalendarDate } from "@/lib/dates";
import {
  BLOOD_GROUPS,
  BLOOD_GROUP_LABELS,
  CONDITION_LABELS,
  GENDERS,
  GENDER_LABELS,
  LANGUAGES,
  LANGUAGE_LABELS,
} from "@/shared/constants/customers";
import { DISTRICTS, districtLabel } from "@/shared/constants/districts";
import { customerDetail } from "@/shared/constants/pageUrls";
import {
  FIELD_CODES,
  NONE,
  customerSchema,
  duplicateOf,
  type CustomerForm,
  type CustomerFormValues,
} from "./customer-form-model";

export {
  applyCustomerFieldError,
  customerToValues,
  newCustomerValues,
  normalizePassport,
  toCreateInput,
  toUpdateInput,
  type CustomerFormValues,
} from "./customer-form-model";

// ── Layout helpers ──────────────────────────────────────────────────────────

const Section = ({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) => (
  <Card>
    <CardHeader>
      <CardTitle>{title}</CardTitle>
      {description && <CardDescription>{description}</CardDescription>}
    </CardHeader>
    <CardContent className="grid gap-4">{children}</CardContent>
  </Card>
);

const Field = ({
  id,
  label,
  error,
  hint,
  children,
  className,
}: {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  children: ReactNode;
  className?: string;
}) => (
  <div className={className ? `grid content-start gap-2 ${className}` : "grid content-start gap-2"}>
    <Label htmlFor={id}>{label}</Label>
    {children}
    {hint && !error && <p className="text-muted-foreground text-xs">{hint}</p>}
    <FieldError id={`${id}-error`} message={error} />
  </div>
);

const grid2 = "grid items-start gap-4 sm:grid-cols-2";
const grid3 = "grid items-start gap-4 sm:grid-cols-3";

// ── Form ────────────────────────────────────────────────────────────────────

type Props = {
  mode: "create" | "edit";
  defaultValues: Partial<CustomerFormValues>;
  /** Called with valid values; map backend errors with `applyCustomerFieldError`. */
  onSave: (values: CustomerFormValues, form: CustomerForm) => Promise<void>;
  pending: boolean;
  /** The last mutation error (shown inline unless a field took it). */
  error: unknown;
  submitLabel: string;
  onCancel: () => void;
  /** Shown above the form, e.g. "Change identity". */
  header?: ReactNode;
};

export const CustomerFormView = ({
  mode,
  defaultValues,
  onSave,
  pending,
  error,
  submitLabel,
  onCancel,
  header,
}: Props) => {
  const form = useForm<CustomerFormValues>({
    resolver: zodResolver(customerSchema),
    defaultValues,
  });
  const {
    register,
    control,
    handleSubmit,
    watch,
    formState: { errors },
  } = form;
  const { fields } = useFieldArray({ control, name: "conditions" });
  const [submitted, setSubmitted] = useState(false);

  const e = (key: keyof CustomerFormValues) =>
    (errors[key] as { message?: string } | undefined)?.message;
  const ep = (id: string, key: keyof CustomerFormValues) =>
    errorProps(`${id}-error`, e(key));

  const duplicate = duplicateOf(error);
  const alertError =
    getApiErrorCode(error) && FIELD_CODES.has(getApiErrorCode(error) as string)
      ? null
      : error;

  const onSubmit = handleSubmit(async (values) => {
    setSubmitted(true);
    await onSave(values, form);
  });

  return (
    <form onSubmit={onSubmit} className="grid gap-6" noValidate>
      {header}

      <Section
        title="Identity"
        description="A NIC, a passport, or both. Each identity can belong to one customer only."
      >
        <div className={grid3}>
          <Field id="cust-nic" label="NIC" error={e("nicNumber")}>
            <Input
              id="cust-nic"
              autoComplete="off"
              className="uppercase"
              placeholder="912345678V or 199123405678"
              {...ep("cust-nic", "nicNumber")}
              {...register("nicNumber")}
            />
          </Field>
          <Field id="cust-passport" label="Passport number" error={e("passportNumber")}>
            <Input
              id="cust-passport"
              autoComplete="off"
              className="uppercase"
              {...ep("cust-passport", "passportNumber")}
              {...register("passportNumber")}
            />
          </Field>
          <Field id="cust-passport-country" label="Passport country" error={e("passportCountry")}>
            <Controller
              control={control}
              name="passportCountry"
              render={({ field }) => (
                <CountryPicker
                  id="cust-passport-country"
                  value={field.value}
                  onChange={field.onChange}
                  allowClear
                  invalid={Boolean(e("passportCountry"))}
                  describedBy={e("passportCountry") ? "cust-passport-country-error" : undefined}
                />
              )}
            />
          </Field>
        </div>
        {duplicate && (
          <Alert variant="destructive">
            <AlertCircleIcon />
            <AlertTitle>Already registered as {duplicate.customerNumber}</AlertTitle>
            <AlertDescription>
              <Link
                href={customerDetail(duplicate.customerId)}
                className="underline underline-offset-4"
              >
                Open {duplicate.customerNumber}
              </Link>
            </AlertDescription>
          </Alert>
        )}
      </Section>

      <Section title="Personal details">
        <div className={grid3}>
          <Field id="cust-last" label="Last name" error={e("lastName")}>
            <Input id="cust-last" {...ep("cust-last", "lastName")} {...register("lastName")} />
          </Field>
          <Field id="cust-other" label="Other names" error={e("otherNames")}>
            <Input id="cust-other" {...ep("cust-other", "otherNames")} {...register("otherNames")} />
          </Field>
          <Field
            id="cust-initials"
            label="Name with initials"
            error={e("nameWithInitials")}
            hint="e.g. A. B. Perera"
          >
            <Input
              id="cust-initials"
              {...ep("cust-initials", "nameWithInitials")}
              {...register("nameWithInitials")}
            />
          </Field>
        </div>
        <div className={grid3}>
          <Field id="cust-dob" label="Date of birth" error={e("dateOfBirth")}>
            <Input
              id="cust-dob"
              type="date"
              min="1900-01-01"
              max={dateToCalendarDate(new Date())}
              {...ep("cust-dob", "dateOfBirth")}
              {...register("dateOfBirth")}
            />
          </Field>
          <Field id="cust-gender" label="Gender" error={e("gender")}>
            <Controller
              control={control}
              name="gender"
              render={({ field }) => (
                <Select value={field.value ?? ""} onValueChange={field.onChange}>
                  <SelectTrigger id="cust-gender" className="w-full" {...ep("cust-gender", "gender")}>
                    <SelectValue placeholder="Choose" />
                  </SelectTrigger>
                  <SelectContent>
                    {GENDERS.map((g) => (
                      <SelectItem key={g} value={g}>
                        {GENDER_LABELS[g]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </Field>
          <Field id="cust-nationality" label="Nationality" error={e("nationality")}>
            <Controller
              control={control}
              name="nationality"
              render={({ field }) => (
                <CountryPicker
                  id="cust-nationality"
                  value={field.value}
                  onChange={field.onChange}
                  invalid={Boolean(e("nationality"))}
                />
              )}
            />
          </Field>
        </div>
        <div className={grid3}>
          <Field id="cust-height" label="Height (cm, optional)" error={e("heightCm")}>
            <Input
              id="cust-height"
              inputMode="numeric"
              maxLength={3}
              {...ep("cust-height", "heightCm")}
              {...register("heightCm")}
            />
          </Field>
          <Field id="cust-blood" label="Blood group (optional)">
            <Controller
              control={control}
              name="bloodGroup"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger id="cust-blood" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>Not recorded</SelectItem>
                    {BLOOD_GROUPS.map((b) => (
                      <SelectItem key={b} value={b}>
                        {BLOOD_GROUP_LABELS[b]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </Field>
          <Field id="cust-language" label="Preferred language (optional)">
            <Controller
              control={control}
              name="preferredLanguage"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger id="cust-language" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>Not set</SelectItem>
                    {LANGUAGES.map((l) => (
                      <SelectItem key={l} value={l}>
                        {LANGUAGE_LABELS[l]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </Field>
        </div>
      </Section>

      <Section title="Contact">
        <div className={grid2}>
          <Field
            id="cust-phone"
            label="Phone"
            error={e("phone")}
            hint="Sri Lankan (077 123 4567) or international (+44…)"
          >
            <Input
              id="cust-phone"
              type="tel"
              inputMode="tel"
              autoComplete="off"
              {...ep("cust-phone", "phone")}
              {...register("phone")}
            />
          </Field>
          <Field id="cust-email" label="Email (optional)" error={e("email")}>
            <Input
              id="cust-email"
              type="email"
              autoComplete="off"
              {...ep("cust-email", "email")}
              {...register("email")}
            />
          </Field>
        </div>
      </Section>

      <Section title="Address">
        <div className={grid2}>
          <Field id="cust-address1" label="Address line 1" error={e("addressLine1")}>
            <Input id="cust-address1" {...ep("cust-address1", "addressLine1")} {...register("addressLine1")} />
          </Field>
          <Field id="cust-address2" label="Address line 2 (optional)" error={e("addressLine2")}>
            <Input id="cust-address2" {...ep("cust-address2", "addressLine2")} {...register("addressLine2")} />
          </Field>
        </div>
        <div className={grid3}>
          <Field id="cust-city" label="City" error={e("city")}>
            <Input id="cust-city" {...ep("cust-city", "city")} {...register("city")} />
          </Field>
          <Field id="cust-district" label="District" error={e("district")}>
            <Controller
              control={control}
              name="district"
              render={({ field }) => (
                <Select value={field.value ?? ""} onValueChange={field.onChange}>
                  <SelectTrigger id="cust-district" className="w-full" {...ep("cust-district", "district")}>
                    <SelectValue placeholder="Choose a district" />
                  </SelectTrigger>
                  <SelectContent>
                    {DISTRICTS.map((d) => (
                      <SelectItem key={d} value={d}>
                        {districtLabel(d)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </Field>
          <Field id="cust-postal" label="Postal code (optional)" error={e("postalCode")}>
            <Input
              id="cust-postal"
              inputMode="numeric"
              maxLength={5}
              {...ep("cust-postal", "postalCode")}
              {...register("postalCode")}
            />
          </Field>
        </div>
      </Section>

      {mode === "create" && (
        <Section
          title="Driving conditions (optional)"
          description="Needs relevant to driving, e.g. a hearing impairment. Any condition means a special driving assessment. Short operational notes only — no medical detail."
        >
          <div className="grid gap-3">
            {fields.map((field, index) => {
              const selected = watch(`conditions.${index}.selected`);
              const noteError = errors.conditions?.[index]?.note?.message;
              return (
                <div key={field.id} className="grid gap-2 rounded-lg border p-3">
                  <Controller
                    control={control}
                    name={`conditions.${index}.selected`}
                    render={({ field: f }) => (
                      <div className="flex items-center gap-3">
                        <Checkbox
                          id={`cust-cond-${field.type}`}
                          checked={f.value}
                          onCheckedChange={(v) => f.onChange(v === true)}
                        />
                        <Label htmlFor={`cust-cond-${field.type}`} className="font-normal">
                          {CONDITION_LABELS[field.type]}
                        </Label>
                      </div>
                    )}
                  />
                  {selected && (
                    <div className="grid gap-1 pl-7">
                      <Label htmlFor={`cust-cond-note-${field.type}`} className="sr-only">
                        Note
                      </Label>
                      <Input
                        id={`cust-cond-note-${field.type}`}
                        placeholder="Short note (optional), e.g. Uses a hand control"
                        maxLength={200}
                        {...errorProps(`cust-cond-note-${field.type}-error`, noteError)}
                        {...register(`conditions.${index}.note`)}
                      />
                      <FieldError id={`cust-cond-note-${field.type}-error`} message={noteError} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <FieldError id="cust-conditions-error" message={errors.conditions?.message} />
        </Section>
      )}

      <FormErrorAlert error={duplicate ? null : alertError} />
      {submitted && Object.keys(errors).length > 0 && (
        <p className="text-destructive text-sm" role="alert">
          Check the highlighted fields.
        </p>
      )}

      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <SubmitButton pending={pending}>{submitLabel}</SubmitButton>
      </div>
    </form>
  );
};
