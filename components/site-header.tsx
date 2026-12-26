"use client";

import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { usePathname } from "next/navigation";
import { BranchSwitcher } from "@/components/branches/branch-switcher";
import {
  DASHBOARD,
  MY_PROFILE,
  SETTINGS,
  SETTINGS_BRANCHES,
  SETTINGS_STAFF,
  INSTRUCTORS,
  MY_INSTRUCTOR_PROFILE,
  VEHICLES,
  VEHICLE_LOANS,
  VEHICLE_RENTALS_IN,
  VEHICLE_RENTALS_OUT,
  CUSTOMERS,
  CUSTOMERS_CREATE,
  LICENCE_APPLICATIONS,
  LICENCE_APPLICATIONS_CREATE,
  LICENCE_APPLICATIONS_SCAN,
  THEORY_MY_SESSIONS,
  THEORY_TRAINING,
  PRACTICAL_MY_SESSIONS,
  PRACTICAL_TRAINING,
  WRITTEN_TESTS,
  PRACTICAL_TESTS,
} from "@/shared/constants/pageUrls";

const resolvePageHeader = (pathname: string) => {
  if (pathname.startsWith(SETTINGS_BRANCHES)) {
    return pathname.endsWith("/profile") ? "Branch profile" : "Branches";
  }
  if (pathname.startsWith(SETTINGS_STAFF)) return "Staff";
  if (pathname === LICENCE_APPLICATIONS) return "Licence applications";
  if (pathname === LICENCE_APPLICATIONS_CREATE) return "New application";
  if (pathname === LICENCE_APPLICATIONS_SCAN) return "Scan Student ID";
  // Never the applicant's name or identity (privacy).
  if (pathname.startsWith(`${LICENCE_APPLICATIONS}/`)) return "Licence application";
  if (pathname === THEORY_TRAINING) return "Written test training";
  if (pathname === THEORY_MY_SESSIONS) return "My written test sessions";
  if (pathname === WRITTEN_TESTS) return "Written tests";
  if (pathname === PRACTICAL_TESTS) return "Practical tests";
  if (pathname.startsWith(`${THEORY_TRAINING}/sessions/`)) return "Training session";
  if (pathname === PRACTICAL_TRAINING) return "Practical training";
  if (pathname === PRACTICAL_MY_SESSIONS) return "My practical sessions";
  if (pathname.startsWith(`${PRACTICAL_TRAINING}/sessions/`)) return "Practical session";
  if (pathname === CUSTOMERS) return "Customers";
  if (pathname === CUSTOMERS_CREATE) return "Register customer";
  if (pathname.startsWith(`${CUSTOMERS}/update/`)) return "Edit customer";
  // Never the customer's name or identity (privacy): just "Customer".
  if (pathname.startsWith(`${CUSTOMERS}/`)) return "Customer";
  if (pathname === MY_INSTRUCTOR_PROFILE) return "My instructor profile";
  if (pathname === INSTRUCTORS) return "Instructors";
  if (pathname.startsWith(`${INSTRUCTORS}/`)) return "Instructor";
  if (pathname === VEHICLE_LOANS) return "Loans";
  if (pathname === VEHICLE_RENTALS_OUT) return "Rentals out";
  if (pathname === VEHICLE_RENTALS_IN) return "Rentals in";
  if (pathname === VEHICLES) return "Vehicles";
  if (pathname.startsWith(`${VEHICLES}/`)) return "Vehicle";
  switch (pathname) {
    case DASHBOARD:
      return "Dashboard";
    case MY_PROFILE:
      return "My Profile";
    case SETTINGS:
      return "Settings";
    default:
      return "Dashboard";
  }
};

export function SiteHeader() {
  const pathname = usePathname();

  return (
    <header className="flex h-(--header-height) shrink-0 items-center gap-2 border-b transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-(--header-height)">
      <div className="flex w-full items-center gap-1 px-4 lg:gap-2 lg:px-6">
        <SidebarTrigger className="-ml-1" />
        <Separator
          orientation="vertical"
          className="mx-2 data-[orientation=vertical]:h-4"
        />
        <h1 className="text-base font-medium">
          {resolvePageHeader(pathname ?? "")}
        </h1>
        <div className="ml-auto min-w-0">
          <BranchSwitcher />
        </div>
      </div>
    </header>
  );
}
