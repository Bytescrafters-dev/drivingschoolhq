import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { MySessionsView } from "../components/my-sessions-view";

const MySessionsPage = () => (
  <div className="flex flex-1 flex-col gap-6 p-4 lg:p-6">
    {/* MySessionsView reads URL search params (?scope, ?page, ?size). */}
    <Suspense fallback={<Skeleton className="h-64 w-full" />}>
      <MySessionsView />
    </Suspense>
  </div>
);

export default MySessionsPage;
