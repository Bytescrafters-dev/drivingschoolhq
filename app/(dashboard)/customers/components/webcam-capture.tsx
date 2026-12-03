"use client";

import { useEffect, useRef, useState } from "react";
import { CameraIcon, Loader2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cameraErrorMessage, stopStream } from "@/lib/camera";

type Status = "starting" | "live" | "error";

/**
 * In-page webcam: a live (mirrored) preview, Capture and Cancel, and a
 * camera switcher when there's more than one. No audio. The stream is
 * stopped on capture, cancel and unmount, so the camera light goes off.
 * The captured frame is NOT mirrored, so text and badges read correctly.
 */
export const WebcamCapture = ({
  onCapture,
  onCancel,
}: {
  onCapture: (file: File) => void;
  onCancel: () => void;
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const captureRef = useRef<HTMLButtonElement>(null);
  const [status, setStatus] = useState<Status>("starting");
  const [error, setError] = useState<string | null>(null);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [deviceId, setDeviceId] = useState<string | null>(null);
  // Bumped by "Try again" to restart the camera.
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setStatus("starting");
    setError(null);

    const start = async () => {
      stopStream(streamRef.current);
      streamRef.current = null;
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: deviceId
            ? { deviceId: { exact: deviceId } }
            : { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } },
        });
        if (cancelled) {
          // Closed while the permission prompt was open.
          stopStream(stream);
          return;
        }
        streamRef.current = stream;
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play().catch(() => undefined);
        }
        setStatus("live");
        captureRef.current?.focus();
        // Labels are only available once permission is granted.
        const all = await navigator.mediaDevices.enumerateDevices();
        if (!cancelled) setDevices(all.filter((d) => d.kind === "videoinput"));
      } catch (e) {
        if (cancelled) return;
        setError(cameraErrorMessage(e));
        setStatus("error");
      }
    };
    void start();

    return () => {
      cancelled = true;
      stopStream(streamRef.current);
      streamRef.current = null;
    };
  }, [deviceId, attempt]);

  const capture = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    // Draw the raw (un-mirrored) frame.
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        stopStream(streamRef.current);
        streamRef.current = null;
        if (blob) {
          onCapture(new File([blob], "webcam.jpg", { type: "image/jpeg" }));
        } else {
          setError("The photo couldn't be captured. Try again.");
          setStatus("error");
        }
      },
      "image/jpeg",
      0.92,
    );
  };

  const activeId =
    deviceId ?? streamRef.current?.getVideoTracks()[0]?.getSettings().deviceId ?? "";

  return (
    <div className="grid gap-3 rounded-lg border p-3">
      <div className="bg-muted relative aspect-video w-full overflow-hidden rounded-md">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          aria-label="Camera preview"
          // Mirrored like a selfie; the captured photo isn't.
          className="size-full -scale-x-100 object-cover"
        />
        {status !== "live" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-4 text-center">
            {status === "starting" ? (
              <>
                <Loader2Icon className="text-muted-foreground size-6 animate-spin" aria-hidden />
                <p className="text-muted-foreground text-sm" aria-live="polite">
                  Starting camera… Allow access if your browser asks.
                </p>
              </>
            ) : (
              <p className="text-destructive text-sm" role="alert">
                {error}
              </p>
            )}
          </div>
        )}
      </div>

      {devices.length > 1 && status !== "error" && (
        <Select value={activeId} onValueChange={setDeviceId}>
          <SelectTrigger className="w-full" aria-label="Camera">
            <SelectValue placeholder="Choose a camera" />
          </SelectTrigger>
          <SelectContent>
            {devices.map((d, i) => (
              <SelectItem key={d.deviceId || i} value={d.deviceId}>
                {d.label || `Camera ${i + 1}`}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}

      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="outline" size="sm" onClick={onCancel}>
          Cancel
        </Button>
        {status === "error" ? (
          <Button type="button" size="sm" onClick={() => setAttempt((n) => n + 1)}>
            Try again
          </Button>
        ) : (
          <Button
            ref={captureRef}
            type="button"
            size="sm"
            onClick={capture}
            disabled={status !== "live"}
          >
            <CameraIcon />
            Capture
          </Button>
        )}
      </div>
    </div>
  );
};
