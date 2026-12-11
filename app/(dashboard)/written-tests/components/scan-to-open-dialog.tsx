"use client";

import { useCallback, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CameraIcon, CameraOffIcon, Loader2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { CameraScanner } from "@/components/common/qr-camera-scanner";
import { useActiveBranch } from "@/components/branches/active-branch-provider";
import { useScanStudentId } from "@/hooks/licence-applications/useApplicationMutations";
import { ApiError } from "@/lib/api/client";
import { getApiErrorCode, getApiErrorMessage, isGloballyHandledError } from "@/lib/api/error-messages";
import { scanErrorMessage, scanLookupInput } from "@/lib/licence-applications";
import { applicationStage } from "@/shared/constants/pageUrls";
import { WRITTEN_TEST_STAGE } from "@/shared/constants/written-tests";

/** Finds the application by its Student Training ID and opens its written test. Records nothing. */
const ScanForm = ({ onDone }: { onDone: () => void }) => {
  const scan = useScanStudentId();
  const router = useRouter();
  const { branch } = useActiveBranch();
  // The camera can report several reads before a re-render: one lookup at a time.
  const busy = useRef(false);
  const [text, setText] = useState("");
  const [camera, setCamera] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const lookup = useCallback(
    (raw: string) => {
      const input = scanLookupInput(raw);
      if (!input) {
        setError("Scan the card or type the application number.");
        return;
      }
      if (busy.current) return;
      busy.current = true;
      setError(null);
      setCamera(false);
      scan.mutate(input, {
        onSuccess: (result) => {
          onDone();
          router.push(applicationStage(result.application.id, WRITTEN_TEST_STAGE));
        },
        onError: (e) => {
          if (isGloballyHandledError(e)) return;
          const status = e instanceof ApiError ? e.status : undefined;
          setError(scanErrorMessage(getApiErrorCode(e), status) ?? getApiErrorMessage(e));
        },
        onSettled: () => {
          busy.current = false;
        },
      });
    },
    [onDone, router, scan],
  );

  const onCameraCode = useCallback((code: string) => lookup(code), [lookup]);

  return (
    <div className="grid gap-4">
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          lookup(text);
        }}
      >
        <Input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Scan, or type the application number (LA-…)"
          aria-label="Student Training ID or application number"
          autoComplete="off"
          autoFocus
          className="min-w-56 flex-1"
          disabled={scan.isPending}
        />
        <Button type="submit" disabled={scan.isPending}>
          {scan.isPending && <Loader2Icon className="animate-spin" />}
          Open
        </Button>
        <Button type="button" variant="outline" onClick={() => setCamera((c) => !c)}>
          {camera ? <CameraOffIcon /> : <CameraIcon />}
          {camera ? "Stop camera" : "Use camera"}
        </Button>
      </form>
      {camera && <CameraScanner onCode={onCameraCode} />}
      <div aria-live="polite">
        {error && (
          <p role="alert" className="text-destructive text-sm">
            {error}
          </p>
        )}
      </div>
      <p className="text-muted-foreground text-xs">Only cards from {branch?.name ?? "this branch"} are found.</p>
    </div>
  );
};

export const ScanToOpenDialog = ({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>Scan Student ID</DialogTitle>
        <DialogDescription>Opens the applicant&apos;s written test. Scanning never records anything.</DialogDescription>
      </DialogHeader>
      {open && <ScanForm onDone={() => onOpenChange(false)} />}
    </DialogContent>
  </Dialog>
);
