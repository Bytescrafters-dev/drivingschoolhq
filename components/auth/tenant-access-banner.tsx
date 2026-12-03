"use client";

import { AlertTriangleIcon } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { useMe } from "@/hooks/my-profile/useProfile";

const COPY = {
  GRACE_PERIOD: {
    title: "Payment due",
    description:
      "Your school's subscription payment is due. Everything still works. Ask your school owner to contact Driving School HQ support to avoid interruption.",
  },
  SUSPENDED: {
    title: "Access suspended — read-only",
    description:
      "Your school's access is suspended. You can view your data, but changes are blocked. Contact Driving School HQ support.",
  },
} as const;

/**
 * Banner for restricted access. Suspended schools can still sign in and read;
 * the app hides changes (read-only mode). Shown on every dashboard page.
 */
export const TenantAccessBanner = () => {
  const { data: me } = useMe();
  const status = me?.tenant.accessStatus;
  if (status !== "GRACE_PERIOD" && status !== "SUSPENDED") return null;

  const copy = COPY[status];
  return (
    <div className="px-4 pt-4 lg:px-6">
      <Alert variant={status === "SUSPENDED" ? "destructive" : "default"}>
        <AlertTriangleIcon />
        <AlertTitle>{copy.title}</AlertTitle>
        <AlertDescription>{copy.description}</AlertDescription>
      </Alert>
    </div>
  );
};
