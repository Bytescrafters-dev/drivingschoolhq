"use client";

import { useState, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import {
  AwardIcon,
  BookOpenIcon,
  CarFrontIcon,
  CarIcon,
  ChevronDownIcon,
  CircleDashedIcon,
  FlagIcon,
  HistoryIcon,
  IdCardIcon,
  PencilLineIcon,
  ShieldQuestionIcon,
  StethoscopeIcon,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { FieldError, errorProps } from "@/components/common/field-error";
import { FormErrorAlert } from "@/components/common/form-feedback";
import { useConfirmStage } from "@/hooks/licence-applications/useApplicationMutations";
import { useApplicationStages } from "@/hooks/licence-applications/useLicenceApplications";
import {
  getApiErrorCode,
  getApiErrorMessage,
  isGloballyHandledError,
} from "@/lib/api/error-messages";
import { formatDateTime } from "@/lib/dates";
import { canConfirmStage, groupStages, type StageGroups } from "@/lib/licence-applications";
import { cn } from "@/lib/utils";
import { STAGE_APPLICABILITY_LABELS, STAGE_PROGRESS_LABELS } from "@/shared/constants/licence-applications";
import type {
  ApplicationStage,
  StageApplicability,
  StageDetermination,
  StageProgress,
  StageType,
} from "@/types/licence-application";
import { MedicalHeaderLine, MedicalStage } from "./medical-stage";
import { TheoryHeaderLine, TheoryStage, type TheoryAccess } from "./theory-stage";
import { WrittenTestHeaderLine, WrittenTestStage, type WrittenTestAccess } from "./written-test-stage";
import { LearnerPermitStage, PermitHeaderLine, type PermitAccess } from "./learner-permit-stage";
import { PracticalHeaderLine, PracticalStage, type PracticalAccess } from "./practical-stage";
import { PracticalTestHeaderLine, PracticalTestStage, type PracticalTestAccess } from "./practical-test-stage";
import { IssuanceHeaderLine, LicenceIssuanceStage, type IssuanceAccess } from "./licence-issuance-stage";

export const ApplicabilityBadge = ({ value }: { value: StageApplicability }) => {
  const label = STAGE_APPLICABILITY_LABELS[value];
  switch (value) {
    case "REQUIRED":
      return <Badge variant="outline">{label}</Badge>;
    case "OPTIONAL":
      return (
        <Badge className="border-transparent bg-sky-100 text-sky-900 dark:bg-sky-500/20 dark:text-sky-200">
          {label}
        </Badge>
      );
    case "EXEMPT":
      return <Badge variant="secondary">{label}</Badge>;
    case "CONDITIONAL":
      return (
        <Badge className="border-transparent bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200">
          {label}
        </Badge>
      );
  }
};

const DETERMINATION_LABELS: Record<StageDetermination["kind"], string> = {
  CONFIRMED: "Confirmed",
  FOLLOWED_WRITTEN_TEST: "Followed the written test",
  RESET: "Reset — classes or existing licence changed",
};

const PROGRESS_STYLES: Record<StageProgress, string> = {
  PENDING: "text-muted-foreground",
  IN_PROGRESS: "border-transparent bg-sky-100 text-sky-900 dark:bg-sky-500/20 dark:text-sky-200",
  COMPLETED: "border-transparent bg-emerald-100 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-200",
};

const ProgressBadge = ({ value }: { value: StageProgress }) => (
  <Badge variant="outline" className={PROGRESS_STYLES[value]}>
    {STAGE_PROGRESS_LABELS[value] ?? value}
  </Badge>
);

type MedicalAccess = {
  applicationId: string;
  /** MEDICAL_ASSESSMENTS_VIEW. */
  canView: boolean;
  /** canWrite(MEDICAL_ASSESSMENTS_MANAGE) and the application is open. */
  canManage: boolean;
  /** APPLICATIONS_MANAGE: open certificate scans. */
  canViewScans: boolean;
};

type StageAccess = {
  medical: MedicalAccess;
  theory: TheoryAccess;
  writtenTest: WrittenTestAccess;
  learnerPermit: PermitAccess;
  practical: PracticalAccess;
  practicalTest: PracticalTestAccess;
  licenceIssuance: IssuanceAccess;
};

const STAGE_ICONS: Record<StageType, LucideIcon> = {
  MEDICAL_ASSESSMENT: StethoscopeIcon,
  THEORY_TRAINING: BookOpenIcon,
  WRITTEN_TEST: PencilLineIcon,
  LEARNER_PERMIT: IdCardIcon,
  PRACTICAL_TRAINING: CarIcon,
  PRACTICAL_TEST: FlagIcon,
  LICENCE_ISSUANCE: AwardIcon,
};

// Full class strings per accordion group, so Tailwind can see them.
const ICON_CIRCLE_STYLES = {
  stage:
    "group-data-[state=open]/stage:border-primary group-data-[state=open]/stage:bg-primary group-data-[state=open]/stage:text-primary-foreground",
  vclass:
    "group-data-[state=open]/vclass:border-primary group-data-[state=open]/vclass:bg-primary group-data-[state=open]/vclass:text-primary-foreground",
};

/** An icon in a circle: muted while its accordion item is closed, solid primary while open. */
const IconCircle = ({ icon: Icon, group }: { icon: LucideIcon; group: keyof typeof ICON_CIRCLE_STYLES }) => (
  <span
    className={cn(
      "bg-muted text-muted-foreground flex size-8 shrink-0 items-center justify-center rounded-full border transition-colors",
      ICON_CIRCLE_STYLES[group]
    )}
  >
    <Icon className="size-4" aria-hidden />
  </span>
);

const StageIcon = ({ stageType }: { stageType: string }) => (
  <IconCircle icon={STAGE_ICONS[stageType as StageType] ?? CircleDashedIcon} group="stage" />
);

/** Stage types with their own module: the collapsed line and the expanded body. */
const STAGE_DETAILS: Record<
  string,
  {
    header: (stage: ApplicationStage) => ReactNode;
    body: (stage: ApplicationStage, access: StageAccess) => ReactNode;
    notRequired: (stage: ApplicationStage) => boolean;
  }
> = {
  MEDICAL_ASSESSMENT: {
    header: (stage) => stage.medical && <MedicalHeaderLine medical={stage.medical} />,
    body: (stage, { medical }) => (
      <MedicalStage
        applicationId={medical.applicationId}
        medical={stage.medical}
        canView={medical.canView}
        canManage={medical.canManage}
        canViewScans={medical.canViewScans}
      />
    ),
    notRequired: (stage) => stage.medical?.summaryCode === "NOT_REQUIRED",
  },
  THEORY_TRAINING: {
    header: (stage) => stage.theory && <TheoryHeaderLine theory={stage.theory} />,
    body: (stage, { theory }) => <TheoryStage theory={stage.theory} access={theory} />,
    notRequired: (stage) => stage.theory?.summaryCode === "NOT_REQUIRED",
  },
  WRITTEN_TEST: {
    header: (stage) => stage.writtenTest && <WrittenTestHeaderLine summary={stage.writtenTest} />,
    body: (stage, { writtenTest }) => <WrittenTestStage summary={stage.writtenTest} access={writtenTest} />,
    notRequired: (stage) => stage.writtenTest?.summaryCode === "NOT_REQUIRED",
  },
  LEARNER_PERMIT: {
    header: (stage) => stage.learnerPermit && <PermitHeaderLine summary={stage.learnerPermit} />,
    body: (stage, { learnerPermit }) => <LearnerPermitStage summary={stage.learnerPermit} access={learnerPermit} />,
    notRequired: (stage) => stage.learnerPermit?.summaryCode === "NOT_REQUIRED",
  },
  PRACTICAL_TRAINING: {
    header: (stage) => stage.practical && <PracticalHeaderLine summary={stage.practical} />,
    body: (stage, { practical }) => (
      <PracticalStage
        summary={stage.practical}
        applicationVehicleClassId={stage.vehicleClass?.applicationVehicleClassId ?? null}
        access={practical}
      />
    ),
    notRequired: (stage) => stage.practical?.overall.status === "NOT_REQUIRED",
  },
  PRACTICAL_TEST: {
    header: (stage) => stage.practicalTest && <PracticalTestHeaderLine summary={stage.practicalTest} />,
    body: (stage, { practicalTest }) => (
      <PracticalTestStage
        summary={stage.practicalTest}
        applicationVehicleClassId={stage.vehicleClass?.applicationVehicleClassId ?? null}
        access={practicalTest}
      />
    ),
    notRequired: (stage) => stage.practicalTest?.class?.summaryCode === "NOT_REQUIRED",
  },
  LICENCE_ISSUANCE: {
    header: (stage) => stage.licenceIssuance && <IssuanceHeaderLine summary={stage.licenceIssuance} />,
    body: (_stage, { licenceIssuance }) => <LicenceIssuanceStage access={licenceIssuance} />,
    // Always required: every application ends with the recorded endorsement.
    notRequired: () => false,
  },
};

const StageRow = ({
  stage,
  canConfirm,
  onConfirm,
  access,
}: {
  stage: ApplicationStage;
  canConfirm: boolean;
  onConfirm: (stage: ApplicationStage) => void;
  access: StageAccess;
}) => {
  const confirmable = canConfirm && canConfirmStage(stage);
  const followsWrittenTest =
    stage.stageType === "THEORY_TRAINING" && stage.configuredApplicability === "CONDITIONAL";
  const details = STAGE_DETAILS[stage.stageType];
  const muted = stage.applicability === "EXEMPT" || Boolean(details?.notRequired(stage));

  return (
    <AccordionItem
      value={stage.id}
      className="group/stage bg-card data-[state=open]:border-primary/40 overflow-hidden rounded-lg border transition-[border-color,box-shadow] last:border-b data-[state=open]:shadow-[inset_4px_0_0_var(--primary)]"
    >
      {/* The trigger's header (h3) fills the row so every chevron sits at the right edge;
          the confirm button wraps below it (it can't sit inside the trigger button). */}
      <div className="group-data-[state=open]/stage:bg-primary/5 flex flex-wrap items-start gap-x-2 px-4 transition-colors group-data-[state=open]/stage:border-b [&>h3]:min-w-0 [&>h3]:basis-full">
        <AccordionTrigger className="py-3 hover:no-underline">
          <span className="flex items-start gap-3">
            <StageIcon stageType={stage.stageType} />
            <span className="grid gap-1">
              <span className={cn("flex flex-wrap items-center gap-2 font-medium", muted && "text-muted-foreground")}>
                {stage.label}
                <ApplicabilityBadge value={stage.applicability} />
                <ProgressBadge value={stage.progressStatus} />
              </span>
              <span className="text-muted-foreground text-xs font-normal">
                {stage.kind === "OFFICIAL" ? "DMT step" : "School training"}
                {followsWrittenTest && " · Follows the written test"}
              </span>
              {details?.header(stage)}
            </span>
          </span>
        </AccordionTrigger>
        {confirmable && stage.needsDetermination && (
          <Button size="sm" className="mb-3" onClick={() => onConfirm(stage)}>
            <ShieldQuestionIcon />
            Confirm with DMT
          </Button>
        )}
      </div>
      <AccordionContent className="grid gap-4 px-4 pt-4">
        {details ? (
          details.body(stage, access)
        ) : (
          <p className="text-muted-foreground text-xs">Progress for this step is tracked in a later module.</p>
        )}
        {(stage.resolvedApplicability && stage.determinedAt) || (confirmable && !stage.needsDetermination) ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            {stage.resolvedApplicability && stage.determinedAt ? (
              <span className="text-muted-foreground text-xs">
                Confirmed {formatDateTime(stage.determinedAt)}
                {stage.determinedBy && ` by ${stage.determinedBy.fullName}`}
                {stage.determinationNotes && ` · ${stage.determinationNotes}`}
              </span>
            ) : (
              <span />
            )}
            {confirmable && !stage.needsDetermination && (
              <Button size="sm" variant="ghost" onClick={() => onConfirm(stage)}>
                Change DMT answer
              </Button>
            )}
          </div>
        ) : null}
        {stage.determinations.length > 0 && (
          <Collapsible>
            <CollapsibleTrigger className="text-muted-foreground hover:text-foreground group flex items-center gap-1 text-xs">
              <HistoryIcon className="size-3" aria-hidden />
              DMT answers ({stage.determinations.length})
              <ChevronDownIcon className="size-3 transition-transform group-data-[state=open]:rotate-180" aria-hidden />
            </CollapsibleTrigger>
            <CollapsibleContent>
              <ul className="mt-2 grid gap-1.5 border-l pl-3">
                {stage.determinations.map((d) => (
                  <li key={d.id} className="text-xs">
                    <span className="font-medium">{DETERMINATION_LABELS[d.kind] ?? d.kind}</span>
                    {d.resolvedApplicability && ` → ${STAGE_APPLICABILITY_LABELS[d.resolvedApplicability]}`}
                    <span className="text-muted-foreground">
                      {" "}
                      · {formatDateTime(d.createdAt)} · {d.actor.fullName}
                    </span>
                    {d.notes && <div className="text-muted-foreground">{d.notes}</div>}
                  </li>
                ))}
              </ul>
            </CollapsibleContent>
          </Collapsible>
        )}
      </AccordionContent>
    </AccordionItem>
  );
};

// ── Confirm with the DMT ───────────────────────────────────────────────────

const ConfirmForm = ({
  applicationId,
  stage,
  onDone,
}: {
  applicationId: string;
  stage: ApplicationStage;
  onDone: () => void;
}) => {
  const confirm = useConfirmStage(applicationId);
  const [value, setValue] = useState<"REQUIRED" | "EXEMPT" | "">(
    stage.resolvedApplicability === "REQUIRED" || stage.resolvedApplicability === "EXEMPT"
      ? stage.resolvedApplicability
      : "",
  );
  const [notes, setNotes] = useState("");
  const [errors, setErrors] = useState<{ value?: string; notes?: string }>({});

  const submit = () => {
    const trimmed = notes.trim();
    const next = {
      value: value ? undefined : "Choose what the DMT said",
      notes: trimmed ? undefined : "Say how it was confirmed",
    };
    setErrors(next);
    if (!value || !trimmed) return;
    confirm.mutate(
      { stageId: stage.id, applicability: value, notes: trimmed },
      {
        onSuccess: () => {
          toast.success(`${stage.label}: ${STAGE_APPLICABILITY_LABELS[value]}`);
          onDone();
        },
        onError: (e) => {
          const code = getApiErrorCode(e);
          if (code === "REASON_REQUIRED" || code === "VALIDATION_FAILED") {
            setErrors({ notes: getApiErrorMessage(e) ?? undefined });
          } else if (isGloballyHandledError(e)) onDone();
          else if (
            code === "STAGE_NOT_CONDITIONAL" ||
            code === "STAGE_FOLLOWS_WRITTEN_TEST" ||
            code === "STAGE_CLASS_WITHDRAWN" ||
            code === "WRITTEN_TEST_HAS_RECORDS" ||
            code === "LEARNER_PERMIT_HAS_RECORDS" ||
            code === "PRACTICAL_TEST_HAS_RECORDS" ||
            code === "APPLICATION_STAGE_NOT_FOUND" ||
            code === "INVALID_APPLICATION_TRANSITION" ||
            code === "BRANCH_CLOSED"
          ) {
            toast.error(getApiErrorMessage(e));
            onDone();
          }
        },
      },
    );
  };

  return (
    <div className="grid gap-5">
      <div className="grid gap-2">
        <span className="text-sm font-medium" id="stage-answer-label">
          The DMT says this stage is
        </span>
        <RadioGroup
          aria-labelledby="stage-answer-label"
          value={value}
          onValueChange={(v) => setValue(v as "REQUIRED" | "EXEMPT")}
          disabled={confirm.isPending}
          className="gap-2"
          aria-describedby={errors.value ? "stage-answer-error" : undefined}
        >
          <div className="flex items-start gap-2">
            <RadioGroupItem id="stage-required" value="REQUIRED" className="mt-0.5" />
            <Label htmlFor="stage-required" className="grid gap-0.5 font-normal">
              Required
              {stage.stageType === "WRITTEN_TEST" && (
                <span className="text-muted-foreground text-xs">Written test training becomes offered.</span>
              )}
            </Label>
          </div>
          <div className="flex items-start gap-2">
            <RadioGroupItem id="stage-exempt" value="EXEMPT" className="mt-0.5" />
            <Label htmlFor="stage-exempt" className="grid gap-0.5 font-normal">
              Not needed (exempt)
              {stage.stageType === "WRITTEN_TEST" && (
                <span className="text-muted-foreground text-xs">Written test training isn&apos;t needed either.</span>
              )}
            </Label>
          </div>
        </RadioGroup>
        <FieldError id="stage-answer-error" message={errors.value} />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="stage-notes">How was it confirmed?</Label>
        <Textarea
          id="stage-notes"
          rows={2}
          maxLength={1000}
          placeholder="e.g. DMT Werahera counter, 8 Dec, ref 77"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          disabled={confirm.isPending}
          {...errorProps("stage-notes-error", errors.notes)}
        />
        <FieldError id="stage-notes-error" message={errors.notes} />
      </div>
      <FormErrorAlert
        error={["REASON_REQUIRED", "VALIDATION_FAILED"].includes(getApiErrorCode(confirm.error) ?? "") ? null : confirm.error}
      />
      <DialogFooter>
        <Button variant="outline" onClick={onDone} disabled={confirm.isPending}>
          Cancel
        </Button>
        <Button onClick={submit} disabled={confirm.isPending}>
          Save
        </Button>
      </DialogFooter>
    </div>
  );
};

// ── Tab ────────────────────────────────────────────────────────────────────

const StageList = ({
  stages,
  canConfirm,
  onConfirm,
  access,
  openStageType,
}: {
  stages: ApplicationStage[];
  canConfirm: boolean;
  onConfirm: (stage: ApplicationStage) => void;
  access: StageAccess;
  /** `?stage=` from a link (e.g. the Written Tests page): opened on arrival. */
  openStageType: string | null;
}) => (
  // Several can be open at once.
  <Accordion
    type="multiple"
    className="grid gap-3"
    defaultValue={openStageType ? stages.filter((s) => s.stageType === openStageType).map((s) => s.id) : []}
  >
    {stages.map((s) => (
      <StageRow key={s.id} stage={s} canConfirm={canConfirm} onConfirm={onConfirm} access={access} />
    ))}
  </Accordion>
);

type ClassGroup = StageGroups["classes"][number];

/** One vehicle class: a box whose body holds its practical training and test stages. */
const ClassRow = ({
  group,
  canConfirm,
  onConfirm,
  access,
  openStageType,
}: {
  group: ClassGroup;
  canConfirm: boolean;
  onConfirm: (stage: ApplicationStage) => void;
  access: StageAccess;
  openStageType: string | null;
}) => {
  const { vehicleClass, stages } = group;
  const withdrawn = vehicleClass.status === "WITHDRAWN";
  return (
    <AccordionItem
      value={vehicleClass.applicationVehicleClassId}
      className={cn(
        "group/vclass bg-card data-[state=open]:border-primary/40 overflow-hidden rounded-lg border transition-[border-color,box-shadow] last:border-b data-[state=open]:shadow-[inset_4px_0_0_var(--primary)]",
        withdrawn && "opacity-60"
      )}
    >
      <div className="group-data-[state=open]/vclass:bg-primary/5 px-4 transition-colors group-data-[state=open]/vclass:border-b">
        <AccordionTrigger className="py-3 hover:no-underline">
          <span className="flex items-start gap-3">
            <IconCircle icon={CarFrontIcon} group="vclass" />
            <span className="grid gap-1">
              <span className="flex flex-wrap items-center gap-2">
                <span className={cn("font-mono font-medium", withdrawn && "line-through")}>{vehicleClass.code}</span>
                <span className={cn("font-normal", withdrawn && "line-through")}>{vehicleClass.name}</span>
                {withdrawn && <Badge variant="secondary">Withdrawn</Badge>}
              </span>
              {/* Where each of the class's steps stands, visible while collapsed. */}
              <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-normal">
                {stages.map((s) => (
                  <span key={s.id} className="text-muted-foreground flex items-center gap-1.5">
                    {s.label}
                    <ProgressBadge value={s.progressStatus} />
                  </span>
                ))}
              </span>
            </span>
          </span>
        </AccordionTrigger>
      </div>
      <AccordionContent className="px-4 pt-4">
        <StageList
          stages={stages}
          canConfirm={canConfirm}
          onConfirm={onConfirm}
          access={access}
          openStageType={openStageType}
        />
      </AccordionContent>
    </AccordionItem>
  );
};

const ClassList = ({
  classes,
  canConfirm,
  onConfirm,
  access,
  openStageType,
}: {
  classes: ClassGroup[];
  canConfirm: boolean;
  onConfirm: (stage: ApplicationStage) => void;
  access: StageAccess;
  openStageType: string | null;
}) => (
  <Accordion
    type="multiple"
    className="grid gap-3"
    // A `?stage=` link to a class step opens its class too.
    defaultValue={
      openStageType
        ? classes
            .filter((g) => g.stages.some((s) => s.stageType === openStageType))
            .map((g) => g.vehicleClass.applicationVehicleClassId)
        : []
    }
  >
    {classes.map((g) => (
      <ClassRow
        key={g.vehicleClass.applicationVehicleClassId}
        group={g}
        canConfirm={canConfirm}
        onConfirm={onConfirm}
        access={access}
        openStageType={openStageType}
      />
    ))}
  </Accordion>
);

/** The application's steps; conditional ones are confirmed with the DMT. */
export const StagesTab = ({
  applicationId,
  canConfirm,
  canViewMedical,
  canManageMedical,
  canViewScans,
  theory,
  writtenTest,
  learnerPermit,
  practical,
  canViewPracticalTests,
  canViewIssuanceCopy,
}: {
  applicationId: string;
  /** APPLICATIONS_MANAGE and the application is open. */
  canConfirm: boolean;
  /** MEDICAL_ASSESSMENTS_VIEW. */
  canViewMedical: boolean;
  /** canWrite(MEDICAL_ASSESSMENTS_MANAGE) and the application is open. */
  canManageMedical: boolean;
  /** APPLICATIONS_MANAGE: open certificate scans. */
  canViewScans: boolean;
  /** Written test training access (without the application id). */
  theory: Omit<TheoryAccess, "applicationId">;
  /** Official written test access (without the application id). */
  writtenTest: Omit<WrittenTestAccess, "applicationId">;
  /** Learner permit access (without the application id). */
  learnerPermit: Omit<PermitAccess, "applicationId">;
  /** Practical training access (without the application id). */
  practical: Omit<PracticalAccess, "applicationId">;
  /** PRACTICAL_TEST_VIEW: the practical test details and actions in each class item. */
  canViewPracticalTests: boolean;
  /** LICENCE_ISSUANCE_RECORD: open the endorsement copy. */
  canViewIssuanceCopy: boolean;
}) => {
  const stages = useApplicationStages(applicationId);
  const searchParams = useSearchParams();
  // Old `?tab=practical-tests` links open the practical test items.
  const openStageType =
    searchParams.get("stage") ?? (searchParams.get("tab") === "practical-tests" ? "PRACTICAL_TEST" : null);
  const access: StageAccess = {
    medical: { applicationId, canView: canViewMedical, canManage: canManageMedical, canViewScans },
    theory: { applicationId, ...theory },
    writtenTest: { applicationId, ...writtenTest },
    learnerPermit: { applicationId, ...learnerPermit },
    practical: { applicationId, ...practical },
    practicalTest: { applicationId, canView: canViewPracticalTests },
    licenceIssuance: { applicationId, canViewCopy: canViewIssuanceCopy },
  };
  const [confirming, setConfirming] = useState<ApplicationStage | null>(null);

  if (stages.isPending) {
    return (
      <div className="grid gap-3" aria-busy="true">
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-28 w-full" />
        <span className="sr-only">Loading stages</span>
      </div>
    );
  }
  if (stages.isError) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed p-10 text-center">
        <p className="font-medium">Couldn&apos;t load the stages</p>
        <Button variant="outline" onClick={() => stages.refetch()} disabled={stages.isFetching}>
          Retry
        </Button>
      </div>
    );
  }

  const groups = groupStages(stages.data);
  // Licence issuance is the last step: it gets its own card after the classes.
  const isFinal = (s: ApplicationStage) => s.stageType === "LICENCE_ISSUANCE";
  const applicationStages = groups.shared.filter((s) => !isFinal(s));
  const finalStages = groups.shared.filter(isFinal);
  return (
    <div className="grid gap-6">
      <p className="text-muted-foreground text-sm">
        Steps of this application. Open a step for its details. Progress is worked out from what&apos;s
        recorded. A stage to confirm with the
        DMT never means &ldquo;not needed&rdquo; until it&apos;s confirmed.
      </p>
      {applicationStages.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Application</CardTitle>
          </CardHeader>
          <CardContent>
            <StageList stages={applicationStages} canConfirm={canConfirm} onConfirm={setConfirming} access={access} openStageType={openStageType} />
          </CardContent>
        </Card>
      )}
      {groups.classes.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Trial</CardTitle>
          </CardHeader>
          <CardContent>
            <ClassList
              classes={groups.classes}
              canConfirm={canConfirm}
              onConfirm={setConfirming}
              access={access}
              openStageType={openStageType}
            />
          </CardContent>
        </Card>
      )}
      {finalStages.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Finalize</CardTitle>
          </CardHeader>
          <CardContent>
            <StageList
              stages={finalStages}
              canConfirm={canConfirm}
              onConfirm={setConfirming}
              access={access}
              openStageType={openStageType}
            />
          </CardContent>
        </Card>
      )}

      <Dialog open={Boolean(confirming)} onOpenChange={(o) => !o && setConfirming(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{confirming?.label}: confirm with the DMT</DialogTitle>
            <DialogDescription>
              Record what the DMT confirmed for this application. Earlier answers stay in the
              history.
            </DialogDescription>
          </DialogHeader>
          {confirming && (
            <ConfirmForm
              key={confirming.id}
              applicationId={applicationId}
              stage={confirming}
              onDone={() => setConfirming(null)}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};
