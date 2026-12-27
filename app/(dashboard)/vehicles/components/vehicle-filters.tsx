"use client";

import { useState } from "react";
import { CERTIFICATE_STATUSES } from "@/lib/vehicles";
import type { TrainingCertificateStatus } from "@/types/vehicle";
import { useDebouncedCallback } from "use-debounce";
import { SearchIcon, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const ALL = "all";

const CERTIFICATE_STATUS_LABELS: Record<TrainingCertificateStatus, string> = {
  NOT_RECORDED: "Certificate not recorded",
  VALID: "Certificate valid",
  EXPIRING_SOON: "Certificate expiring soon",
  EXPIRED: "Certificate expired",
};

/** A class filter option; `count` is omitted when unknown. */
export type ClassFilterOption = { code: string; name: string; count?: number };

const HOLDINGS = [
  { value: "OWN", label: "Own" },
  { value: "BORROWED", label: "Borrowed" },
  { value: "RENTED_IN", label: "Rented in" },
];

type Props = {
  search: string;
  vehicleClass: string | null;
  holding: string | null;
  certificate: string | null;
  classOptions: ClassFilterOption[];
  onChange: (key: "q" | "class" | "holding" | "cert", value: string | null) => void;
};

export const VehicleFilters = ({
  search: initialSearch,
  vehicleClass,
  holding,
  certificate,
  classOptions,
  onChange,
}: Props) => {
  // Local text so typing stays responsive; the URL updates after a pause.
  const [search, setSearch] = useState(initialSearch);
  const pushSearch = useDebouncedCallback(
    (value: string) => onChange("q", value.trim() || null),
    300,
  );

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_14rem_11rem_12rem]">
      <div className="relative">
        <Label htmlFor="vehicle-search" className="sr-only">
          Search by registration, make or model
        </Label>
        <SearchIcon
          className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
          aria-hidden
        />
        <Input
          id="vehicle-search"
          type="search"
          placeholder="Search registration, make or model"
          maxLength={100}
          className="pr-9 pl-9"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            pushSearch(e.target.value);
          }}
        />
        {search && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="absolute top-1/2 right-1 size-7 -translate-y-1/2"
            aria-label="Clear search"
            onClick={() => {
              setSearch("");
              pushSearch.cancel();
              onChange("q", null);
            }}
          >
            <XIcon />
          </Button>
        )}
      </div>

      <Select
        value={vehicleClass ?? ALL}
        onValueChange={(v) => onChange("class", v === ALL ? null : v)}
      >
        <SelectTrigger className="w-full" aria-label="Filter by vehicle class">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>All classes</SelectItem>
          {classOptions.map((c) => (
            <SelectItem key={c.code} value={c.code}>
              {c.code} — {c.name}
              {c.count !== undefined && ` (${c.count})`}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select
        value={holding ?? ALL}
        onValueChange={(v) => onChange("holding", v === ALL ? null : v)}
      >
        <SelectTrigger className="w-full" aria-label="Filter by holding">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>All holdings</SelectItem>
          {HOLDINGS.map((h) => (
            <SelectItem key={h.value} value={h.value}>
              {h.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select
        value={certificate ?? ALL}
        onValueChange={(v) => onChange("cert", v === ALL ? null : v)}
      >
        <SelectTrigger className="w-full" aria-label="Filter by DMT training vehicle certificate">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>Any certificate</SelectItem>
          {CERTIFICATE_STATUSES.map((s) => (
            <SelectItem key={s} value={s}>
              {CERTIFICATE_STATUS_LABELS[s]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
};
