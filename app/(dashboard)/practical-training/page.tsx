import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { PracticalSessionsView } from "./components/sessions-view";

const PracticalTrainingPage = () => (
  <div className="flex flex-1 flex-col gap-6 p-4 lg:p-6">
    {/* PracticalSessionsView reads URL search params (?from, ?status, ?class, …). */}
    <Suspense fallback={<Skeleton className="h-64 w-full" />}>
      <PracticalSessionsView />
    </Suspense>
  </div>
);

export default PracticalTrainingPage;
