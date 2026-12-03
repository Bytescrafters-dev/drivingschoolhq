/*
 * Prepares a profile photo in the browser before upload: upright, at most
 * 800 px on the long side, JPEG at quality 0.85. Re-encoding through a canvas
 * also drops all EXIF metadata, including GPS location.
 */

export const PHOTO_MAX_SIDE = 800;
export const PHOTO_QUALITY = 0.85;
export const PHOTO_INPUT_TYPES = ["image/jpeg", "image/png"] as const;

export class ImagePrepError extends Error {
  constructor(
    public readonly code: "UNSUPPORTED_IMAGE" | "IMAGE_DECODE_FAILED",
    message: string,
  ) {
    super(message);
    this.name = "ImagePrepError";
  }
}

/** Fits (w, h) inside `max` on the long side; never upscales. */
export const scaledSize = (
  width: number,
  height: number,
  max = PHOTO_MAX_SIDE,
): { width: number; height: number } => {
  const longSide = Math.max(width, height);
  if (longSide <= max || longSide === 0) return { width, height };
  const ratio = max / longSide;
  return {
    width: Math.max(1, Math.round(width * ratio)),
    height: Math.max(1, Math.round(height * ratio)),
  };
};

type Decoded = { source: CanvasImageSource; width: number; height: number; close?: () => void };

/** Decodes with EXIF orientation applied (phone photos come out upright). */
const decode = async (file: Blob): Promise<Decoded> => {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        close: () => bitmap.close(),
      };
    } catch {
      // Fall through to the <img> decoder (modern browsers also honour EXIF
      // orientation for images by default).
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    await img.decode();
    return { source: img, width: img.naturalWidth, height: img.naturalHeight };
  } catch {
    throw new ImagePrepError(
      "IMAGE_DECODE_FAILED",
      "This photo can't be read. Choose a JPEG or PNG photo.",
    );
  } finally {
    URL.revokeObjectURL(url);
  }
};

export type PreparedPhoto = { blob: Blob; width: number; height: number };

/** Resize + re-encode to JPEG (white background for transparent PNGs). */
export const prepareProfilePhoto = async (file: File): Promise<PreparedPhoto> => {
  if (!(PHOTO_INPUT_TYPES as readonly string[]).includes(file.type)) {
    throw new ImagePrepError("UNSUPPORTED_IMAGE", "Choose a JPEG or PNG photo.");
  }
  const decoded = await decode(file);
  try {
    const { width, height } = scaledSize(decoded.width, decoded.height);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new ImagePrepError("IMAGE_DECODE_FAILED", "This photo can't be processed.");
    }
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(decoded.source, 0, 0, width, height);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", PHOTO_QUALITY),
    );
    if (!blob) {
      throw new ImagePrepError("IMAGE_DECODE_FAILED", "This photo can't be processed.");
    }
    return { blob, width, height };
  } finally {
    decoded.close?.();
  }
};

/** "nimal.png" → "nimal.jpg" (the prepared file is always JPEG). */
export const jpegFileName = (name: string) => {
  const base = name.replace(/\.[^./\\]*$/, "").trim() || "photo";
  return `${base.slice(0, 100)}.jpg`;
};
