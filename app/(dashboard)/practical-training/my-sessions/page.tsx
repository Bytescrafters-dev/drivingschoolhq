import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { MyPracticalSessionsView } from "../components/my-sessions-view";

const MyPracticalSessionsPage = () => (
  <div className="flex flex-1 flex-col gap-6 p-4 lg:p-6">
    {/* MyPracticalSessionsView reads URL search params (?scope, ?page, ?size). */}
    <Suspense fallback={<Skeleton className="h-64 w-full" />}>
      <MyPracticalSessionsView />
    </Suspense>
  </div>
);

export default MyPracticalSessionsPage;
