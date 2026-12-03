"use client";

import { useState } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useCustomerPhotoLink } from "@/hooks/customers/useCustomerPhoto";
import { customerInitials } from "@/lib/customers";
import { cn } from "@/lib/utils";
import type { ProfilePhotoRef } from "@/types/customer";

const SIZES = {
  sm: "size-10 text-sm",
  lg: "size-24 text-2xl sm:size-28",
};

/**
 * The customer's photo, or their initials. The photo comes from a short-lived
 * signed link; if it fails to load (e.g. expired), the link is fetched again
 * once. A plain <img> (not next/image), so the private link isn't re-served
 * by the image optimiser.
 */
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
  size?: keyof typeof SIZES;
}) => {
  const link = useCustomerPhotoLink(customerId, photo?.fileId ?? null);
  // The link that already failed once and was refreshed.
  const [retriedUrl, setRetriedUrl] = useState<string | null>(null);

  return (
    <Avatar className={cn("border", SIZES[size])}>
      {link.data && (
        <AvatarImage
          src={link.data.url}
          alt={`Photo of ${name}`}
          className="object-cover"
          onLoadingStatusChange={(status) => {
            if (status === "error" && link.data && retriedUrl !== link.data.url) {
              setRetriedUrl(link.data.url);
              void link.refetch();
            }
          }}
        />
      )}
      <AvatarFallback
        className={cn(photo && link.isPending && "animate-pulse")}
        aria-label={photo ? undefined : `${name} (no photo)`}
      >
        {customerInitials(name)}
      </AvatarFallback>
    </Avatar>
  );
};
