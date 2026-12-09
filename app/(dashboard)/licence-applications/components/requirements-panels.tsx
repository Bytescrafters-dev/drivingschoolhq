import type { ReactNode } from "react";
import { FileTextIcon, InfoIcon, ListChecksIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { describeRule, rulesForClasses } from "@/lib/licence-applications";
import {
  APPLICABILITY_LABELS,
  EVALUATION_POINT_LABELS,
} from "@/shared/constants/licence-applications";
import type {
  ApplicationConfiguration,
  EvaluationPoint,
  StageRequirement,
} from "@/types/licence-application";

const StageList = ({ title, stages }: { title: string; stages: StageRequirement[] }) =>
  stages.length ? (
    <div className="grid gap-1.5">
      <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">{title}</p>
      <ul className="grid gap-1.5">
        {stages.map((s) => (
          <li key={s.id} className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
            <span className={s.applicability === "EXEMPT" ? "text-muted-foreground line-through" : ""}>
              {/* Label from the API; never hard-coded. */}
              {s.label}
              {s.scope === "VEHICLE_CLASS" && (
                <span className="text-muted-foreground"> · for each class</span>
              )}
            </span>
            <Badge variant={s.applicability === "REQUIRED" ? "secondary" : "outline"}>
              {APPLICABILITY_LABELS[s.applicability] ?? s.applicability}
            </Badge>
            {s.instructions && (
              <span className="text-muted-foreground w-full text-xs">{s.instructions}</span>
            )}
          </li>
        ))}
      </ul>
    </div>
  ) : null;

/** Documents to collect and the stages this application includes. */
export const WhatYouNeedPanel = ({
  config,
  documentsAction,
}: {
  config: ApplicationConfiguration;
  /** e.g. a link to the application's Documents tab. */
  documentsAction?: ReactNode;
}) => {
  const documents = [...config.documentRequirements].sort((a, b) => a.sortOrder - b.sortOrder);
  const stages = [...config.stageRequirements].sort((a, b) => a.sortOrder - b.sortOrder);
  return (
    <Card className="wrap-anywhere">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ListChecksIcon className="size-4" aria-hidden />
          What you&apos;ll need
        </CardTitle>
        <CardDescription>From the published requirements for this type.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-5">
        <div className="grid gap-1.5">
          <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
            Documents
          </p>
          {documents.length === 0 ? (
            <p className="text-muted-foreground text-sm">None listed.</p>
          ) : (
            <ul className="grid gap-2">
              {documents.map((d) => (
                <li key={d.id} className="flex gap-2 text-sm">
                  <FileTextIcon className="text-muted-foreground mt-0.5 size-4 shrink-0" aria-hidden />
                  <span className="grid gap-0.5">
                    <span>
                      {d.label}{" "}
                      <span className="text-muted-foreground">
                        ({d.isRequired ? "required" : "optional"})
                      </span>
                    </span>
                    {d.instructions && (
                      <span className="text-muted-foreground text-xs">{d.instructions}</span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {documentsAction}
        </div>
        <StageList title="DMT steps" stages={stages.filter((s) => s.kind === "OFFICIAL")} />
        <StageList
          title="School training"
          stages={stages.filter((s) => s.kind === "SCHOOL_ACTIVITY")}
        />
        {(config.instructions || config.regulatorySource) && (
          <div className="text-muted-foreground grid gap-1 border-t pt-3 text-xs">
            {config.instructions && <p>{config.instructions}</p>}
            {config.regulatorySource && <p>Source: {config.regulatorySource}</p>}
          </div>
        )}
      </CardContent>
    </Card>
  );
};

/** Advisory guidelines for the selected classes. */
export const GuidelinesPanel = ({
  config,
  selectedCodes,
}: {
  config: ApplicationConfiguration;
  selectedCodes: string[];
}) => {
  const rules = rulesForClasses(config.eligibilityRules, selectedCodes);
  return (
    <Card className="wrap-anywhere">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <InfoIcon className="size-4" aria-hidden />
          Guidelines to review
        </CardTitle>
        <CardDescription>Advisory — the DMT decides eligibility.</CardDescription>
      </CardHeader>
      <CardContent>
        {rules.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            {selectedCodes.length
              ? "No guidelines for the selected classes."
              : "Choose classes to see the guidelines that apply."}
          </p>
        ) : (
          <ul className="grid gap-3">
            {rules.map((rule) => {
              const detail = describeRule(rule);
              const when = EVALUATION_POINT_LABELS[rule.evaluationPoint as EvaluationPoint];
              return (
                <li key={rule.id} className="grid gap-0.5 text-sm">
                  <span className="font-medium">{rule.title}</span>
                  {rule.description && (
                    <span className="text-muted-foreground">{rule.description}</span>
                  )}
                  <span className="text-muted-foreground flex flex-wrap gap-x-2 text-xs">
                    {detail && <span>{detail}</span>}
                    {when && <span>· {when}</span>}
                    {rule.vehicleClasses.length > 0 && (
                      <span>· Classes {rule.vehicleClasses.map((c) => c.code).join(", ")}</span>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
};
