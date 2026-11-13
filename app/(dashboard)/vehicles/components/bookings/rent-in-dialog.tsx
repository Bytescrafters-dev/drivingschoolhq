"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { z } from "zod";
import {
  Controller,
  useForm,
  type UseFormRegisterReturn,
} from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useDebounce } from "use-debounce";
import { Loader2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { FieldError, errorProps } from "@/components/common/field-error";
import {
  FormErrorAlert,
  SubmitButton,
} from "@/components/common/form-feedback";
import { useActiveBranch } from "@/components/branches/active-branch-provider";
import { useBranchProfile } from "@/hooks/branches/useBranchProfile";
import { useBookRentalIn } from "@/hooks/vehicles/useBookingMutations";
import { useExternalVehicles } from "@/hooks/vehicles/useVehicleBookings";
import {
  getApiErrorCode,
  getApiErrorMessage,
  isGloballyHandledError,
} from "@/lib/api/error-messages";
import { cn } from "@/lib/utils";
import { formatKm } from "@/lib/vehicles";
import {
  settingsBranchProfile,
  vehicleDetail,
} from "@/shared/constants/pageUrls";
import {
  TRANSMISSIONS,
  TRANSMISSION_LABELS,
} from "@/shared/constants/vehicles";
import type { TransmissionType } from "@/types/vehicle";
import type {
  BookRentalInInput,
  ExternalVehicleSummary,
  VehicleRentalIn,
} from "@/types/vehicle-booking";
import {
  PeriodFields,
  RateFields,
  checkPeriod,
  checkRate,
  defaultPeriod,
  periodShape,
  rateShape,
  toIso,
} from "./booking-fields";

const NEXT_YEAR = new Date().getFullYear() + 1;
const NO_TRANSMISSION = "none";

const schema = z
  .object({
    registrationNumber: z
      .string()
      .trim()
      .min(1, "Registration number is required")
      .max(20, "At most 20 characters"),
    vehicleClass: z.string().min(1, "Choose a vehicle class"),
    make: z.string().trim().min(1, "Make is required").max(60, "At most 60 characters"),
    model: z.string().trim().min(1, "Model is required").max(60, "At most 60 characters"),
    year: z
      .string()
      .trim()
      .refine(
        (v) =>
          v === "" ||
          (/^\d{4}$/.test(v) && Number(v) >= 1950 && Number(v) <= NEXT_YEAR),
        `Enter a year from 1950 to ${NEXT_YEAR}`,
      ),
    transmission: z.string(),
    hasDualControls: z.boolean(),
    provider: z
      .string()
      .trim()
      .min(1, "Enter the provider")
      .max(120, "At most 120 characters"),
    providerContact: z.string().trim().max(100, "At most 100 characters"),
    ...periodShape,
    ...rateShape,
    notes: z.string().trim().max(1000, "Notes must be at most 1000 characters"),
  })
  .superRefine((values, ctx) => {
    const add = (path: string, message: string) =>
      ctx.addIssue({ code: "custom", path: [path], message });
    checkPeriod(values, add);
    checkRate(values, add);
  });
type Form = z.infer<typeof schema>;

/**
 * A known outside vehicle is refreshed from the fields sent; omitted optional
 * fields keep their stored value. So dual controls are only sent when they
 * came from a picked suggestion or the user changed the switch.
 */
const toInput = (f: Form, sendDualControls: boolean): BookRentalInInput => {
  const vehicle: BookRentalInInput["vehicle"] = {
    registrationNumber: f.registrationNumber.toUpperCase(),
    vehicleClass: f.vehicleClass,
    make: f.make,
    model: f.model,
  };
  if (sendDualControls) vehicle.hasDualControls = f.hasDualControls;
  if (f.year) vehicle.year = Number(f.year);
  if (f.transmission !== NO_TRANSMISSION) {
    vehicle.transmission = f.transmission as TransmissionType;
  }
  const input: BookRentalInInput = {
    vehicle,
    provider: f.provider,
    startsAt: toIso(f.startsAt),
    endsAt: toIso(f.endsAt),
    rateType: f.rateType,
  };
  if (f.providerContact) input.providerContact = f.providerContact;
  if (f.rateType !== "FREE") input.rateAmount = f.rateAmount;
  if (f.notes) input.notes = f.notes;
  return input;
};

/**
 * Registration number with suggestions from outside vehicles rented before.
 * ARIA combobox: arrows move, Enter picks, Escape closes.
 */
const RegistrationCombobox = ({
  field,
  value,
  error,
  onPick,
}: {
  field: UseFormRegisterReturn<"registrationNumber">;
  value: string;
  error?: string;
  onPick: (vehicle: ExternalVehicleSummary) => void;
}) => {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [search] = useDebounce(value, 250);
  const results = useExternalVehicles(search);
  const items = results.data ?? [];
  const searching = search.trim().length >= 2;
  const showList = open && searching && (items.length > 0 || results.isFetching);

  const pick = (vehicle: ExternalVehicleSummary) => {
    onPick(vehicle);
    setOpen(false);
    setActive(-1);
  };

  return (
    <div className="relative">
      <Input
        id="rent-in-registration"
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={
          showList && active >= 0 ? `${listId}-${active}` : undefined
        }
        autoComplete="off"
        placeholder="NB-1234"
        className="uppercase placeholder:normal-case"
        {...errorProps("rent-in-registration-error", error)}
        {...field}
        onChange={(e) => {
          void field.onChange(e);
          setOpen(true);
          setActive(-1);
        }}
        onFocus={() => setOpen(true)}
        onBlur={(e) => {
          void field.onBlur(e);
          setOpen(false);
        }}
        onKeyDown={(e) => {
          if (!showList) return;
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setActive((i) => Math.min(i + 1, items.length - 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((i) => Math.max(i - 1, 0));
          } else if (e.key === "Enter" && active >= 0 && items[active]) {
            e.preventDefault();
            pick(items[active]);
          } else if (e.key === "Escape") {
            setOpen(false);
          }
        }}
      />
      {showList && (
        <ul
          id={listId}
          role="listbox"
          aria-label="Vehicles rented before"
          className="bg-popover text-popover-foreground absolute z-50 mt-1 max-h-60 w-full overflow-y-auto rounded-md border p-1 shadow-md"
        >
          {results.isFetching && items.length === 0 ? (
            <li className="text-muted-foreground flex items-center gap-2 px-2 py-1.5 text-sm">
              <Loader2Icon className="size-4 animate-spin" aria-hidden />
              Searching…
            </li>
          ) : (
            items.map((v, i) => (
              <li
                key={v.id}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === active}
                className={cn(
                  "cursor-pointer rounded-sm px-2 py-1.5 text-sm",
                  i === active && "bg-accent text-accent-foreground",
                )}
                // Pick before the input's blur closes the list.
                onMouseDown={(e) => {
                  e.preventDefault();
                  pick(v);
                }}
                onMouseEnter={() => setActive(i)}
              >
                <span className="font-mono font-medium">{v.registrationNumber}</span>
                <span className="text-muted-foreground">
                  {" "}
                  · Class {v.vehicleClass.code} · {v.make} {v.model}
                </span>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
};

const RentInForm = ({
  offered,
  onDone,
  onBooked,
}: {
  offered: { code: string; name: string }[];
  onDone: () => void;
  onBooked: (rental: VehicleRentalIn) => void;
}) => {
  const book = useBookRentalIn();
  const [picked, setPicked] = useState<ExternalVehicleSummary | null>(null);
  const {
    register,
    control,
    handleSubmit,
    setError,
    setValue,
    watch,
    clearErrors,
    formState: { errors, dirtyFields },
  } = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: {
      registrationNumber: "",
      vehicleClass: offered.length === 1 ? offered[0].code : "",
      make: "",
      model: "",
      year: "",
      transmission: NO_TRANSMISSION,
      hasDualControls: false,
      provider: "",
      providerContact: "",
      ...defaultPeriod(),
      rateAmount: "",
      notes: "",
    },
  });

  // Picking a known vehicle prefills its details (the backend reuses it).
  const onPick = (v: ExternalVehicleSummary) => {
    setPicked(v);
    const opts = { shouldDirty: true };
    setValue("registrationNumber", v.registrationNumber, opts);
    setValue("vehicleClass", v.vehicleClass.code, opts);
    setValue("make", v.make, opts);
    setValue("model", v.model, opts);
    setValue("year", v.year ? String(v.year) : "", opts);
    setValue("transmission", v.transmission ?? NO_TRANSMISSION, opts);
    setValue("hasDualControls", v.hasDualControls, opts);
    clearErrors(["registrationNumber", "vehicleClass", "make", "model"]);
    if (!offered.some((c) => c.code === v.vehicleClass.code)) {
      setError("vehicleClass", {
        message: `This branch doesn't offer class ${v.vehicleClass.code}.`,
      });
    }
  };

  const registration = watch("registrationNumber");
  // Typing a different number drops the "known vehicle" hint.
  const known =
    picked &&
    picked.registrationNumber === registration.trim().toUpperCase()
      ? picked
      : null;

  const onSubmit = handleSubmit(async (values) => {
    try {
      const sendDual = Boolean(known) || Boolean(dirtyFields.hasDualControls);
      const rental = await book.mutateAsync(toInput(values, sendDual));
      onDone();
      onBooked(rental as VehicleRentalIn);
    } catch (error) {
      const code = getApiErrorCode(error);
      const message = getApiErrorMessage(error) ?? "";
      switch (code) {
        case "INVALID_REGISTRATION_NUMBER":
          setError("registrationNumber", {
            message: "Enter it without the province, e.g. NB-1234",
          });
          return;
        case "REGISTRATION_IS_FLEET_VEHICLE":
          setError("registrationNumber", {
            message: "This is one of your own vehicles.",
          });
          return;
        case "EXTERNAL_VEHICLE_CLASS_MISMATCH":
        case "VEHICLE_CLASS_NOT_OFFERED":
        case "BRANCH_PROFILE_INCOMPLETE":
          setError("vehicleClass", { message });
          return;
        case "INVALID_BOOKING_PERIOD":
        case "BOOKING_IN_PAST":
          setError("endsAt", { message });
          return;
        case "RATE_AMOUNT_REQUIRED":
        case "INVALID_RATE":
        case "INVALID_AMOUNT":
          setError("rateAmount", { message });
          return;
      }
      if (isGloballyHandledError(error)) onDone();
      // VEHICLE_BOOKING_CONFLICT etc.: the inline alert (backend message).
    }
  });

  const handled = new Set([
    "INVALID_REGISTRATION_NUMBER",
    "REGISTRATION_IS_FLEET_VEHICLE",
    "EXTERNAL_VEHICLE_CLASS_MISMATCH",
    "VEHICLE_CLASS_NOT_OFFERED",
    "BRANCH_PROFILE_INCOMPLETE",
    "INVALID_BOOKING_PERIOD",
    "BOOKING_IN_PAST",
    "RATE_AMOUNT_REQUIRED",
    "INVALID_RATE",
    "INVALID_AMOUNT",
  ]);
  const code = getApiErrorCode(book.error);
  const mismatch = code === "EXTERNAL_VEHICLE_CLASS_MISMATCH";

  return (
    <form onSubmit={onSubmit} className="grid gap-5" noValidate>
      <fieldset className="grid gap-4">
        <legend className="mb-1 text-sm font-medium">Vehicle</legend>
        <div className="grid items-start gap-4 sm:grid-cols-2">
          <div className="grid gap-2">
            <Label htmlFor="rent-in-registration">Registration number</Label>
            <RegistrationCombobox
              field={register("registrationNumber")}
              value={registration}
              error={errors.registrationNumber?.message}
              onPick={onPick}
            />
            <p className="text-muted-foreground text-xs">
              {known
                ? `Rented before · last odometer ${formatKm(known.currentOdometerKm)}`
                : "Without the province prefix. Type 2+ characters to find vehicles rented before."}
            </p>
            <FieldError
              id="rent-in-registration-error"
              message={errors.registrationNumber?.message}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="rent-in-class">Vehicle class</Label>
            <Controller
              control={control}
              name="vehicleClass"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger
                    id="rent-in-class"
                    className="w-full"
                    onBlur={field.onBlur}
                    {...errorProps("rent-in-class-error", errors.vehicleClass?.message)}
                  >
                    <SelectValue placeholder="Choose a class" />
                  </SelectTrigger>
                  <SelectContent>
                    {offered.map((c) => (
                      <SelectItem key={c.code} value={c.code}>
                        {c.code} — {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
            <FieldError
              id="rent-in-class-error"
              message={errors.vehicleClass?.message}
            />
            {mismatch && known && (
              <Link
                href={vehicleDetail(known.id)}
                className="text-xs underline underline-offset-4"
              >
                Open the vehicle to correct its class
              </Link>
            )}
          </div>
        </div>
        <div className="grid items-start gap-4 sm:grid-cols-2">
          <div className="grid gap-2">
            <Label htmlFor="rent-in-make">Make</Label>
            <Input
              id="rent-in-make"
              placeholder="Ashok Leyland"
              {...errorProps("rent-in-make-error", errors.make?.message)}
              {...register("make")}
            />
            <FieldError id="rent-in-make-error" message={errors.make?.message} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="rent-in-model">Model</Label>
            <Input
              id="rent-in-model"
              placeholder="Viking"
              {...errorProps("rent-in-model-error", errors.model?.message)}
              {...register("model")}
            />
            <FieldError id="rent-in-model-error" message={errors.model?.message} />
          </div>
        </div>
        <div className="grid items-start gap-4 sm:grid-cols-3">
          <div className="grid gap-2">
            <Label htmlFor="rent-in-year">Year (optional)</Label>
            <Input
              id="rent-in-year"
              inputMode="numeric"
              maxLength={4}
              {...errorProps("rent-in-year-error", errors.year?.message)}
              {...register("year")}
            />
            <FieldError id="rent-in-year-error" message={errors.year?.message} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="rent-in-transmission">Transmission</Label>
            <Controller
              control={control}
              name="transmission"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger id="rent-in-transmission" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NO_TRANSMISSION}>Not set</SelectItem>
                    {TRANSMISSIONS.map((t) => (
                      <SelectItem key={t} value={t}>
                        {TRANSMISSION_LABELS[t]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="rent-in-dual">Dual controls</Label>
            <Controller
              control={control}
              name="hasDualControls"
              render={({ field }) => (
                <div className="flex h-9 items-center">
                  <Switch
                    id="rent-in-dual"
                    checked={field.value}
                    onCheckedChange={field.onChange}
                  />
                </div>
              )}
            />
          </div>
        </div>
      </fieldset>

      <div className="grid items-start gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="rent-in-provider">Provider</Label>
          <Input
            id="rent-in-provider"
            placeholder="e.g. XYZ Transport"
            {...errorProps("rent-in-provider-error", errors.provider?.message)}
            {...register("provider")}
          />
          <FieldError id="rent-in-provider-error" message={errors.provider?.message} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="rent-in-contact">Provider contact (optional)</Label>
          <Input
            id="rent-in-contact"
            {...errorProps("rent-in-contact-error", errors.providerContact?.message)}
            {...register("providerContact")}
          />
          <FieldError
            id="rent-in-contact-error"
            message={errors.providerContact?.message}
          />
        </div>
      </div>

      <PeriodFields
        start={register("startsAt")}
        end={register("endsAt")}
        startError={errors.startsAt?.message}
        endError={errors.endsAt?.message}
      />
      <RateFields
        rateType={watch("rateType")}
        onRateTypeChange={(v) => setValue("rateType", v, { shouldValidate: true })}
        amount={register("rateAmount")}
        rateTypeError={errors.rateType?.message}
        amountError={errors.rateAmount?.message}
        startsAt={watch("startsAt")}
        endsAt={watch("endsAt")}
        amountValue={watch("rateAmount")}
      />
      <div className="grid gap-2">
        <Label htmlFor="rent-in-notes">Notes (optional)</Label>
        <Textarea
          id="rent-in-notes"
          rows={2}
          maxLength={1000}
          {...errorProps("rent-in-notes-error", errors.notes?.message)}
          {...register("notes")}
        />
        <FieldError id="rent-in-notes-error" message={errors.notes?.message} />
      </div>

      <FormErrorAlert error={handled.has(code ?? "") ? null : book.error} />
      <p className="text-muted-foreground text-xs">
        Rented vehicles don&apos;t count toward your plan&apos;s vehicle limit.
        The odometer is recorded at handover and return.
      </p>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <SubmitButton pending={book.isPending}>Book rental</SubmitButton>
      </DialogFooter>
    </form>
  );
};

/** Loads the branch's offered classes, then shows the form. */
const RentInBody = (props: {
  onDone: () => void;
  onBooked: (rental: VehicleRentalIn) => void;
}) => {
  const { branchId } = useActiveBranch();
  const profile = useBranchProfile(branchId ?? "");

  if (!branchId) return null;
  if (profile.isPending) {
    return (
      <div className="grid gap-4" aria-busy="true">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-9 w-full" />
        ))}
        <span className="sr-only">Loading</span>
      </div>
    );
  }
  if (profile.isError) {
    return (
      <div className="flex flex-col items-start gap-2 text-sm">
        <p className="text-muted-foreground">
          Couldn&apos;t load this branch&apos;s vehicle classes.
        </p>
        <Button
          variant="outline"
          size="sm"
          onClick={() => profile.refetch()}
          disabled={profile.isFetching}
        >
          Retry
        </Button>
      </div>
    );
  }
  const offered = profile.data.offeredVehicleClasses;
  if (offered.length === 0) {
    return (
      <div className="grid gap-3 text-sm">
        <p>
          This branch offers no vehicle classes yet, so it can&apos;t rent
          vehicles in. Add the branch&apos;s licence and classes first.
        </p>
        <Button asChild variant="outline" className="justify-self-start">
          <Link href={settingsBranchProfile(branchId)}>Open branch profile</Link>
        </Button>
      </div>
    );
  }
  return <RentInForm offered={offered} {...props} />;
};

/** Rent an outside vehicle into the active branch. */
export const RentInDialog = ({
  open,
  onOpenChange,
  branchName,
  onBooked,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  branchName: string;
  onBooked: (rental: VehicleRentalIn) => void;
}) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
      <DialogHeader>
        <DialogTitle>Rent a vehicle</DialogTitle>
        <DialogDescription>
          Rent an outside vehicle into {branchName}. A vehicle rented before is
          found again by its registration number.
        </DialogDescription>
      </DialogHeader>
      {open && (
        <RentInBody onDone={() => onOpenChange(false)} onBooked={onBooked} />
      )}
    </DialogContent>
  </Dialog>
);
