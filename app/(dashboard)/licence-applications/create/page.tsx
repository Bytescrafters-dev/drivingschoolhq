import { Suspense } from "react";
import Link from "next/link";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Skeleton } from "@/components/ui/skeleton";
import { LICENCE_APPLICATIONS } from "@/shared/constants/pageUrls";
import { NewApplicationFlow } from "../components/new-application-flow";

const NewApplicationPage = () => (
  <div className="flex flex-1 flex-col gap-6 p-4 lg:p-6">
    <Breadcrumb>
      <BreadcrumbList>
        <BreadcrumbItem>
          <BreadcrumbLink asChild>
            <Link href={LICENCE_APPLICATIONS}>Licence applications</Link>
          </BreadcrumbLink>
        </BreadcrumbItem>
        <BreadcrumbSeparator />
        <BreadcrumbItem>
          <BreadcrumbPage>New application</BreadcrumbPage>
        </BreadcrumbItem>
      </BreadcrumbList>
    </Breadcrumb>
    {/* Reads ?customerId= when started from a customer. */}
    <Suspense fallback={<Skeleton className="h-40 w-full" />}>
      <NewApplicationFlow />
    </Suspense>
  </div>
);

export default NewApplicationPage;
