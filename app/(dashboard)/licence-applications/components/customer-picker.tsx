"use client";

import { useState } from "react";
import Link from "next/link";
import { useDebounce } from "use-debounce";
import { SearchIcon, UserPlusIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { useCustomers } from "@/hooks/customers/useCustomers";
import { formatCustomerPhone } from "@/lib/customers";
import { usePermissions } from "@/hooks/auth/usePermissions";
import { CUSTOMERS_CREATE_FOR_APPLICATION } from "@/shared/constants/pageUrls";
import { TenantPermission } from "@/shared/constants/permissions";
import type { CustomerSummary } from "@/types/customer";
import { CustomerAvatar } from "@/components/customers/customer-photo";
import {
  CustomerIdentity,
  SpecialAssessmentBadge,
} from "@/components/customers/customer-badges";

/** Searches active customers across the whole school. */
export const CustomerPicker = ({
  onPick,
}: {
  onPick: (customer: CustomerSummary) => void;
}) => {
  const { canWrite } = usePermissions();
  const canRegister = canWrite(TenantPermission.CUSTOMERS_MANAGE);
  const [text, setText] = useState("");
  const [search] = useDebounce(text.trim(), 300);
  const searching = search.length >= 2;
  const results = useCustomers(
    {
      scope: "SCHOOL",
      registeredBranchId: null,
      status: "ACTIVE",
      search,
      sort: "name",
      page: 1,
      pageSize: 10,
    },
    searching,
  );

  return (
    <div className="grid gap-3">
      <div className="grid gap-2">
        <Label htmlFor="pick-customer">Find the customer</Label>
        <div className="relative">
          <SearchIcon
            className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
            aria-hidden
          />
          <Input
            id="pick-customer"
            type="search"
            autoFocus
            className="pl-9"
            placeholder="Name, phone, NIC, passport or customer number"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </div>
        <p className="text-muted-foreground text-xs">
          Searches active customers in the whole school. Type at least 2
          characters (3+ for numbers and identities).
        </p>
      </div>

      {searching &&
        (results.isPending ? (
          <div className="grid gap-2" aria-busy="true">
            {Array.from({ length: 3 }, (_, i) => (
              <Skeleton key={i} className="h-14 w-full" />
            ))}
            <span className="sr-only">Searching</span>
          </div>
        ) : results.isError ? (
          <p className="text-destructive text-sm">Couldn&apos;t search customers. Try again.</p>
        ) : results.data.items.length === 0 ? (
          <p className="text-muted-foreground text-sm">No active customer matches.</p>
        ) : (
          <ul className="grid gap-2" aria-label="Matching customers">
            {results.data.items.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => onPick(c)}
                  className="hover:bg-accent/50 focus-visible:ring-ring flex w-full items-start gap-3 rounded-lg border p-3 text-left transition-colors focus-visible:ring-2 focus-visible:outline-none"
                >
                  <CustomerAvatar customerId={c.id} photo={c.profilePhoto} name={c.nameWithInitials} />
                  <span className="grid min-w-0 gap-0.5">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{c.nameWithInitials}</span>
                      <span className="text-muted-foreground font-mono text-xs">
                        {c.customerNumber}
                      </span>
                      {c.requiresSpecialDrivingAssessment && <SpecialAssessmentBadge />}
                    </span>
                    <span className="text-muted-foreground flex flex-wrap gap-x-3 text-xs">
                      <CustomerIdentity
                        nicNumber={c.nicNumber}
                        passportNumber={c.passportNumber}
                        passportCountry={c.passportCountry}
                      />
                      <span>{formatCustomerPhone(c.phone)}</span>
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ))}

      {canRegister && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted-foreground">Not registered yet?</span>
          {/* Comes back here with the new customer chosen. */}
          <Button asChild variant="outline" size="sm">
            <Link href={CUSTOMERS_CREATE_FOR_APPLICATION}>
              <UserPlusIcon />
              Register customer
            </Link>
          </Button>
        </div>
      )}
    </div>
  );
};
