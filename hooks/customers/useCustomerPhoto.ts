import { useState } from "react";
import {
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { ApiError } from "@/lib/api/client";
import {
  attachCustomerPhoto,
  fetchCustomerPhotoLink,
} from "@/lib/api/customers";
import { getApiErrorCode } from "@/lib/api/error-messages";
import { createUpload, uploadToStorage } from "@/lib/api/files";
import { linkStaleTime } from "@/lib/customers";
import { queryKeys } from "@/shared/constants/query-keys";
import type { Customer } from "@/types/customer";
import {
  applyCustomer,
  refetchIfStale,
} from "@/hooks/customers/useCustomerMutations";

/**
 * A short-lived link to the customer's current photo, cached by `fileId`
 * until shortly before it expires. Disabled when there's no photo.
 * Links stay in memory only (never logged or stored).
 */
export const useCustomerPhotoLink = (
  customerId: string,
  fileId: string | null,
) =>
  useQuery({
    queryKey: queryKeys.customers.photo(fileId ?? ""),
    queryFn: () => fetchCustomerPhotoLink(customerId),
    enabled: Boolean(fileId),
    staleTime: (query) =>
      query.state.data ? linkStaleTime(query.state.data.expiresAt) : 0,
    // An unused link is worthless after it expires.
    gcTime: 5 * 60 * 1000,
    retry: (failureCount, error) =>
      !(error instanceof ApiError && error.status < 500) && failureCount < 1,
  });

export type PhotoUploadStep = "uploading" | "saving";

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Upload a prepared photo and attach it: create the upload (BFF) → POST the
 * file to storage → attach (BFF). The attach is retried once on
 * FILE_NOT_UPLOADED, since storage can lag slightly behind the upload.
 */
export const useUploadCustomerPhoto = () => {
  const queryClient = useQueryClient();
  const [step, setStep] = useState<PhotoUploadStep | null>(null);

  const mutation = useMutation<
    Customer,
    ApiError,
    { customerId: string; blob: Blob; fileName: string }
  >({
    mutationFn: async ({ customerId, blob, fileName }) => {
      setStep("uploading");
      const ticket = await createUpload({
        purpose: "CUSTOMER_PHOTO",
        contentType: "image/jpeg",
        sizeBytes: blob.size,
        fileName,
      });
      await uploadToStorage(ticket, blob);
      setStep("saving");
      try {
        return await attachCustomerPhoto(customerId, ticket.fileId);
      } catch (error) {
        if (getApiErrorCode(error) !== "FILE_NOT_UPLOADED") throw error;
        await wait(1000);
        return attachCustomerPhoto(customerId, ticket.fileId);
      }
    },
    onSuccess: (customer) => applyCustomer(queryClient, customer),
    onError: (error) => refetchIfStale(queryClient, error),
    onSettled: () => setStep(null),
  });

  return { ...mutation, step };
};
