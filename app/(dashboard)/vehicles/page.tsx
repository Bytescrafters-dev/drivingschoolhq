import { Suspense } from "react";
import { VehiclesView } from "./components/vehicles-view";
import { VehiclesTableSkeleton } from "./components/vehicles-table";

const VehiclesPage = () => (
  <div className="flex flex-1 flex-col gap-6 p-4 lg:p-6">
    {/* VehiclesView reads URL search params (?status, ?class, ?q, ?page). */}
    <Suspense fallback={<VehiclesTableSkeleton />}>
      <VehiclesView />
    </Suspense>
  </div>
);

export default VehiclesPage;
