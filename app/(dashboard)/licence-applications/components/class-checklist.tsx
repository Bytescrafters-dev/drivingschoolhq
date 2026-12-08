import Link from "next/link";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { CLASS_UNAVAILABLE_LABELS } from "@/shared/constants/licence-applications";
import type { ConfigVehicleClass } from "@/types/licence-application";

/**
 * The classes a version allows. Unavailable ones are disabled with the
 * reason, unless already on the draft (those stay valid).
 */
export const ClassChecklist = ({
  classes,
  value,
  onChange,
  keepCodes = [],
  lockedReasons = {},
  branchProfileHref,
  error,
  disabled = false,
}: {
  classes: ConfigVehicleClass[];
  value: string[];
  onChange: (codes: string[]) => void;
  /** Codes already on the draft: always selectable. */
  keepCodes?: string[];
  /** Codes that can't be ticked or unticked, with why (e.g. completed). */
  lockedReasons?: Record<string, string>;
  /** Shown to managers next to an unavailable reason. */
  branchProfileHref?: string;
  error?: string;
  disabled?: boolean;
}) => (
  <fieldset className="grid gap-2" aria-describedby={error ? "class-checklist-error" : undefined}>
    <legend className="sr-only">Vehicle classes</legend>
    <div className="grid gap-2 sm:grid-cols-2">
      {classes.map((c) => {
        const locked = lockedReasons[c.code];
        const unavailable = c.available === false && !keepCodes.includes(c.code);
        const checked = value.includes(c.code);
        const id = `class-${c.code}`;
        return (
          <div
            key={c.id}
            className={cn(
              "flex items-start gap-3 rounded-lg border p-3",
              checked && "border-primary/60 bg-primary/5",
              (unavailable || locked) && "opacity-60",
            )}
          >
            <Checkbox
              id={id}
              className="mt-0.5"
              checked={checked}
              disabled={disabled || unavailable || Boolean(locked)}
              onCheckedChange={(v) =>
                onChange(
                  v === true ? [...value, c.code] : value.filter((code) => code !== c.code),
                )
              }
            />
            <div className="grid gap-0.5">
              <Label htmlFor={id} className="flex flex-wrap items-baseline gap-x-2 font-normal">
                <span className="font-semibold">{c.code}</span>
                <span className="text-sm">{c.name}</span>
              </Label>
              {locked ? (
                <span className="text-muted-foreground text-xs">{locked}</span>
              ) : unavailable && c.unavailableReason && (
                <span className="text-muted-foreground text-xs">
                  {c.unavailableReason === "VEHICLE_CLASS_NOT_OFFERED"
                    ? `This branch doesn't offer class ${c.code}`
                    : CLASS_UNAVAILABLE_LABELS[c.unavailableReason]}
                  {branchProfileHref && (
                    <>
                      {" · "}
                      <Link href={branchProfileHref} className="underline underline-offset-4">
                        Branch profile
                      </Link>
                    </>
                  )}
                </span>
              )}
            </div>
          </div>
        );
      })}
    </div>
    {error && (
      <p id="class-checklist-error" className="text-destructive text-xs" role="alert">
        {error}
      </p>
    )}
  </fieldset>
);
