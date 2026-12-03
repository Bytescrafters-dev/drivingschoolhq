import { Suspense } from "react";
import { CustomersView } from "./components/customers-view";
import { CustomersTableSkeleton } from "./components/customers-table";

const CustomersPage = () => (
  <div className="flex flex-1 flex-col gap-6 p-4 lg:p-6">
    {/* CustomersView reads URL search params (?q, ?scope, ?status, …). */}
    <Suspense fallback={<CustomersTableSkeleton />}>
      <CustomersView />
    </Suspense>
  </div>
);

export default CustomersPage;
