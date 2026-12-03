"use client";

import { useState } from "react";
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
import { CUSTOMER_SORTS } from "@/shared/constants/customers";
import type { TenantMeBranch } from "@/types/auth";
import type { CustomerListFilters } from "@/types/customer";

const ALL = "all";

type Props = {
  filters: CustomerListFilters;
  branches: TenantMeBranch[];
  branchName: string;
  onChange: (changes: Record<string, string | null>) => void;
};

export const CustomerFilters = ({ filters, branches, branchName, onChange }: Props) => {
  // Local text so typing stays responsive; the URL updates after a pause.
  const [search, setSearch] = useState(filters.search);
  const pushSearch = useDebouncedCallback(
    (value: string) => onChange({ q: value.trim() || null }),
    300,
  );
  const short = search.trim().length === 1;

  return (
    <div className="grid gap-3">
      <div className="relative">
        <Label htmlFor="customer-search" className="sr-only">
          Search customers
        </Label>
        <SearchIcon
          className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
          aria-hidden
        />
        <Input
          id="customer-search"
          type="search"
          placeholder="Search by name, phone, NIC, passport or customer number"
          maxLength={100}
          className="pr-9 pl-9"
          value={search}
          aria-describedby="customer-search-hint"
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
              onChange({ q: null });
            }}
          >
            <XIcon />
          </Button>
        )}
      </div>
      <p id="customer-search-hint" className="text-muted-foreground -mt-1 text-xs">
        {short
          ? "Type at least 2 characters."
          : "2 characters search names and phones; numbers and identities need 3+."}
      </p>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Select
          value={filters.scope}
          onValueChange={(v) =>
            onChange({ scope: v === "SCHOOL" ? "school" : null, branch: null })
          }
        >
          <SelectTrigger className="w-full" aria-label="Which customers">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="BRANCH">Registered at {branchName}</SelectItem>
            <SelectItem value="SCHOOL">Whole school</SelectItem>
          </SelectContent>
        </Select>

        {filters.scope === "SCHOOL" && (
          <Select
            value={filters.registeredBranchId ?? ALL}
            onValueChange={(v) => onChange({ branch: v === ALL ? null : v })}
          >
            <SelectTrigger className="w-full" aria-label="Registering branch">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Any registering branch</SelectItem>
              {branches.map((b) => (
                <SelectItem key={b.id} value={b.id}>
                  Registered at {b.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}

        <Select
          value={filters.status}
          // ACTIVE is the default, so it isn't written to the URL.
          onValueChange={(v) => onChange({ status: v === "ACTIVE" ? null : v })}
        >
          <SelectTrigger className="w-full" aria-label="Status">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ACTIVE">Active</SelectItem>
            <SelectItem value="INACTIVE">Inactive</SelectItem>
            <SelectItem value="ALL">All statuses</SelectItem>
          </SelectContent>
        </Select>

        <Select
          value={filters.sort}
          onValueChange={(v) => onChange({ sort: v === "createdAt" ? null : v })}
        >
          <SelectTrigger className="w-full" aria-label="Sort">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {CUSTOMER_SORTS.map((s) => (
              <SelectItem key={s.value} value={s.value}>
                Sort: {s.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
};
