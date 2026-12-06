"use client";

import React from "react";
import {
  IconCar,
  IconDashboard,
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
  canViewInstructors,
  canViewVehicles,
}: {
  canViewCustomers: boolean;
  /** Also false while the school is suspended (read-only). */
  canRegisterCustomers: boolean;
  canViewApplications: boolean;
  /** Also false while the school is suspended (read-only). */
  canCreateApplications: boolean;
  canViewInstructors: boolean;
  canViewVehicles: boolean;
}) => [
  {
    title: "Dashboard",
    url: DASHBOARD,
    icon: IconDashboard,
    collapsible: false,
    items: [],
  },
  // Customers and their licence applications.
  ...(canViewCustomers || canViewApplications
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
            { title: "Fleet", url: VEHICLES },
            { title: "Loans", url: VEHICLE_LOANS },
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
    canViewInstructors: hasPermission(TenantPermission.INSTRUCTORS_VIEW),
    canViewVehicles: hasPermission(TenantPermission.VEHICLES_VIEW),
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
