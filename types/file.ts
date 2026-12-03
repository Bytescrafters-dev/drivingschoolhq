/** What an upload is for (the backend checks type and size limits per purpose). */
export type FilePurpose = "CUSTOMER_PHOTO";

export type CreateUploadInput = {
  purpose: FilePurpose;
  contentType: "image/jpeg" | "image/png";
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
