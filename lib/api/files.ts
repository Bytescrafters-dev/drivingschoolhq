import { ApiError, apiFetch } from "@/lib/api/client";
import type { CreateUploadInput, UploadTicket } from "@/types/file";

/** Step 1 (BFF): reserve an upload; returns a pre-signed storage form. */
export const createUpload = (input: CreateUploadInput) =>
  apiFetch<UploadTicket>("tenant/files/uploads", {
    method: "POST",
    body: JSON.stringify(input),
  });

/** The storage form: signed fields first, the file last (storage requires it). */
export const storageFormData = (fields: Record<string, string>, file: Blob) => {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.append(key, value);
  form.append("file", file);
  return form;
};

/**
 * Step 2: POST the file straight to storage. This isn't the backend API: the
 * signed, single-use form fields are the authorization, so no cookies, bearer
 * token or custom headers are sent (`credentials: "omit"`).
 */
export const uploadToStorage = async (ticket: UploadTicket, file: Blob) => {
  let res: Response;
  try {
    res = await fetch(ticket.upload.url, {
      method: "POST",
      body: storageFormData(ticket.upload.fields, file),
      credentials: "omit",
    });
  } catch {
    // Network failure, or storage not allowing this origin (CORS).
    throw new ApiError("The photo couldn't be uploaded.", 0, "STORAGE_UPLOAD_FAILED");
  }
  if (!res.ok) {
    throw new ApiError(
      "The photo couldn't be uploaded.",
      res.status,
      "STORAGE_UPLOAD_FAILED",
    );
  }
};
