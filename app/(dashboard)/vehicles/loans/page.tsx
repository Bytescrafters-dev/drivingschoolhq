import { Suspense } from "react";
import { BookingListSkeleton } from "../components/bookings/booking-list-parts";
import { LoansView } from "./components/loans-view";

const LoansPage = () => (
  <div className="flex flex-1 flex-col gap-6 p-4 lg:p-6">
    {/* LoansView reads URL search params (?direction, ?status, ?view). */}
    <Suspense fallback={<BookingListSkeleton label="Loading loans" />}>
      <LoansView />
    </Suspense>
  </div>
);

export default LoansPage;
