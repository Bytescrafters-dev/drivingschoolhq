import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { WrittenTestsView } from "./components/written-tests-view";

const WrittenTestsPage = () => (
  <div className="flex flex-1 flex-col gap-6 p-4 lg:p-6">
    {/* WrittenTestsView reads URL search params (?queue, ?search, ?from, ?to, …). */}
    <Suspense fallback={<Skeleton className="h-64 w-full" />}>
      <WrittenTestsView />
    </Suspense>
  </div>
);

export default WrittenTestsPage;
