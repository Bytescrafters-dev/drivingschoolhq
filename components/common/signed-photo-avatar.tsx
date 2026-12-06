"use client";

import { useState } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { customerInitials } from "@/lib/customers";
import { cn } from "@/lib/utils";

const SIZES = {
  sm: "size-10 text-sm",
  lg: "size-24 text-2xl sm:size-28",
};

/**
 * A photo from a short-lived signed link, or initials. If the image fails to
 * load (e.g. the link expired), `onExpired` is called once per link so the
 * caller can fetch a new one. A plain <img> (not next/image), so the private
 * link isn't re-served by the image optimiser.
 */
export const SignedPhotoAvatar = ({
  url,
  hasPhoto,
  loading,
  name,
  size = "sm",
  onExpired,
}: {
  url: string | null;
  hasPhoto: boolean;
  loading: boolean;
  /** Name with initials, for the fallback and alt text. */
  name: string;
  size?: keyof typeof SIZES;
  onExpired: () => void;
}) => {
  const [retriedUrl, setRetriedUrl] = useState<string | null>(null);

  return (
    <Avatar className={cn("border", SIZES[size])}>
      {url && (
        <AvatarImage
          src={url}
          alt={`Photo of ${name}`}
          className="object-cover"
          onLoadingStatusChange={(status) => {
            if (status === "error" && retriedUrl !== url) {
              setRetriedUrl(url);
              onExpired();
            }
          }}
        />
      )}
      <AvatarFallback
        className={cn(hasPhoto && loading && "animate-pulse")}
        aria-label={hasPhoto ? undefined : `${name} (no photo)`}
      >
        {customerInitials(name)}
      </AvatarFallback>
    </Avatar>
  );
};
