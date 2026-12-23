"use client";

import { useCallback, useRef, useState } from "react";
import {
  AlertTriangleIcon,
  CameraIcon,
  CameraOffIcon,
  CheckCircle2Icon,
  InfoIcon,
  Loader2Icon,
  ScanLineIcon,
  UserPlusIcon,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CameraScanner } from "@/components/common/qr-camera-scanner";
import { SignedPhotoAvatar } from "@/components/common/signed-photo-avatar";
import { TrainingWarningsDialog, useTrainingWarnings } from "@/components/common/training-warnings-dialog";
import { ApplicationStatusBadge } from "@/components/licence-applications/application-badges";
import { useApplicantPhotoLink } from "@/hooks/licence-applications/useLicenceApplications";
import { usePracticalScan, usePracticalWalkIn } from "@/hooks/practical-training/usePracticalMutations";
import { ApiError } from "@/lib/api/client";
import { getApiErrorCode, getApiErrorMessage, isGloballyHandledError, messageForCode } from "@/lib/api/error-messages";
import { checkInErrorMessage, walkInBlockerText } from "@/lib/theory-training";
import type { WarningAcknowledgement } from "@/lib/training-warnings";
import { cn } from "@/lib/utils";
import { PRACTICAL_SCAN_HEADLINES } from "@/shared/constants/practical-training";
import type { PracticalScanKind, PracticalScanResult } from "@/types/practical-training";
import { ReadinessSummary } from "./roster";

/** The camera reports the same card many times a second: ignore repeats for a while. */
const REPEAT_WINDOW_MS = 5000;

const GOOD = {
  icon: CheckCircle2Icon,
  className: "border-emerald-300 bg-emerald-50 dark:border-emerald-500/40 dark:bg-emerald-500/10",
  iconClass: "text-emerald-600 dark:text-emerald-400",
};
const INFO = {
  icon: InfoIcon,
  className: "border-sky-300 bg-sky-50 dark:border-sky-500/40 dark:bg-sky-500/10",
  iconClass: "text-sky-600 dark:text-sky-400",
};
const WARN = {
  icon: AlertTriangleIcon,
  className: "border-amber-300 bg-amber-50 dark:border-amber-500/40 dark:bg-amber-500/10",
  iconClass: "text-amber-600 dark:text-amber-400",
};
const TONES: Record<PracticalScanKind, typeof GOOD> = {
  ENROLLED: INFO,
  CHECKED_IN: GOOD,
  ALREADY_CHECKED_IN: INFO,
  MARKED_ABSENT: WARN,
  NOT_ENROLLED: WARN,
};

const ResultPhoto = ({ result }: { result: PracticalScanResult }) => {
  const [expired, setExpired] = useState(false);
  const fallback = useApplicantPhotoLink(result.application.id, expired ? "roster" : null);
  const url = expired ? (fallback.data?.url ?? null) : (result.photo?.url ?? null);
  return (
    <SignedPhotoAvatar
      url={url}
      hasPhoto={Boolean(result.photo)}
      loading={expired && fallback.isPending}
      name={result.application.nameWithInitials}
      size="lg"
      onExpired={() => (expired ? void fallback.refetch() : setExpired(true))}
    />
  );
};

type Scanned = { code: string; data: PracticalScanResult };

/**
 * Identify (and optionally check in) by Student Training ID while the session
 * runs; someone not booked can be added as a walk-in.
 */
export const PracticalCheckInPanel = ({ sessionId, canWalkIn }: { sessionId: string; canWalkIn: boolean }) => {
  const scan = usePracticalScan(sessionId);
  const walkIn = usePracticalWalkIn(sessionId);
  const field = useRef<HTMLInputElement>(null);
  const busy = useRef(false);
  const last = useRef<{ code: string; at: number } | null>(null);
  const [text, setText] = useState("");
  const [camera, setCamera] = useState(false);
  const [checkIn, setCheckIn] = useState(true);
  const [scanned, setScanned] = useState<Scanned | null>(null);
  const [error, setError] = useState<string | null>(null);
  const warnings = useTrainingWarnings();
  // One id per walk-in; the acknowledged resend reuses it.
  const walkInId = useRef<string | null>(null);

  const lookup = useCallback(
    (raw: string, via: "camera" | "typed", withCheckIn: boolean) => {
      const code = raw.trim();
      if (!code || busy.current) return;
      const now = Date.now();
      if (via === "camera" && last.current?.code === code && now - last.current.at < REPEAT_WINDOW_MS) return;
      last.current = { code, at: now };
      busy.current = true;
      setError(null);
      walkInId.current = null;
      scan.mutate(
        { code, checkIn: withCheckIn },
        {
          onSuccess: (data) => {
            setScanned({ code, data });
            if (via === "typed") setText("");
          },
          onError: (e) => {
            setScanned(null);
            if (isGloballyHandledError(e)) return;
            const status = e instanceof ApiError ? e.status : undefined;
            setError(checkInErrorMessage(getApiErrorCode(e), status) ?? getApiErrorMessage(e));
          },
          onSettled: () => {
            busy.current = false;
            if (via === "typed") field.current?.focus();
          },
        },
      );
    },
    [scan],
  );

  const onCameraCode = useCallback((code: string) => lookup(code, "camera", checkIn), [lookup, checkIn]);

  const addWalkIn = (answer?: WarningAcknowledgement) => {
    if (!scanned) return;
    const { code, data } = scanned;
    walkInId.current ??= crypto.randomUUID();
    walkIn.mutate(
      { requestId: walkInId.current, code, markAttended: true, ...(answer ? { acknowledgement: answer } : {}) },
      {
        onSuccess: () => {
          warnings.clear();
          walkInId.current = null;
          setScanned(null);
          toast.success(`${data.application.nameWithInitials} added as a walk-in and checked in`);
          field.current?.focus();
        },
        onError: (e) => {
          if (warnings.capture(e) || isGloballyHandledError(e)) return;
          toast.error(getApiErrorMessage(e));
        },
      },
    );
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) {
      setError("Scan the card, or type its code.");
      return;
    }
    lookup(text, "typed", checkIn);
  };

  const result = scanned?.data;
  const tone = result ? TONES[result.result] : null;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <ScanLineIcon className="size-4" aria-hidden />
          Check in
        </CardTitle>
        <CardDescription>Scan each applicant&apos;s Student Training ID. Scanning someone twice is safe.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <form onSubmit={submit} className="flex flex-wrap items-center gap-2">
          <Input
            ref={field}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Scan with a USB scanner, or type the code"
            aria-label="Student Training ID code"
            autoComplete="off"
            className="min-w-56 flex-1"
            disabled={scan.isPending}
          />
          <Button type="submit" disabled={scan.isPending}>
            {scan.isPending && <Loader2Icon className="animate-spin" />}
            {checkIn ? "Check in" : "Look up"}
          </Button>
          <Button type="button" variant="outline" onClick={() => setCamera((c) => !c)}>
            {camera ? <CameraOffIcon /> : <CameraIcon />}
            {camera ? "Stop camera" : "Use camera"}
          </Button>
        </form>
        <div className="flex items-center gap-2">
          <Checkbox id="pci-check-in" checked={checkIn} onCheckedChange={(on) => setCheckIn(on === true)} />
          <Label htmlFor="pci-check-in" className="font-normal">
            Mark booked applicants present when scanned
          </Label>
        </div>
        {camera && <CameraScanner onCode={onCameraCode} />}

        <div aria-live="polite" className="grid gap-3">
          {error && (
            <p role="alert" className="border-destructive/40 text-destructive rounded-md border p-3 text-sm">
              {error}
            </p>
          )}
          {scanned && result && tone && (
            <div className={cn("flex flex-col gap-4 rounded-lg border p-4 sm:flex-row sm:items-start", tone.className)}>
              <ResultPhoto key={`${scanned.code}-${result.application.id}`} result={result} />
              <div className="grid min-w-0 flex-1 gap-1.5">
                <p className="flex items-center gap-2 font-semibold">
                  <tone.icon className={cn("size-5 shrink-0", tone.iconClass)} aria-hidden />
                  {PRACTICAL_SCAN_HEADLINES[result.result]}
                </p>
                <p className="text-lg font-semibold wrap-break-word">{result.application.nameWithInitials}</p>
                <span className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm">{result.application.applicationNumber}</span>
                  <ApplicationStatusBadge status={result.application.status} />
                </span>
                {result.drivingReadiness && <ReadinessSummary readiness={result.drivingReadiness} compact />}
                {result.result === "ENROLLED" && (
                  <div>
                    <Button size="sm" onClick={() => lookup(scanned.code, "typed", true)} disabled={scan.isPending}>
                      Mark present
                    </Button>
                  </div>
                )}
                {result.result === "NOT_ENROLLED" &&
                  (result.canWalkIn && canWalkIn ? (
                    <div>
                      <Button size="sm" onClick={() => addWalkIn()} disabled={walkIn.isPending}>
                        {walkIn.isPending ? <Loader2Icon className="animate-spin" /> : <UserPlusIcon />}
                        Add as walk-in
                      </Button>
                    </div>
                  ) : (
                    <p className="text-sm">{walkInBlockerText(result.walkInBlocker, messageForCode)}</p>
                  ))}
              </div>
            </div>
          )}
        </div>
      </CardContent>
      <TrainingWarningsDialog
        state={warnings}
        pending={walkIn.isPending}
        confirmLabel="Add anyway"
        onConfirm={(answer) => addWalkIn(answer)}
      />
    </Card>
  );
};
