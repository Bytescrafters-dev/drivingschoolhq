"use client";

import React from "react";
import {
  IconCar,
  IconClipboardCheck,
  IconDashboard,
  IconSchool,
  IconSteeringWheel,
  IconUsers,
} from "@tabler/icons-react";

import { NavMain } from "@/components/nav-main";
import { NavUser } from "@/components/nav-user";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import Link from "next/link";
import { useMe } from "@/hooks/my-profile/useProfile";
import { usePermissions } from "@/hooks/auth/usePermissions";
import { TenantPermission } from "@/shared/constants/permissions";
import {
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
  DASHBOARD,
  INSTRUCTORS,
  MY_INSTRUCTOR_PROFILE,
  VEHICLES,
  VEHICLE_LOANS,
  VEHICLE_RENTALS_IN,
  VEHICLE_RENTALS_OUT,
} from "@/shared/constants/pageUrls";

// Central dashboard navigation. Add Administration / Customers sections here
// as those features are implemented. Permission-gated items are UX only.
const buildNav = ({
  canViewCustomers,
  canRegisterCustomers,
  canViewApplications,
  canCreateApplications,
  canScanStudentIds,
  canViewInstructors,
  canViewVehicles,
  canViewTheory,
  canTrainTheory,
  canViewPractical,
  canTrainPractical,
  canViewWrittenTests,
  canViewPracticalTests,
}: {
  canViewCustomers: boolean;
  /** Also false while the school is suspended (read-only). */
  canRegisterCustomers: boolean;
  canViewApplications: boolean;
  /** Also false while the school is suspended (read-only). */
  canCreateApplications: boolean;
  /** Includes instructors. Also false while the school is suspended. */
  canScanStudentIds: boolean;
  canViewInstructors: boolean;
  canViewVehicles: boolean;
  /** THEORY_TRAINING_VIEW. */
  canViewTheory: boolean;
  /** THEORY_TRAINING_TRAIN (instructors too). */
  canTrainTheory: boolean;
  /** PRACTICAL_TRAINING_VIEW. */
  canViewPractical: boolean;
  /** PRACTICAL_TRAINING_TRAIN (instructors too). */
  canTrainPractical: boolean;
  /** WRITTEN_TEST_VIEW. */
  canViewWrittenTests: boolean;
  /** PRACTICAL_TEST_VIEW. */
  canViewPracticalTests: boolean;
}) => [
  {
    title: "Dashboard",
    url: DASHBOARD,
    icon: IconDashboard,
    collapsible: false,
    items: [],
  },
  // Customers and their licence applications.
  ...(canViewCustomers || canViewApplications || canScanStudentIds
    ? [
        {
          title: "Customers",
          url: CUSTOMERS,
          icon: IconUsers,
          collapsible: true,
          items: [
            ...(canRegisterCustomers
              ? [{ title: "Register customer", url: CUSTOMERS_CREATE }]
              : []),
            ...(canViewCustomers
              ? [{ title: "View Customers", url: CUSTOMERS }]
              : []),
            ...(canCreateApplications
              ? [{ title: "New application", url: LICENCE_APPLICATIONS_CREATE }]
              : []),
            ...(canViewApplications
              ? [{ title: "View applications", url: LICENCE_APPLICATIONS }]
              : []),
            ...(canScanStudentIds
              ? [{ title: "Scan Student ID", url: LICENCE_APPLICATIONS_SCAN }]
              : []),
          ],
        },
      ]
    : []),
  ...(canViewTheory || canTrainTheory || canViewPractical || canTrainPractical
    ? [
        {
          title: "Trainings",
          url: canViewTheory
            ? THEORY_TRAINING
            : canViewPractical
              ? PRACTICAL_TRAINING
              : canTrainTheory
                ? THEORY_MY_SESSIONS
                : PRACTICAL_MY_SESSIONS,
          icon: IconSchool,
          collapsible: true,
          items: [
            ...(canViewTheory
              ? [{ title: "Written Test Training", url: THEORY_TRAINING }]
              : []),
            ...(canTrainTheory
              ? [{ title: "My Written Test Sessions", url: THEORY_MY_SESSIONS }]
              : []),
            ...(canViewPractical
              ? [{ title: "Practical Training", url: PRACTICAL_TRAINING }]
              : []),
            ...(canTrainPractical
              ? [{ title: "My Practical Sessions", url: PRACTICAL_MY_SESSIONS }]
              : []),
          ],
        },
      ]
    : []),
  // Official DMT exams.
  ...(canViewWrittenTests || canViewPracticalTests
    ? [
        {
          title: "Examinations",
          url: canViewWrittenTests ? WRITTEN_TESTS : PRACTICAL_TESTS,
          icon: IconClipboardCheck,
          collapsible: true,
          items: [
            ...(canViewWrittenTests ? [{ title: "Written Tests", url: WRITTEN_TESTS }] : []),
            ...(canViewPracticalTests ? [{ title: "Practical Tests", url: PRACTICAL_TESTS }] : []),
          ],
        },
      ]
    : []),
  {
    title: "Instructors",
    url: INSTRUCTORS,
    icon: IconSteeringWheel,
    collapsible: true,
    items: [
      // Everyone may set up their own profile.
      { title: "My instructor profile", url: MY_INSTRUCTOR_PROFILE },
      ...(canViewInstructors
        ? [{ title: "View instructors", url: INSTRUCTORS }]
        : []),
    ],
  },
  ...(canViewVehicles
    ? [
        {
          title: "Vehicles",
          url: VEHICLES,
          icon: IconCar,
          collapsible: true,
          items: [
            { title: "Branch Vehicles", url: VEHICLES },
            { title: "Loan Vehicles", url: VEHICLE_LOANS },
            { title: "Rentals out", url: VEHICLE_RENTALS_OUT },
            { title: "Rentals in", url: VEHICLE_RENTALS_IN },
          ],
        },
      ]
    : []),
];

export function AppSidebar({ ...props }: React.ComponentProps<typeof Sidebar>) {
  const { data: me } = useMe();
  const { hasPermission, canWrite } = usePermissions();
  const navMain = buildNav({
    canViewCustomers: hasPermission(TenantPermission.CUSTOMERS_VIEW),
    canRegisterCustomers: canWrite(TenantPermission.CUSTOMERS_MANAGE),
    canViewApplications: hasPermission(TenantPermission.APPLICATIONS_VIEW),
    canCreateApplications: canWrite(TenantPermission.APPLICATIONS_MANAGE),
    canScanStudentIds: canWrite(TenantPermission.APPLICATIONS_SCAN),
    canViewInstructors: hasPermission(TenantPermission.INSTRUCTORS_VIEW),
    canViewVehicles: hasPermission(TenantPermission.VEHICLES_VIEW),
    canViewTheory: hasPermission(TenantPermission.THEORY_TRAINING_VIEW),
    canTrainTheory: hasPermission(TenantPermission.THEORY_TRAINING_TRAIN),
    canViewPractical: hasPermission(TenantPermission.PRACTICAL_TRAINING_VIEW),
    canTrainPractical: hasPermission(TenantPermission.PRACTICAL_TRAINING_TRAIN),
    canViewWrittenTests: hasPermission(TenantPermission.WRITTEN_TEST_VIEW),
    canViewPracticalTests: hasPermission(TenantPermission.PRACTICAL_TEST_VIEW),
  });

  return (
    <Sidebar collapsible="offcanvas" {...props}>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              asChild
              className="data-[slot=sidebar-menu-button]:p-1.5!"
            >
              <Link href={DASHBOARD}>
                <span className="truncate text-xl font-semibold">
                  {me?.tenant.displayName ?? "Driving School HQ"}
                </span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <NavMain items={navMain} />
      </SidebarContent>
      <SidebarFooter>
        <NavUser />
      </SidebarFooter>
    </Sidebar>
  );
}
