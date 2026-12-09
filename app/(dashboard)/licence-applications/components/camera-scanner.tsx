"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2Icon } from "lucide-react";
import type QrScanner from "qr-scanner";

/** Why the camera couldn't start, in words staff can act on. */
const cameraErrorMessage = (error: unknown): string => {
  const name = error instanceof DOMException ? error.name : "";
  const text = typeof error === "string" ? error : error instanceof Error ? error.message : "";
  if (name === "NotAllowedError" || name === "SecurityError") {
    return "Camera access is blocked. Allow the camera for this site in your browser settings, or type the number instead.";
  }
  if (name === "NotFoundError" || name === "OverconstrainedError" || /not found/i.test(text)) {
    return "No camera found on this device. Type the number or use a USB scanner instead.";
  }
  if (name === "NotReadableError") {
    return "The camera is being used by another app. Close it and try again.";
  }
  return "Couldn't start the camera. Type the number instead.";
};

/**
 * Live QR scanning with the device camera (rear camera preferred). The
 * scanner library is loaded only when this mounts; the camera stops on
 * unmount and pauses while the tab is hidden. `onCode` gets the QR text
 * exactly as read.
 */
export const CameraScanner = ({ onCode }: { onCode: (text: string) => void }) => {
  const video = useRef<HTMLVideoElement>(null);
  const onCodeRef = useRef(onCode);
  const [status, setStatus] = useState<"starting" | "running" | { error: string }>("starting");

  useEffect(() => {
    onCodeRef.current = onCode;
  }, [onCode]);

  useEffect(() => {
    let scanner: QrScanner | null = null;
    let cancelled = false;

    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      setStatus({
        error: "The camera only works on a secure (https) connection. Type the number instead.",
      });
      return;
    }

    import("qr-scanner")
      .then(async ({ default: Scanner }) => {
        if (cancelled || !video.current) return;
        scanner = new Scanner(video.current, (result) => onCodeRef.current(result.data), {
          preferredCamera: "environment",
          maxScansPerSecond: 10,
          highlightScanRegion: true,
          highlightCodeOutline: true,
          returnDetailedScanResult: true,
        });
        await scanner.start();
        if (cancelled) scanner.destroy();
        else setStatus("running");
      })
      .catch((error: unknown) => {
        if (!cancelled) setStatus({ error: cameraErrorMessage(error) });
      });

    return () => {
      cancelled = true;
      scanner?.destroy();
    };
  }, []);

  const error = typeof status === "object" ? status.error : null;

  return (
    <div className="grid gap-2">
      <div
        className={
          error
            ? "hidden"
            : "relative mx-auto aspect-square w-full max-w-sm overflow-hidden rounded-lg bg-black"
        }
      >
        {/* The library adds the scan-region overlay next to the video. */}
        <video ref={video} className="size-full object-cover" muted playsInline aria-label="Camera preview" />
        {status === "starting" && (
          <span className="absolute inset-0 flex items-center justify-center gap-2 text-sm text-white">
            <Loader2Icon className="size-4 animate-spin" aria-hidden />
            Starting the camera…
          </span>
        )}
      </div>
      {error ? (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      ) : (
        <p className="text-muted-foreground text-center text-xs">Hold the card&apos;s QR code inside the square.</p>
      )}
    </div>
  );
};
