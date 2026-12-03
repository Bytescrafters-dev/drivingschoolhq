import { toast } from "sonner";
import type { CustomerWarning } from "@/types/customer";

/**
 * Non-blocking notices after a save (e.g. the NIC gives a different birth
 * date). The customer is saved; staff can fix the details with Edit.
 */
export const showCustomerWarnings = (warnings: CustomerWarning[]) => {
  for (const warning of warnings) {
    toast.warning("Check these details", {
      id: `customer-warning-${warning.code}`,
      description: warning.message,
      duration: 12_000,
    });
  }
};
