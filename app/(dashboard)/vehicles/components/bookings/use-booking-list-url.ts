"use client";

import { useCallback } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  DEFAULT_PAGE_SIZE,
  PAGE_SIZE_OPTIONS,
} from "@/shared/constants/common";
import { BOOKING_STATUSES } from "@/shared/constants/bookings";
import type { BookingStatus } from "@/types/vehicle-booking";

const positiveInt = (value: string | null, fallback: number) => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : fallback;
};

/**
 * URL state shared by the booking list pages: `status`, `page`, `size`,
 * `view` (the open booking) plus any page-specific keys.
 */
export const useBookingListUrl = () => {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const statusParam = searchParams.get("status");
  const size = positiveInt(searchParams.get("size"), DEFAULT_PAGE_SIZE);

  const state = {
    status: BOOKING_STATUSES.includes(statusParam as BookingStatus)
      ? (statusParam as BookingStatus)
      : null,
    page: positiveInt(searchParams.get("page"), 1),
    pageSize: PAGE_SIZE_OPTIONS.includes(size) ? size : DEFAULT_PAGE_SIZE,
    viewId: searchParams.get("view"),
    get: (key: string) => searchParams.get(key),
  };

  /** Sets params; changing a filter (not page/view) resets to page 1. */
  const update = useCallback(
    (changes: Record<string, string | null>) => {
      const params = new URLSearchParams(searchParams);
      for (const [key, value] of Object.entries(changes)) {
        if (value) params.set(key, value);
        else params.delete(key);
      }
      if (Object.keys(changes).some((k) => k !== "page" && k !== "view")) {
        params.delete("page");
      }
      const query = params.toString();
      router.replace(query ? `${pathname}?${query}` : pathname, {
        scroll: false,
      });
    },
    [pathname, router, searchParams],
  );

  return { state, update };
};
