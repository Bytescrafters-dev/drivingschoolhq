"use client";

import { SignedPhotoAvatar } from "@/components/common/signed-photo-avatar";
import { useCustomerPhotoLink } from "@/hooks/customers/useCustomerPhoto";
import type { ProfilePhotoRef } from "@/types/customer";

/** The customer's current photo (short-lived signed link), or initials. */
export const CustomerAvatar = ({
  customerId,
  photo,
  name,
  size = "sm",
}: {
  customerId: string;
  photo: ProfilePhotoRef | null;
  /** nameWithInitials, for the fallback and alt text. */
  name: string;
  size?: "sm" | "lg";
}) => {
  const link = useCustomerPhotoLink(customerId, photo?.fileId ?? null);
  return (
    <SignedPhotoAvatar
      url={link.data?.url ?? null}
      hasPhoto={Boolean(photo)}
      loading={link.isPending}
      name={name}
      size={size}
      onExpired={() => void link.refetch()}
    />
  );
};
