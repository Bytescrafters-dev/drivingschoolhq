"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useDebouncedCallback } from "use-debounce";
import { FilePlusIcon, FileTextIcon, ScanLineIcon, SearchIcon, XIcon } from "lucide-react";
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
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ListPagination } from "@/components/common/list-pagination";
import { NoPermissionState } from "@/components/common/no-permission-state";
import { PageSectionHeader } from "@/components/common/page-section-header";
import { useActiveBranch } from "@/components/branches/active-branch-provider";
import { CustomerIdentity } from "@/components/customers/customer-badges";
import { usePermissions } from "@/hooks/auth/usePermissions";
import { useVehicleClasses } from "@/hooks/branches/useVehicleClasses";
import {
  useApplicationTypes,
  useApplications,
} from "@/hooks/licence-applications/useLicenceApplications";
import { formatCalendarDate, formatDate } from "@/lib/dates";
import { LabelBars, LabelFilter } from "@/components/licence-applications/application-labels";
import { isStatusFilter, parseLabels } from "@/lib/licence-applications";
import { DEFAULT_PAGE_SIZE, PAGE_SIZE_OPTIONS } from "@/shared/constants/common";
import {
  APPLICATION_SORTS,
  APPLICATION_STATUS_TABS,
  DEFAULT_APPLICATION_STATUS,
} from "@/shared/constants/licence-applications";
import {
  LICENCE_APPLICATIONS_CREATE,
  LICENCE_APPLICATIONS_SCAN,
  applicationDetail,
} from "@/shared/constants/pageUrls";
import { TenantPermission } from "@/shared/constants/permissions";
import type {
  ApplicationListFilters,
  ApplicationSort,
  ApplicationStatusFilter,
  ApplicationSummary,
} from "@/types/licence-application";
import { ApplicationStatusBadge, ClassCodes } from "@/components/licence-applications/application-badges";

const ALL = "all";
const SORTS: ApplicationSort[] = ["createdAt", "applicationNumber", "name"];

const positiveInt = (value: string | null, fallback: number) => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : fallback;
};

/** Reads (and sanitises) the list state; invalid values never reach the API. */
const useApplicationUrlState = () => {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const status = searchParams.get("status");
  const sort = searchParams.get("sort") as ApplicationSort;
  const size = positiveInt(searchParams.get("size"), DEFAULT_PAGE_SIZE);

  const filters: ApplicationListFilters = {
    status: isStatusFilter(status)
      ? (status as ApplicationStatusFilter)
      : DEFAULT_APPLICATION_STATUS,
    applicationTypeId: searchParams.get("type"),
    vehicleClassCode: searchParams.get("class"),
    labels: parseLabels(searchParams.get("labels")),
    search: searchParams.get("q") ?? "",
    sort: SORTS.includes(sort) ? sort : "createdAt",
    page: positiveInt(searchParams.get("page"), 1),
    pageSize: PAGE_SIZE_OPTIONS.includes(size) ? size : DEFAULT_PAGE_SIZE,
  };

  /** Sets params; any change other than the page resets to page 1. */
  const update = useCallback(
    (changes: Record<string, string | null>) => {
      const params = new URLSearchParams(searchParams);
      for (const [key, value] of Object.entries(changes)) {
        if (value) params.set(key, value);
        else params.delete(key);
      }
      if (Object.keys(changes).some((k) => k !== "page")) params.delete("page");
      const query = params.toString();
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    },
    [pathname, router, searchParams],
  );

  return { filters, update };
};

const SearchBox = ({
  initial,
  onSearch,
}: {
  initial: string;
  onSearch: (value: string | null) => void;
}) => {
  const [text, setText] = useState(initial);
  const push = useDebouncedCallback((v: string) => onSearch(v.trim() || null), 300);
  return (
    <div className="grid gap-1">
      <div className="relative">
        <Label htmlFor="application-search" className="sr-only">
          Search applications
        </Label>
        <SearchIcon
          className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
          aria-hidden
        />
        <Input
          id="application-search"
          type="search"
          className="pr-9 pl-9"
          maxLength={100}
          placeholder="Application no., customer no., name, NIC, passport or DMT barcode"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            push(e.target.value);
          }}
          // A barcode scanner types the digits then Enter: search at once.
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            push.cancel();
            onSearch(text.trim() || null);
          }}
        />
        {text && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="absolute top-1/2 right-1 size-7 -translate-y-1/2"
            aria-label="Clear search"
            onClick={() => {
              setText("");
              push.cancel();
              onSearch(null);
            }}
          >
            <XIcon />
          </Button>
        )}
      </div>
      {text.trim().length === 1 && (
        <p className="text-muted-foreground text-xs">Type at least 2 characters.</p>
      )}
    </div>
  );
};

const ApplicationsTable = ({ items }: { items: ApplicationSummary[] }) => (
  <div className="overflow-x-auto rounded-lg border">
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Application</TableHead>
          <TableHead>Applicant</TableHead>
          <TableHead>NIC / passport</TableHead>
          <TableHead>Type</TableHead>
          <TableHead>Classes</TableHead>
          <TableHead>Status</TableHead>
          <TableHead className="whitespace-nowrap">DMT date</TableHead>
          <TableHead>Created</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.map((a) => (
          <TableRow key={a.id}>
            <TableCell className="align-top">
              <Link
                href={applicationDetail(a.id)}
                className="font-mono font-medium whitespace-nowrap underline-offset-4 hover:underline"
              >
                {a.applicationNumber}
              </Link>
              <LabelBars labels={a.labels ?? []} className="mt-1" />
            </TableCell>
            <TableCell className="align-top">
              <div className="grid gap-0.5">
                <span className="font-medium">{a.applicant.nameWithInitials}</span>
                <span className="text-muted-foreground font-mono text-xs">{a.customer.customerNumber}</span>
              </div>
            </TableCell>
            <TableCell className="align-top">
              <CustomerIdentity
                nicNumber={a.applicant.nicNumber}
                passportNumber={a.applicant.passportNumber}
                passportCountry={a.applicant.passportCountry}
              />
            </TableCell>
            <TableCell className="max-w-48 align-top">{a.applicationType.name}</TableCell>
            <TableCell className="align-top">
              <ClassCodes codes={a.vehicleClassCodes} />
            </TableCell>
            <TableCell className="align-top">
              <ApplicationStatusBadge status={a.status} />
            </TableCell>
            <TableCell className="align-top whitespace-nowrap">
              {a.dmtApplicationDate ? formatCalendarDate(a.dmtApplicationDate) : "—"}
              {a.dmtBarcode && <div className="text-muted-foreground font-mono text-xs">{a.dmtBarcode}</div>}
            </TableCell>
            <TableCell className="align-top whitespace-nowrap">{formatDate(a.createdAt)}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  </div>
);

export const ApplicationsView = () => {
  const { filters, update } = useApplicationUrlState();
  const { hasPermission, canWrite } = usePermissions();
  const canView = hasPermission(TenantPermission.APPLICATIONS_VIEW);
  const canCreate = canWrite(TenantPermission.APPLICATIONS_MANAGE);
  const canScan = canWrite(TenantPermission.APPLICATIONS_SCAN);
  const { branch, branchId } = useActiveBranch();
  const list = useApplications(filters, canView);
  const types = useApplicationTypes(canView);
  const classes = useVehicleClasses();

  if (!canView) {
    return <NoPermissionState message="Ask your school owner or admin for access to licence applications." />;
  }

  const branchName = branch?.name ?? "this branch";
  const hasFilters = Boolean(
    filters.applicationTypeId ||
      filters.vehicleClassCode ||
      filters.labels.length > 0 ||
      filters.search.trim().length >= 2,
  );
  const newButton = canCreate && (
    <Button asChild>
      <Link href={LICENCE_APPLICATIONS_CREATE}>
        <FilePlusIcon />
        New application
      </Link>
    </Button>
  );

  return (
    <div className="flex flex-col gap-6">
      <PageSectionHeader
        title={`Licence applications — ${branchName}`}
        description="Applications opened at this branch."
        actions={
          (canScan || canCreate) && (
            <div className="flex flex-wrap gap-2">
              {canScan && (
                <Button asChild variant="outline">
                  <Link href={LICENCE_APPLICATIONS_SCAN}>
                    <ScanLineIcon />
                    Scan Student ID
                  </Link>
                </Button>
              )}
              {newButton}
            </div>
          )
        }
      />

      <Tabs
        value={filters.status}
        // OPEN is the default tab, so it isn't written to the URL.
        onValueChange={(v) => update({ status: v === DEFAULT_APPLICATION_STATUS ? null : v })}
      >
        <TabsList className="h-auto flex-wrap">
          {APPLICATION_STATUS_TABS.map((t) => (
            <TabsTrigger key={t.value} value={t.value}>
              {t.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_14rem_11rem_10rem_12rem]">
        {/* Keyed by branch so the search box resets when switching branch. */}
        <SearchBox key={branchId} initial={filters.search} onSearch={(q) => update({ q })} />
        <Select
          value={filters.applicationTypeId ?? ALL}
          onValueChange={(v) => update({ type: v === ALL ? null : v })}
        >
          <SelectTrigger className="w-full" aria-label="Application type">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All types</SelectItem>
            {(types.data ?? []).map((t) => (
              <SelectItem key={t.id} value={t.id}>
                {t.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={filters.vehicleClassCode ?? ALL}
          onValueChange={(v) => update({ class: v === ALL ? null : v })}
        >
          <SelectTrigger className="w-full" aria-label="Vehicle class">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All classes</SelectItem>
            {(classes.data ?? []).map((c) => (
              <SelectItem key={c.code} value={c.code}>
                {c.code} — {c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <LabelFilter
          value={filters.labels}
          onChange={(labels) => update({ labels: labels.length ? labels.join(",") : null })}
        />
        <Select
          value={filters.sort}
          onValueChange={(v) => update({ sort: v === "createdAt" ? null : v })}
        >
          <SelectTrigger className="w-full" aria-label="Sort">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {APPLICATION_SORTS.map((s) => (
              <SelectItem key={s.value} value={s.value}>
                Sort: {s.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {list.isPending ? (
        <div className="grid gap-2" aria-busy="true">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-12 w-full" />
          ))}
          <span className="sr-only">Loading applications</span>
        </div>
      ) : list.isError ? (
        <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed p-10 text-center">
          <p className="font-medium">Couldn&apos;t load applications</p>
          <p className="text-muted-foreground text-sm">Check your connection and try again.</p>
          <Button variant="outline" onClick={() => list.refetch()} disabled={list.isFetching}>
            {list.isFetching ? "Retrying..." : "Retry"}
          </Button>
        </div>
      ) : list.data.items.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed p-10 text-center">
          <FileTextIcon className="text-muted-foreground size-6" aria-hidden />
          {hasFilters ? (
            <>
              <p className="font-medium">No applications match these filters.</p>
              <Button
                variant="outline"
                className="mt-2"
                onClick={() => update({ type: null, class: null, labels: null, q: null })}
              >
                Clear filters
              </Button>
            </>
          ) : (
            <>
              <p className="font-medium">
                {filters.status === "ALL"
                  ? `No applications at ${branchName} yet.`
                  : "No applications in this tab."}
              </p>
              {filters.status === "ALL" || filters.status === "OPEN"
                ? newButton && <div className="mt-2">{newButton}</div>
                : null}
            </>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <ApplicationsTable items={list.data.items} />
          <ListPagination
            id="applications-page-size"
            page={list.data.page}
            pageSize={list.data.pageSize}
            total={list.data.total}
            disabled={list.isFetching}
            onPageChange={(page) => update({ page: String(page) })}
            onPageSizeChange={(size) =>
              update({ size: size === DEFAULT_PAGE_SIZE ? null : String(size) })
            }
          />
        </div>
      )}
    </div>
  );
};
