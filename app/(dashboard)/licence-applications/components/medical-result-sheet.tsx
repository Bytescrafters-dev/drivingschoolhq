"use client";

import { useRef, useState } from "react";
import { Controller, useFieldArray, useForm, useWatch, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { FileTextIcon, Loader2Icon, PaperclipIcon, PlusIcon, Trash2Icon, XIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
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
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { FieldError, errorProps } from "@/components/common/field-error";
import { useMedicalResult, type MedicalResultRequest } from "@/hooks/licence-applications/useApplicationMutations";
import { getApiErrorCode, getApiErrorMessage } from "@/lib/api/error-messages";
import { formatDateTime, todayInColombo } from "@/lib/dates";
import {
  DOCUMENT_FILE_ACCEPT,
  canRestrictAll,
  correctionDefaults,
  documentContentType,
  documentFileIssue,
  documentUploadMessage,
  emptyRestrictionRow,
  formatFileSize,
  newResultDefaults,
  restrictedClasses,
  resultFormIssues,
  resultPayload,
  type MedicalResultForm,
  type MedicalResultMode,
} from "@/lib/licence-applications";
import {
  MEDICAL_OUTCOMES,
  MEDICAL_OUTCOME_LABELS,
  RESTRICTION_TYPES,
  RESTRICTION_TYPE_LABELS,
} from "@/shared/constants/licence-applications";
import type {
  ApplicationDocument,
  MedicalAssessment,
  MedicalClassCurrent,
  MedicalOutcome,
  RestrictionType,
} from "@/types/licence-application";
import { closeOnStaleError } from "./medical-appointment-dialogs";

export type ResultTarget =
  | { mode: "record"; assessment: MedicalAssessment }
  | { mode: "past" }
  | { mode: "correct"; assessment: MedicalAssessment };

const TITLES: Record<MedicalResultMode, string> = {
  record: "Record the medical result",
  past: "Record a past assessment",
  correct: "Correct a medical result",
};

const ALL = "__all__";

// Backend errors that belong to a field.
const FIELD_ERRORS: Record<string, keyof MedicalResultForm> = {
  MEDICAL_ASSESSMENT_DATE_IN_FUTURE: "assessmentDate",
  CERTIFICATE_ISSUE_DATE_IN_FUTURE: "certificateIssuedDate",
  CERTIFICATE_DATES_INVALID: "certificateExpiryDate",
  REASON_REQUIRED: "reason",
  MEDICAL_RESTRICTIONS_REQUIRED: "restrictions",
  MEDICAL_RESTRICTION_OUTCOME_MISMATCH: "restrictions",
  MEDICAL_RESTRICTION_CLASS_NOT_COVERED: "restrictions",
  MEDICAL_RESTRICTION_INSTRUCTIONS_REQUIRED: "restrictions",
  DUPLICATE_MEDICAL_RESTRICTION: "restrictions",
};
// The uploaded file can't be used again: upload afresh on retry.
const FILE_RESET_CODES = new Set(["FILE_ALREADY_USED", "FILE_NOT_FOUND", "FILE_TYPE_MISMATCH"]);

const useResultResolver = (mode: MedicalResultMode): Resolver<MedicalResultForm> => {
  const today = useRef(todayInColombo()).current;
  const schema = z.custom<MedicalResultForm>().superRefine((value, ctx) => {
    for (const issue of resultFormIssues(value, { today, mode })) {
      ctx.addIssue({ code: "custom", path: issue.path, message: issue.message });
    }
  });
  return zodResolver(schema) as unknown as Resolver<MedicalResultForm>;
};

/** Array-level error message (RHF puts it on the array or its `root`). */
const arrayError = (error: unknown): string | undefined => {
  const e = error as { message?: string; root?: { message?: string } } | undefined;
  return e?.message ?? e?.root?.message;
};

const ResultForm = ({
  applicationId,
  target,
  classes,
  certificateItem,
  onDone,
  onBusyChange,
}: {
  applicationId: string;
  target: ResultTarget;
  classes: MedicalClassCurrent[];
  /** The checklist's medical certificate item (null = not configured). */
  certificateItem: ApplicationDocument | null;
  onDone: () => void;
  onBusyChange: (busy: boolean) => void;
}) => {
  const mode = target.mode;
  const result = useMedicalResult(applicationId);
  const [requestId] = useState(() => crypto.randomUUID());
  const today = useRef(todayInColombo()).current;
  const fileInput = useRef<HTMLInputElement>(null);
  const [scan, setScan] = useState<File | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  // Kept across retries so the scan isn't uploaded twice.
  const [uploadedFileId, setUploadedFileId] = useState<string | null>(null);
  const [alert, setAlert] = useState<string | null>(null);
  // Per-call callbacks may not run after unmount: clear "busy" before closing.
  const done = () => {
    onBusyChange(false);
    onDone();
  };

  const form = useForm<MedicalResultForm>({
    resolver: useResultResolver(mode),
    defaultValues:
      mode === "correct"
        ? correctionDefaults(target.assessment, classes)
        : newResultDefaults(
            classes,
            mode === "record" ? { provider: target.assessment.provider ?? "NTMI", location: target.assessment.location } : {},
          ),
  });
  const { errors } = form.formState;
  const restrictionsArray = useFieldArray({ control: form.control, name: "restrictions" });
  const watched = useWatch({ control: form.control }) as MedicalResultForm;
  const values = { ...form.getValues(), ...watched };
  const restricted = restrictedClasses(values);
  const allowAll = canRestrictAll(values);
  const pending = result.isPending;
  const canCollect = Boolean(certificateItem);
  const alreadyCollected = Boolean(certificateItem?.collected);

  const setAllOutcomes = (outcome: MedicalOutcome) => {
    values.classes.forEach((c, i) => {
      if (c.selected) form.setValue(`classes.${i}.outcome`, outcome, { shouldValidate: form.formState.isSubmitted });
    });
  };

  const pickScan = (file: File | undefined) => {
    if (fileInput.current) fileInput.current.value = "";
    if (!file) return;
    const issue = documentFileIssue(file) ?? (documentContentType(file) ? null : "Choose a PDF, JPEG or PNG file.");
    setScanError(issue);
    if (!issue) {
      setScan(file);
      setUploadedFileId(null);
    }
  };

  const submit = form.handleSubmit((v) => {
    setAlert(null);
    const body = resultPayload(v, {
      canCollect: canCollect && !alreadyCollected,
      ...(uploadedFileId ? { certificateFileId: uploadedFileId } : {}),
    });
    const request: MedicalResultRequest =
      target.mode === "record"
        ? { mode: "record", assessmentId: target.assessment.id, input: body }
        : target.mode === "past"
          ? { mode: "past", input: { ...body, requestId } }
          : { mode: "correct", assessmentId: target.assessment.id, input: { ...body, requestId, reason: v.reason.trim() } };
    const contentType = scan ? documentContentType(scan) : null;
    onBusyChange(true);
    result.mutate(
      {
        request,
        ...(scan && contentType && canCollect ? { file: { file: scan, contentType } } : {}),
        onUploaded: setUploadedFileId,
      },
      {
        onSuccess: () => {
          toast.success(mode === "correct" ? "Medical result corrected" : "Medical result recorded", {
            description: "If the guidelines were reviewed, review the medical guideline again on the Guidelines tab.",
            duration: 8000,
          });
          done();
        },
        onError: (e) => {
          if (closeOnStaleError(e, done)) return;
          const code = getApiErrorCode(e) ?? "";
          if (FILE_RESET_CODES.has(code)) setUploadedFileId(null);
          const fieldName = FIELD_ERRORS[code];
          if (fieldName) {
            form.setError(fieldName, { message: getApiErrorMessage(e) ?? undefined });
            return;
          }
          setAlert(documentUploadMessage(code) ?? getApiErrorMessage(e));
        },
        onSettled: () => onBusyChange(false),
      },
    );
  });

  const textField = (
    name: "provider" | "location" | "certificateNumber",
    label: string,
    placeholder: string,
  ) => (
    <div className="grid gap-2">
      <Label htmlFor={`mr-${name}`}>{label}</Label>
      <Input id={`mr-${name}`} placeholder={placeholder} maxLength={200} disabled={pending} {...form.register(name)} />
    </div>
  );
  const dateField = (
    name: "assessmentDate" | "certificateIssuedDate" | "certificateExpiryDate",
    label: string,
    max?: string,
  ) => (
    <div className="grid gap-2">
      <Label htmlFor={`mr-${name}`}>{label}</Label>
      <Input
        id={`mr-${name}`}
        type="date"
        max={max}
        disabled={pending}
        {...errorProps(`mr-${name}-error`, errors[name]?.message)}
        {...form.register(name)}
      />
      <FieldError id={`mr-${name}-error`} message={errors[name]?.message} />
    </div>
  );

  return (
    <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col" noValidate>
      <div className="grid gap-6 overflow-y-auto px-4 pb-4">
        {mode === "correct" && (
          <div className="grid gap-2">
            <Label htmlFor="mr-reason">What was wrong?</Label>
            <Textarea
              id="mr-reason"
              rows={2}
              maxLength={1000}
              placeholder="e.g. Class B1 was entered as not fit; the certificate says fit"
              disabled={pending}
              {...errorProps("mr-reason-error", errors.reason?.message)}
              {...form.register("reason")}
            />
            <FieldError id="mr-reason-error" message={errors.reason?.message} />
            <p className="text-muted-foreground text-xs">
              The corrected record stays visible as superseded. Start from its values below and change what was
              wrong.
            </p>
          </div>
        )}

        <section className="grid gap-4" aria-labelledby="mr-assessment">
          <h3 id="mr-assessment" className="text-sm font-semibold">
            Assessment
          </h3>
          {dateField("assessmentDate", "Assessment date", today)}
          <div className="grid gap-4 sm:grid-cols-2">
            {textField("provider", "Provider", "e.g. NTMI")}
            {textField("location", "Location (optional)", "e.g. NTMI Narahenpita")}
          </div>
        </section>

        <section className="grid gap-4" aria-labelledby="mr-certificate">
          <h3 id="mr-certificate" className="text-sm font-semibold">
            Certificate
          </h3>
          {textField("certificateNumber", "Certificate number (optional)", "As printed")}
          <div className="grid gap-4 sm:grid-cols-2">
            {dateField("certificateIssuedDate", "Issue date (optional)", today)}
            {dateField("certificateExpiryDate", "Expiry date (only if printed)")}
          </div>
        </section>

        <section className="grid gap-3" aria-labelledby="mr-classes">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div className="grid gap-0.5">
              <h3 id="mr-classes" className="text-sm font-semibold">
                Classes covered
              </h3>
              <p className="text-muted-foreground text-xs">Tick only what the certificate covers.</p>
            </div>
            <Select onValueChange={(v) => setAllOutcomes(v as MedicalOutcome)} disabled={pending} value="">
              <SelectTrigger size="sm" className="w-56" aria-label="Same outcome for all selected classes">
                <SelectValue placeholder="Same outcome for all selected" />
              </SelectTrigger>
              <SelectContent>
                {MEDICAL_OUTCOMES.map((o) => (
                  <SelectItem key={o} value={o}>
                    {MEDICAL_OUTCOME_LABELS[o]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <ul className="grid gap-2">
            {values.classes.map((c, i) => {
              const outcomeError = errors.classes?.[i]?.outcome?.message;
              return (
                <li key={c.applicationVehicleClassId} className="grid gap-2 rounded-md border p-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <Controller
                      control={form.control}
                      name={`classes.${i}.selected`}
                      render={({ field }) => (
                        <div className="flex items-center gap-2">
                          <Checkbox
                            id={`mr-class-${i}`}
                            checked={field.value}
                            onCheckedChange={(on) => field.onChange(on === true)}
                            disabled={pending}
                          />
                          <Label htmlFor={`mr-class-${i}`} className="font-mono">
                            {c.code}
                          </Label>
                        </div>
                      )}
                    />
                    <Controller
                      control={form.control}
                      name={`classes.${i}.outcome`}
                      render={({ field }) => (
                        <Select
                          value={field.value || undefined}
                          onValueChange={field.onChange}
                          disabled={pending || !c.selected}
                        >
                          <SelectTrigger
                            size="sm"
                            className="min-w-52 flex-1"
                            aria-label={`Outcome for ${c.code}`}
                            {...errorProps(`mr-class-${i}-error`, outcomeError)}
                          >
                            <SelectValue placeholder={c.selected ? "Choose the outcome" : "Not covered"} />
                          </SelectTrigger>
                          <SelectContent>
                            {MEDICAL_OUTCOMES.map((o) => (
                              <SelectItem key={o} value={o}>
                                {MEDICAL_OUTCOME_LABELS[o]}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}
                    />
                  </div>
                  <FieldError id={`mr-class-${i}-error`} message={outcomeError} />
                  {c.selected && (
                    <Input
                      placeholder="Note for this class (optional)"
                      aria-label={`Note for ${c.code}`}
                      maxLength={1000}
                      disabled={pending}
                      {...form.register(`classes.${i}.notes`)}
                    />
                  )}
                </li>
              );
            })}
          </ul>
          <FieldError id="mr-classes-error" message={arrayError(errors.classes)} />
        </section>

        {restricted.length > 0 && (
          <section className="grid gap-3" aria-labelledby="mr-restrictions">
            <div className="grid gap-0.5">
              <h3 id="mr-restrictions" className="text-sm font-semibold">
                Restrictions
              </h3>
              <p className="text-muted-foreground text-xs">
                As printed by the authority for {restricted.map((c) => c.code).join(", ")}. Not taken from the
                customer&apos;s driving conditions.
              </p>
            </div>
            {restrictionsArray.fields.map((row, i) => {
              const rowErrors = errors.restrictions?.[i];
              return (
                <div key={row.id} className="grid gap-2 rounded-md border p-3">
                  <div className="grid gap-2 sm:grid-cols-2">
                    <Controller
                      control={form.control}
                      name={`restrictions.${i}.classId`}
                      render={({ field }) => (
                        <div className="grid gap-1">
                          <Select
                            value={field.value === "" ? (allowAll ? ALL : undefined) : field.value}
                            onValueChange={(v) => field.onChange(v === ALL ? "" : v)}
                            disabled={pending}
                          >
                            <SelectTrigger
                              size="sm"
                              className="w-full"
                              aria-label="Applies to"
                              {...errorProps(`mr-r${i}-class-error`, rowErrors?.classId?.message)}
                            >
                              <SelectValue placeholder="Applies to" />
                            </SelectTrigger>
                            <SelectContent>
                              {allowAll && <SelectItem value={ALL}>All selected classes</SelectItem>}
                              {restricted.map((c) => (
                                <SelectItem key={c.applicationVehicleClassId} value={c.applicationVehicleClassId}>
                                  Class {c.code}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <FieldError id={`mr-r${i}-class-error`} message={rowErrors?.classId?.message} />
                        </div>
                      )}
                    />
                    <Controller
                      control={form.control}
                      name={`restrictions.${i}.restrictionType`}
                      render={({ field }) => (
                        <div className="grid gap-1">
                          <Select
                            value={field.value || undefined}
                            onValueChange={(v) => field.onChange(v as RestrictionType)}
                            disabled={pending}
                          >
                            <SelectTrigger
                              size="sm"
                              className="w-full"
                              aria-label="Restriction"
                              {...errorProps(`mr-r${i}-type-error`, rowErrors?.restrictionType?.message)}
                            >
                              <SelectValue placeholder="Restriction" />
                            </SelectTrigger>
                            <SelectContent>
                              {RESTRICTION_TYPES.map((t) => (
                                <SelectItem key={t} value={t}>
                                  {RESTRICTION_TYPE_LABELS[t]}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <FieldError id={`mr-r${i}-type-error`} message={rowErrors?.restrictionType?.message} />
                        </div>
                      )}
                    />
                  </div>
                  <Input
                    placeholder={
                      values.restrictions[i]?.restrictionType === "OTHER"
                        ? "Describe the restriction"
                        : "Instructions (optional)"
                    }
                    aria-label="Instructions"
                    maxLength={1000}
                    disabled={pending}
                    {...errorProps(`mr-r${i}-instr-error`, rowErrors?.instructions?.message)}
                    {...form.register(`restrictions.${i}.instructions`)}
                  />
                  <FieldError id={`mr-r${i}-instr-error`} message={rowErrors?.instructions?.message} />
                  <div className="flex items-center gap-2">
                    <Input
                      placeholder="Authority reference (optional)"
                      aria-label="Authority reference"
                      maxLength={200}
                      disabled={pending}
                      {...form.register(`restrictions.${i}.authorityReference`)}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Remove this restriction"
                      onClick={() => restrictionsArray.remove(i)}
                      disabled={pending}
                    >
                      <Trash2Icon />
                    </Button>
                  </div>
                </div>
              );
            })}
            <div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  restrictionsArray.append({
                    ...emptyRestrictionRow(),
                    classId: allowAll ? "" : (restricted[0]?.applicationVehicleClassId ?? ""),
                  })
                }
                disabled={pending}
              >
                <PlusIcon />
                Add restriction
              </Button>
            </div>
            <Controller
              control={form.control}
              name="restrictionDetailsPending"
              render={({ field }) => (
                <div className="flex items-start gap-2">
                  <Checkbox
                    id="mr-pending"
                    checked={field.value}
                    onCheckedChange={(on) => field.onChange(on === true)}
                    disabled={pending}
                    className="mt-0.5"
                  />
                  <Label htmlFor="mr-pending" className="grid gap-0.5 font-normal">
                    Restriction details to follow
                    <span className="text-muted-foreground text-xs">
                      The stage stays open until the details are recorded (by a correction).
                    </span>
                  </Label>
                </div>
              )}
            />
            <FieldError id="mr-restrictions-error" message={arrayError(errors.restrictions)} />
          </section>
        )}

        <div className="grid gap-2">
          <Label htmlFor="mr-notes">Notes (optional)</Label>
          <Textarea
            id="mr-notes"
            rows={2}
            maxLength={2000}
            placeholder="Operational notes only, no diagnoses"
            disabled={pending}
            {...form.register("notes")}
          />
        </div>

        {canCollect && certificateItem && (
          <section className="grid gap-3" aria-labelledby="mr-checklist">
            <h3 id="mr-checklist" className="text-sm font-semibold">
              Checklist: {certificateItem.label}
            </h3>
            {alreadyCollected ? (
              <p className="text-muted-foreground text-xs">Already marked collected on the checklist.</p>
            ) : (
              <Controller
                control={form.control}
                name="markCollected"
                render={({ field }) => (
                  <div className="grid gap-2">
                    <div className="flex items-center gap-2">
                      <Checkbox
                        id="mr-collected"
                        checked={field.value}
                        onCheckedChange={(on) => field.onChange(on === true)}
                        disabled={pending}
                      />
                      <Label htmlFor="mr-collected" className="font-normal">
                        Certificate collected
                      </Label>
                    </div>
                    {field.value && (
                      <Input
                        placeholder="Note (optional), e.g. Original sighted"
                        aria-label="Collection note"
                        maxLength={500}
                        disabled={pending}
                        {...form.register("collectionNotes")}
                      />
                    )}
                  </div>
                )}
              />
            )}
            <div className="grid gap-1.5">
              <input
                ref={fileInput}
                type="file"
                accept={DOCUMENT_FILE_ACCEPT}
                className="sr-only"
                tabIndex={-1}
                aria-hidden
                onChange={(e) => pickScan(e.target.files?.[0])}
              />
              {scan ? (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <FileTextIcon className="size-4" aria-hidden />
                  <span className="max-w-56 truncate font-medium" title={scan.name}>
                    {scan.name}
                  </span>
                  <span className="text-muted-foreground">{formatFileSize(scan.size)}</span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setScan(null);
                      setUploadedFileId(null);
                    }}
                    disabled={pending}
                  >
                    <XIcon />
                    Remove
                  </Button>
                </div>
              ) : (
                <div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => fileInput.current?.click()}
                    disabled={pending}
                  >
                    <PaperclipIcon />
                    Attach certificate scan (optional)
                  </Button>
                </div>
              )}
              <p className="text-muted-foreground text-xs">
                PDF, JPEG or PNG up to 10 MB. It becomes the checklist&apos;s copy, linked to this result
                {certificateItem.file ? "; the current scan stays in the document's history" : ""}.
              </p>
              {scanError && (
                <p role="alert" className="text-destructive text-xs">
                  {scanError}
                </p>
              )}
            </div>
          </section>
        )}

        {alert && (
          <p role="alert" className="border-destructive/40 text-destructive rounded-md border p-3 text-sm">
            {alert}
          </p>
        )}
      </div>

      <SheetFooter className="border-t sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" onClick={onDone} disabled={pending}>
          Cancel
        </Button>
        <Button type="submit" disabled={pending}>
          {pending && <Loader2Icon className="animate-spin" />}
          {result.step === "uploading"
            ? "Uploading scan…"
            : result.step === "saving"
              ? "Saving…"
              : alert
                ? "Try again"
                : mode === "correct"
                  ? "Save correction"
                  : "Save result"}
        </Button>
      </SheetFooter>
    </form>
  );
};

/** Record / record past / correct a medical result. */
export const MedicalResultSheet = ({
  applicationId,
  target,
  classes,
  certificateItem,
  onOpenChange,
}: {
  applicationId: string;
  /** null while closed. */
  target: ResultTarget | null;
  classes: MedicalClassCurrent[];
  certificateItem: ApplicationDocument | null;
  onOpenChange: (open: boolean) => void;
}) => {
  // Don't close mid-upload (the result would still be saved unseen).
  const [busy, setBusy] = useState(false);
  const appointment = target && target.mode !== "past" ? target.assessment.appointment : null;
  return (
    <Sheet open={Boolean(target)} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <SheetContent className="flex w-full flex-col gap-0 sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>{target ? TITLES[target.mode] : ""}</SheetTitle>
          <SheetDescription>
            {target?.mode === "correct"
              ? "A correction is a new record that replaces this result."
              : "Record what the medical authority reported. The software never decides fitness."}
            {appointment && ` Appointment: ${formatDateTime(appointment.scheduledAt)}.`}
          </SheetDescription>
        </SheetHeader>
        {target && (
          <ResultForm
            key={target.mode === "past" ? "past" : `${target.mode}-${target.assessment.id}`}
            applicationId={applicationId}
            target={target}
            classes={classes}
            certificateItem={certificateItem}
            onDone={() => onOpenChange(false)}
            onBusyChange={setBusy}
          />
        )}
      </SheetContent>
    </Sheet>
  );
};
