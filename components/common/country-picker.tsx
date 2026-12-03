"use client";

import { useId, useMemo, useState } from "react";
import { CheckIcon, ChevronsUpDownIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { COUNTRY_OPTIONS, countryName } from "@/shared/constants/countries";

/**
 * Searchable country select (ISO alpha-2). Type to filter by name or code;
 * Enter picks the first match.
 */
export const CountryPicker = ({
  id,
  value,
  onChange,
  placeholder = "Choose a country",
  allowClear = false,
  invalid,
  describedBy,
}: {
  id: string;
  value: string;
  onChange: (code: string) => void;
  placeholder?: string;
  /** Offer "None" (an empty value). */
  allowClear?: boolean;
  invalid?: boolean;
  describedBy?: string;
}) => {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return COUNTRY_OPTIONS;
    return COUNTRY_OPTIONS.filter(
      (c) => c.name.toLowerCase().includes(q) || c.code.toLowerCase() === q,
    );
  }, [query]);

  const pick = (code: string) => {
    onChange(code);
    setOpen(false);
    setQuery("");
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          className={cn(
            "w-full justify-between font-normal",
            !value && "text-muted-foreground",
          )}
        >
          <span className="truncate">{value ? countryName(value) : placeholder}</span>
          <ChevronsUpDownIcon className="opacity-50" aria-hidden />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-(--radix-popover-trigger-width) min-w-64 p-0" align="start">
        <div className="border-b p-2">
          <Input
            autoFocus
            placeholder="Search countries"
            aria-label="Search countries"
            aria-controls={listId}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && matches[0]) {
                e.preventDefault();
                pick(matches[0].code);
              }
            }}
          />
        </div>
        <ul id={listId} role="listbox" aria-label="Countries" className="max-h-64 overflow-y-auto p-1">
          {allowClear && !query && (
            <li role="option" aria-selected={!value}>
              <button
                type="button"
                className="hover:bg-accent text-muted-foreground flex w-full items-center rounded-sm px-2 py-1.5 text-left text-sm"
                onClick={() => pick("")}
              >
                None
              </button>
            </li>
          )}
          {matches.length === 0 ? (
            <li className="text-muted-foreground px-2 py-1.5 text-sm">No country found.</li>
          ) : (
            matches.map((c) => (
              <li key={c.code} role="option" aria-selected={c.code === value}>
                <button
                  type="button"
                  className="hover:bg-accent focus-visible:bg-accent flex w-full items-center justify-between gap-2 rounded-sm px-2 py-1.5 text-left text-sm outline-none"
                  onClick={() => pick(c.code)}
                >
                  <span>
                    {c.name}
                    <span className="text-muted-foreground"> · {c.code}</span>
                  </span>
                  {c.code === value && <CheckIcon className="size-4" aria-hidden />}
                </button>
              </li>
            ))
          )}
        </ul>
      </PopoverContent>
    </Popover>
  );
};
