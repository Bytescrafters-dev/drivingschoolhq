"use client";

import { CheckIcon, TagIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useApplicationLabels } from "@/hooks/licence-applications/useApplicationLabels";
import { labelsText, withLabel } from "@/lib/licence-applications";
import { cn } from "@/lib/utils";
import { APPLICATION_LABELS } from "@/shared/constants/licence-applications";
import type { ApplicationColorLabel } from "@/types/licence-application";

/** Small consecutive bars, one per selected label (no placeholders), with a text alternative. */
export const LabelBars = ({ labels, className }: { labels: ApplicationColorLabel[]; className?: string }) => {
  if (labels.length === 0) return null;
  const text = labelsText(labels);
  return (
    <span className={cn("flex items-center gap-0.5", className)} title={text}>
      {APPLICATION_LABELS.filter((l) => labels.includes(l.value)).map((l) => (
        <span key={l.value} aria-hidden className={cn("h-1.5 w-4 rounded-full", l.swatch)} />
      ))}
      <span className="sr-only">{text}</span>
    </span>
  );
};

/**
 * The header's five label toggles (APPLICATIONS_MANAGE), any status. Each says its colour and
 * state and shows a check when on, so colour isn't the only signal. Read-only: the chosen ones.
 */
export const ApplicationLabelToggles = ({
  applicationId,
  customerId,
  labels: serverLabels,
  canEdit,
}: {
  applicationId: string;
  customerId: string;
  labels: ApplicationColorLabel[];
  canEdit: boolean;
}) => {
  const { labels, toggle, closedBranch } = useApplicationLabels(applicationId, serverLabels, customerId);
  if (!canEdit || closedBranch) {
    if (labels.length === 0) return null;
    return (
      <span className="flex items-center gap-1.5" title={closedBranch ? "This branch is closed: labels are read-only" : undefined}>
        <LabelBars labels={labels} />
      </span>
    );
  }
  return (
    <div role="group" aria-label="Colour labels" className="flex items-center gap-1.5">
      {APPLICATION_LABELS.map((l) => {
        const on = labels.includes(l.value);
        return (
          <button
            key={l.value}
            type="button"
            aria-pressed={on}
            aria-label={`${l.name} label`}
            title={`${l.name} label${on ? " (selected)" : ""}`}
            onClick={() => toggle(l.value, !on)}
            className={cn(
              "focus-visible:ring-ring flex size-6 items-center justify-center rounded-full border-2 transition-colors focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none",
              l.ring,
              on ? l.swatch : "bg-transparent hover:opacity-80",
            )}
          >
            {on && <CheckIcon className="size-3.5 text-white dark:text-neutral-900" strokeWidth={3} aria-hidden />}
          </button>
        );
      })}
    </div>
  );
};

/** The list's "Labels" filter: any of the chosen colours (server-side). */
export const LabelFilter = ({
  value,
  onChange,
}: {
  value: ApplicationColorLabel[];
  onChange: (labels: ApplicationColorLabel[]) => void;
}) => (
  <Popover>
    <PopoverTrigger asChild>
      <Button variant="outline" className="w-full justify-start font-normal" aria-label={value.length ? `Labels filter: ${labelsText(value).replace("Labels: ", "")}` : "Labels filter"}>
        <TagIcon />
        {value.length ? <LabelBars labels={value} /> : <span className="text-muted-foreground">Any label</span>}
      </Button>
    </PopoverTrigger>
    <PopoverContent align="start" className="w-56">
      <p className="text-muted-foreground mb-2 text-xs">Applications with any of these labels.</p>
      <ul className="grid gap-2">
        {APPLICATION_LABELS.map((l) => {
          const id = `label-filter-${l.value}`;
          const on = value.includes(l.value);
          return (
            <li key={l.value} className="flex items-center gap-2">
              <Checkbox id={id} checked={on} onCheckedChange={(c) => onChange(withLabel(value, l.value, c === true))} />
              <span aria-hidden className={cn("h-2 w-4 rounded-full", l.swatch)} />
              <Label htmlFor={id} className="font-normal">
                {l.name}
              </Label>
            </li>
          );
        })}
      </ul>
      {value.length > 0 && (
        <Button variant="ghost" size="sm" className="mt-2 w-full" onClick={() => onChange([])}>
          Clear labels
        </Button>
      )}
    </PopoverContent>
  </Popover>
);
