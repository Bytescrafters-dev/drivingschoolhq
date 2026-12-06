import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { ApplicationsView } from "./components/applications-view";

const LicenceApplicationsPage = () => (
  <div className="flex flex-1 flex-col gap-6 p-4 lg:p-6">
    {/* ApplicationsView reads URL search params (?status, ?type, ?q, …). */}
    <Suspense fallback={<Skeleton className="h-64 w-full" />}>
      <ApplicationsView />
    </Suspense>
  </div>
);

export default LicenceApplicationsPage;
