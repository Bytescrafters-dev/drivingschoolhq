/*
 * Webcam helpers for taking a customer photo in the browser.
 * getUserMedia only exists in secure contexts (https, or localhost).
 */

/** True when the browser can open a camera from this page. */
export const canUseWebcam = (): boolean =>
  typeof window !== "undefined" &&
  window.isSecureContext === true &&
  typeof navigator !== "undefined" &&
  typeof navigator.mediaDevices?.getUserMedia === "function";

/** A user-facing message for a getUserMedia failure (by DOMException name). */
export const cameraErrorMessage = (error: unknown): string => {
  const name =
    error && typeof error === "object" && "name" in error
      ? String((error as { name: unknown }).name)
      : "";
  switch (name) {
    case "NotAllowedError":
    case "SecurityError":
      return "Camera access is blocked. Allow it from the camera icon in the address bar, or choose a file.";
    case "NotFoundError":
    case "OverconstrainedError":
      return "No camera found. Choose a file instead.";
    case "NotReadableError":
    case "AbortError":
      return "The camera is being used by another app. Close it and try again.";
    default:
      return "The camera couldn't start. Choose a file instead.";
  }
};

/** Stops every track so the camera (and its light) turns off. */
export const stopStream = (stream: MediaStream | null | undefined) => {
  stream?.getTracks().forEach((track) => track.stop());
};
