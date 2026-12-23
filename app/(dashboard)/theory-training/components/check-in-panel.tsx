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
import { Input } from "@/components/ui/input";
import { CameraScanner } from "@/components/common/qr-camera-scanner";
import { TrainingWarningsDialog, useTrainingWarnings } from "@/components/common/training-warnings-dialog";
import { SignedPhotoAvatar } from "@/components/common/signed-photo-avatar";
import { ApplicationStatusBadge } from "@/components/licence-applications/application-badges";
import { useApplicantPhotoLink } from "@/hooks/licence-applications/useLicenceApplications";
import { useScanCheckIn, useWalkIn } from "@/hooks/theory-training/useTheoryMutations";
import { ApiError } from "@/lib/api/client";
import {
  getApiErrorCode,
  getApiErrorMessage,
  isGloballyHandledError,
  messageForCode,
} from "@/lib/api/error-messages";
import {
  CHECK_IN_HEADLINES,
  capacityWarning,
  checkInErrorMessage,
  theoryAckFields,
  walkInBlockerText,
  type TheoryAck,
} from "@/lib/theory-training";
import { cn } from "@/lib/utils";
import type { ScanCheckInResult } from "@/types/theory-training";
import { AcknowledgeDialog } from "./confirm-dialog";

/** The camera reports the same card many times a second: ignore repeats for a while. */
const REPEAT_WINDOW_MS = 5000;

/** The scan's signed photo; once it expires, the roster's photo link instead. */
const ResultPhoto = ({ result }: { result: ScanCheckInResult }) => {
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

const TONES = {
  ATTENDED: { icon: CheckCircle2Icon, className: "border-emerald-300 bg-emerald-50 dark:border-emerald-500/40 dark:bg-emerald-500/10", iconClass: "text-emerald-600 dark:text-emerald-400" },
  ALREADY_ATTENDED: { icon: InfoIcon, className: "border-sky-300 bg-sky-50 dark:border-sky-500/40 dark:bg-sky-500/10", iconClass: "text-sky-600 dark:text-sky-400" },
  MARKED_ABSENT: { icon: AlertTriangleIcon, className: "border-amber-300 bg-amber-50 dark:border-amber-500/40 dark:bg-amber-500/10", iconClass: "text-amber-600 dark:text-amber-400" },
  NOT_ENROLLED: { icon: AlertTriangleIcon, className: "border-amber-300 bg-amber-50 dark:border-amber-500/40 dark:bg-amber-500/10", iconClass: "text-amber-600 dark:text-amber-400" },
} as const;

type Scanned = { code: string; data: ScanCheckInResult };

/** QR check-in while the session runs: a USB scanner or typing, or the camera. */
export const CheckInPanel = ({ sessionId }: { sessionId: string }) => {
  const scan = useScanCheckIn(sessionId);
  const walkIn = useWalkIn(sessionId);
  const field = useRef<HTMLInputElement>(null);
  const busy = useRef(false);
  const last = useRef<{ code: string; at: number } | null>(null);
  const [text, setText] = useState("");
  const [camera, setCamera] = useState(false);
  const [scanned, setScanned] = useState<Scanned | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ack, setAck] = useState<string | null>(null);
  // Agreed so far (capacity, training warnings): a resend keeps both.
  const sent = useRef<TheoryAck>({});
  const warnings = useTrainingWarnings();

  const lookup = useCallback(
    (raw: string, via: "camera" | "typed") => {
      const code = raw.trim();
      if (!code || busy.current) return;
      const now = Date.now();
      if (via === "camera" && last.current?.code === code && now - last.current.at < REPEAT_WINDOW_MS) return;
      last.current = { code, at: now };
      busy.current = true;
      setError(null);
      scan.mutate(code, {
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
      });
    },
    [scan],
  );

  const onCameraCode = useCallback((code: string) => lookup(code, "camera"), [lookup]);

  const addWalkIn = (opts: TheoryAck) => {
    sent.current = opts;
    if (!scanned) return;
    const { code, data } = scanned;
    walkIn.mutate(
      {
        requestId: crypto.randomUUID(),
        code,
        markAttended: true,
        ...theoryAckFields(opts),
      },
      {
        onSuccess: () => {
          setAck(null);
          warnings.clear();
          setScanned(null);
          toast.success(`${data.application.nameWithInitials} added as a walk-in and checked in`);
          field.current?.focus();
        },
        onError: (e) => {
          if (warnings.capture(e)) {
            setAck(null);
            return;
          }
          if (getApiErrorCode(e) === "SESSION_CAPACITY_EXCEEDED" && !opts.capacity) {
            setAck(capacityWarning((e as { details?: unknown }).details));
            return;
          }
          setAck(null);
          if (!isGloballyHandledError(e)) toast.error(getApiErrorMessage(e));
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
    lookup(text, "typed");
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
        <CardDescription>
          Scan each applicant&apos;s Student Training ID. Scanning someone twice is safe.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <form onSubmit={submit} className="flex flex-wrap gap-2">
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
            Check in
          </Button>
          <Button type="button" variant="outline" onClick={() => setCamera((c) => !c)}>
            {camera ? <CameraOffIcon /> : <CameraIcon />}
            {camera ? "Stop camera" : "Use camera"}
          </Button>
        </form>
        {camera && <CameraScanner onCode={onCameraCode} />}

        <div aria-live="polite" className="grid gap-3">
          {error && (
            <p role="alert" className="text-destructive rounded-md border border-destructive/40 p-3 text-sm">
              {error}
            </p>
          )}
          {result && tone && (
            <div className={cn("flex flex-col gap-4 rounded-lg border p-4 sm:flex-row sm:items-start", tone.className)}>
              <ResultPhoto key={`${scanned.code}-${result.application.id}`} result={result} />
              <div className="grid min-w-0 flex-1 gap-1.5">
                <p className="flex items-center gap-2 font-semibold">
                  <tone.icon className={cn("size-5 shrink-0", tone.iconClass)} aria-hidden />
                  {CHECK_IN_HEADLINES[result.result]}
                </p>
                <p className="text-lg font-semibold wrap-break-word">{result.application.nameWithInitials}</p>
                <span className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm">{result.application.applicationNumber}</span>
                  <ApplicationStatusBadge status={result.application.status} />
                </span>
                {!result.photo && (
                  <p className="text-muted-foreground text-xs">No photo: confirm the person another way.</p>
                )}
                {result.result === "NOT_ENROLLED" &&
                  (result.canWalkIn ? (
                    <div>
                      <Button size="sm" onClick={() => addWalkIn({})} disabled={walkIn.isPending}>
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
      <AcknowledgeDialog
        open={Boolean(ack)}
        title="This session is full"
        description={ack ?? ""}
        confirmLabel="Add anyway"
        pending={walkIn.isPending}
        onConfirm={() => addWalkIn({ ...sent.current, capacity: true })}
        onCancel={() => setAck(null)}
      />
      <TrainingWarningsDialog
        state={warnings}
        pending={walkIn.isPending}
        confirmLabel="Add anyway"
        onConfirm={(answer) => addWalkIn({ ...sent.current, answer })}
      />
    </Card>
  );
};
