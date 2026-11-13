import { Suspense } from "react";
import { BookingListSkeleton } from "../components/bookings/booking-list-parts";
import { RentalsOutView } from "./components/rentals-out-view";

const RentalsOutPage = () => (
  <div className="flex flex-1 flex-col gap-6 p-4 lg:p-6">
    {/* RentalsOutView reads URL search params (?status, ?view). */}
    <Suspense fallback={<BookingListSkeleton label="Loading rentals" />}>
      <RentalsOutView />
    </Suspense>
  </div>
);

export default RentalsOutPage;
