"use client";

import { useEffect, useId, useRef, useState } from "react";
import { CameraIcon, ImageIcon, Loader2Icon, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { canUseWebcam } from "@/lib/camera";
import {
  ImagePrepError,
  jpegFileName,
  prepareProfilePhoto,
  type PreparedPhoto,
} from "@/lib/image";

import { WebcamCapture } from "./webcam-capture";

export type PickedPhoto = PreparedPhoto & { fileName: string };

const formatSize = (bytes: number) =>
  bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

/** True on touch-first devices, where "Take photo" opens the native camera. */
const useCoarsePointer = () => {
  const [coarse, setCoarse] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(pointer: coarse)");
    setCoarse(query.matches);
    const onChange = (e: MediaQueryListEvent) => setCoarse(e.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);
  return coarse;
};

/** Object URL for a blob, revoked when it changes or unmounts. */
const usePreviewUrl = (blob: Blob | null) => {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!blob) {
      setUrl(null);
      return;
    }
    const next = URL.createObjectURL(blob);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [blob]);
  return url;
};

/** True when an in-page webcam can be used (checked after mount). */
const useWebcamAvailable = () => {
  const [available, setAvailable] = useState(false);
  useEffect(() => setAvailable(canUseWebcam()), []);
  return available;
};

/**
 * Choose or take a photo. "Take photo" opens the native camera app on phones
 * and tablets, and an in-page webcam on desktops. The photo is prepared right
 * away (upright, ≤ 800 px, JPEG, no EXIF/GPS) and the preview shows exactly
 * what will be uploaded.
 */
export const PhotoPicker = ({
  value,
  onChange,
  disabled = false,
}: {
  value: PickedPhoto | null;
  onChange: (photo: PickedPhoto | null) => void;
  disabled?: boolean;
}) => {
  const id = useId();
  const fileInput = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  const coarse = useCoarsePointer();
  const webcam = useWebcamAvailable();
  const [cameraOpen, setCameraOpen] = useState(false);
  const canTakePhoto = coarse || webcam;
  const [preparing, setPreparing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const preview = usePreviewUrl(value?.blob ?? null);

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setPreparing(true);
    try {
      const prepared = await prepareProfilePhoto(file);
      onChange({ ...prepared, fileName: jpegFileName(file.name) });
    } catch (e) {
      setError(
        e instanceof ImagePrepError ? e.message : "This photo can't be read. Choose a JPEG or PNG photo.",
      );
    } finally {
      setPreparing(false);
    }
  };

  const inputProps = {
    type: "file",
    accept: "image/jpeg,image/png",
    className: "sr-only",
    tabIndex: -1,
    "aria-hidden": true,
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
      void onFile(e.target.files?.[0]);
      // Allow picking the same file again after removing it.
      e.target.value = "";
    },
  } as const;

  const takePhoto = () => {
    if (coarse) cameraInput.current?.click();
    else setCameraOpen(true);
  };

  if (cameraOpen) {
    return (
      <WebcamCapture
        onCancel={() => setCameraOpen(false)}
        onCapture={(file) => {
          setCameraOpen(false);
          void onFile(file);
        }}
      />
    );
  }

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-4">
        <div className="bg-muted flex size-28 shrink-0 items-center justify-center overflow-hidden rounded-full border">
          {preparing ? (
            <Loader2Icon className="text-muted-foreground size-6 animate-spin" aria-label="Preparing photo" />
          ) : preview ? (
            // A local blob preview, not a remote image.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt="Selected photo preview" className="size-full object-cover" />
          ) : (
            <ImageIcon className="text-muted-foreground size-8" aria-hidden />
          )}
        </div>
        <div className="grid gap-2">
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={disabled || preparing}
              onClick={() => fileInput.current?.click()}
            >
              <ImageIcon />
              {value ? "Choose another" : "Choose photo"}
            </Button>
            {canTakePhoto && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={disabled || preparing}
                onClick={takePhoto}
              >
                <CameraIcon />
                {value ? "Take again" : "Take photo"}
              </Button>
            )}
            {value && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={disabled || preparing}
                onClick={() => onChange(null)}
              >
                <XIcon />
                Clear
              </Button>
            )}
          </div>
          <p id={`${id}-hint`} className="text-muted-foreground text-xs">
            {value
              ? `Ready to upload: ${value.width} × ${value.height}, ${formatSize(value.blob.size)}. Location data is removed.`
              : "JPEG or PNG. It's resized and location data is removed before upload."}
          </p>
          {error && (
            <p className="text-destructive text-xs" role="alert">
              {error}
            </p>
          )}
        </div>
      </div>
      <input ref={fileInput} {...inputProps} />
      <input ref={cameraInput} capture="user" {...inputProps} />
    </div>
  );
};
