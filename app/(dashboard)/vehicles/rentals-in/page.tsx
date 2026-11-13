import { Suspense } from "react";
import { BookingListSkeleton } from "../components/bookings/booking-list-parts";
import { RentalsInView } from "./components/rentals-in-view";

const RentalsInPage = () => (
  <div className="flex flex-1 flex-col gap-6 p-4 lg:p-6">
    {/* RentalsInView reads URL search params (?status, ?view). */}
    <Suspense fallback={<BookingListSkeleton label="Loading rentals" />}>
      <RentalsInView />
    </Suspense>
  </div>
);

export default RentalsInPage;
