"use client";

import Link from "next/link";
import { ArrowRightIcon, FilePlusIcon, FileTextIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useActiveBranch } from "@/components/branches/active-branch-provider";
import {
  ApplicationStatusBadge,
  ClassCodes,
} from "@/components/licence-applications/application-badges";
import { LabelBars } from "@/components/licence-applications/application-labels";
import { usePermissions } from "@/hooks/auth/usePermissions";
import { useCustomerApplications } from "@/hooks/licence-applications/useLicenceApplications";
import { formatDate } from "@/lib/dates";
import { openApplicationOf } from "@/lib/licence-applications";
import {
  applicationCreateFor,
  applicationDetail,
} from "@/shared/constants/pageUrls";
import { TenantPermission } from "@/shared/constants/permissions";

/** The customer's applications in branches the user can access, newest first. */
export const CustomerApplicationsCard = ({
  customerId,
  active,
}: {
  customerId: string;
  active: boolean;
}) => {
  const { canWrite } = usePermissions();
  const { branchId } = useActiveBranch();
  const query = useCustomerApplications(customerId);
  const items = query.data ?? [];
  const open = openApplicationOf(items);
  const canCreate =
    canWrite(TenantPermission.APPLICATIONS_MANAGE) && active && query.isSuccess && !open;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <FileTextIcon className="size-4" aria-hidden />
          Licence applications
        </CardTitle>
        <CardDescription>
          {open
            ? "This customer has an open application."
            : active
              ? "A customer can have one open application at a time."
              : "Reactivate this customer to start an application."}
        </CardDescription>
        {(open || canCreate) && (
          <CardAction>
            {open ? (
              <Button asChild variant="outline" size="sm">
                <Link href={applicationDetail(open.id)}>
                  Open {open.applicationNumber}
                  <ArrowRightIcon />
                </Link>
              </Button>
            ) : (
              <Button asChild size="sm">
                <Link href={applicationCreateFor(customerId)}>
                  <FilePlusIcon />
                  New application
                </Link>
              </Button>
            )}
          </CardAction>
        )}
      </CardHeader>
      <CardContent>
        {query.isPending ? (
          <div className="grid gap-2" aria-busy="true">
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
            <span className="sr-only">Loading applications</span>
          </div>
        ) : query.isError ? (
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span className="text-muted-foreground">Couldn&apos;t load applications.</span>
            <Button
              size="sm"
              variant="outline"
              onClick={() => query.refetch()}
              disabled={query.isFetching}
            >
              Retry
            </Button>
          </div>
        ) : items.length === 0 ? (
          <p className="text-muted-foreground text-sm">No licence applications yet.</p>
        ) : (
          <ul className="grid gap-2" aria-label="Licence applications">
            {items.map((a) => (
              <li key={a.id}>
                <Link
                  href={applicationDetail(a.id)}
                  className="hover:bg-accent/50 focus-visible:ring-ring grid gap-1.5 rounded-lg border p-3 transition-colors focus-visible:ring-2 focus-visible:outline-none"
                >
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-medium">{a.applicationNumber}</span>
                    <LabelBars labels={a.labels ?? []} />
                    <ApplicationStatusBadge status={a.status} />
                    <ClassCodes codes={a.vehicleClassCodes} />
                  </span>
                  <span className="text-muted-foreground flex flex-wrap gap-x-3 text-xs">
                    <span>{a.applicationType.name}</span>
                    {a.branch.id !== branchId && <span>{a.branch.name} branch</span>}
                    <span>Created {formatDate(a.createdAt)}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
};
