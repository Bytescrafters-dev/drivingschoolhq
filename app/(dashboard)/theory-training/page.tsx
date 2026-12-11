import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { SessionsView } from "./components/sessions-view";

const TheoryTrainingPage = () => (
  <div className="flex flex-1 flex-col gap-6 p-4 lg:p-6">
    {/* SessionsView reads URL search params (?from, ?status, ?trainer, …). */}
    <Suspense fallback={<Skeleton className="h-64 w-full" />}>
      <SessionsView />
    </Suspense>
  </div>
);

export default TheoryTrainingPage;
