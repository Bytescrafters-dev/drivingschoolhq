/** What an upload is for (the backend checks type and size limits per purpose). */
export type FilePurpose = "CUSTOMER_PHOTO" | "APPLICATION_DOCUMENT";

export type CreateUploadInput = {
  purpose: FilePurpose;
  /** PDF only for APPLICATION_DOCUMENT. */
  contentType: "image/jpeg" | "image/png" | "application/pdf";
  /** The exact byte size of the file that will be sent. */
  sizeBytes: number;
  fileName: string;
};

/** A pre-signed, single-use storage form (valid ~10 minutes). */
export type UploadTicket = {
  fileId: string;
  upload: {
    url: string;
    fields: Record<string, string>;
    expiresAt: string;
  };
};
