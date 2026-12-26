import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { PracticalTestsView } from "./components/practical-tests-view";

const PracticalTestsPage = () => (
  <div className="flex flex-1 flex-col gap-6 p-4 lg:p-6">
    {/* PracticalTestsView reads URL search params (?date, ?from, ?to, ?status, ?view, …). */}
    <Suspense fallback={<Skeleton className="h-64 w-full" />}>
      <PracticalTestsView />
    </Suspense>
  </div>
);

export default PracticalTestsPage;
