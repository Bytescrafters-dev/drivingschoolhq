"use client";

import { useCallback, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRightIcon, CameraIcon, CameraOffIcon, Loader2Icon, ScanLineIcon, SearchIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NoPermissionState } from "@/components/common/no-permission-state";
import { PageSectionHeader } from "@/components/common/page-section-header";
import { SignedPhotoAvatar } from "@/components/common/signed-photo-avatar";
import { useActiveBranch } from "@/components/branches/active-branch-provider";
import { ApplicationStatusBadge } from "@/components/licence-applications/application-badges";
import { usePermissions } from "@/hooks/auth/usePermissions";
import { useReadOnly } from "@/hooks/auth/useReadOnly";
import { useScanStudentId } from "@/hooks/licence-applications/useApplicationMutations";
import {
  getApiErrorCode,
  getApiErrorMessage,
  isGloballyHandledError,
} from "@/lib/api/error-messages";
import { ApiError } from "@/lib/api/client";
import { isOpenStatus, scanErrorMessage, scanLookupInput } from "@/lib/licence-applications";
import { applicationDetail } from "@/shared/constants/pageUrls";
import { TenantPermission } from "@/shared/constants/permissions";
import type { ScanInput, ScanResult } from "@/types/licence-application";
import { CameraScanner } from "@/components/common/qr-camera-scanner";

const statusNote = (status: ScanResult["application"]["status"]): string | null => {
  if (status === "DRAFT") return "Draft: not activated yet.";
  if (status === "ON_HOLD") return "On hold.";
  if (!isOpenStatus(status)) return "This application is closed.";
  return null;
};

const ResultCard = ({
  result,
  canOpen,
  onPhotoExpired,
}: {
  result: ScanResult;
  canOpen: boolean;
  onPhotoExpired: () => void;
}) => {
  const { application: a, applicant, photo, vehicleClasses, branch } = result;
  const note = statusNote(a.status);
  return (
    <Card>
      <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-start">
        <SignedPhotoAvatar
          url={photo?.url ?? null}
          hasPhoto={Boolean(photo)}
          loading={false}
          name={applicant.nameWithInitials}
          size="lg"
          onExpired={onPhotoExpired}
        />
        <div className="grid min-w-0 flex-1 gap-2">
          <p className="text-lg font-semibold wrap-break-word">{applicant.nameWithInitials}</p>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-base font-semibold">{a.applicationNumber}</span>
            <ApplicationStatusBadge status={a.status} />
          </div>
          {note && <p className="text-sm text-amber-700 dark:text-amber-400">{note}</p>}
          <p className="text-muted-foreground text-sm">
            {a.applicationType.name} · {branch.name}
          </p>
          <div className="flex flex-wrap gap-1">
            {vehicleClasses.length === 0 ? (
              <span className="text-muted-foreground text-sm">No classes</span>
            ) : (
              vehicleClasses.map((c) => (
                <Badge key={c.code} variant="outline" title={c.name}>
                  {c.code}
                </Badge>
              ))
            )}
          </div>
          {!photo && (
            <p className="text-muted-foreground text-xs">No photo on this application: confirm the person another way.</p>
          )}
          {canOpen && (
            <div>
              <Button asChild size="sm" className="mt-1">
                <Link href={applicationDetail(a.id)}>
                  Open application
                  <ArrowRightIcon />
                </Link>
              </Button>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
};

type Found = { branchId: string; input: ScanInput; data: ScanResult; photoRetried: boolean };

/** Find an application in the working branch by its card's QR or number. */
export const ScanView = () => {
  const { hasPermission } = usePermissions();
  const readOnly = useReadOnly();
  const { branch, branchId, isReady } = useActiveBranch();
  const scan = useScanStudentId();
  const field = useRef<HTMLInputElement>(null);
  // The camera can report several reads before a re-render: one lookup at a time.
  const busy = useRef(false);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [found, setFound] = useState<Found | null>(null);
  const [camera, setCamera] = useState(false);
  const [lastVia, setLastVia] = useState<"camera" | "typed">("typed");

  const canScan = hasPermission(TenantPermission.APPLICATIONS_SCAN);
  const canOpen = hasPermission(TenantPermission.APPLICATIONS_VIEW);
  const disabled = readOnly || !isReady || !branchId;

  const lookup = useCallback(
    (input: ScanInput, via: "camera" | "typed") => {
      if (!branchId || busy.current) return;
      busy.current = true;
      setError(null);
      setFound(null);
      setLastVia(via);
      if (via === "camera") setCamera(false); // one read per scan; saves battery
      scan.mutate(input, {
        onSuccess: (data) => {
          setFound({ branchId, input, data, photoRetried: false });
          if (via === "typed") setText("");
        },
        onError: (e) => {
          if (isGloballyHandledError(e)) return;
          const status = e instanceof ApiError ? e.status : undefined;
          setError(scanErrorMessage(getApiErrorCode(e), status) ?? getApiErrorMessage(e));
        },
        onSettled: () => {
          busy.current = false;
          if (via === "typed") field.current?.focus();
        },
      });
    },
    [branchId, scan],
  );

  const onCameraCode = useCallback((code: string) => lookup({ code }, "camera"), [lookup]);

  if (!canScan) {
    return <NoPermissionState message="Ask your school owner or admin for access to scanning Student IDs." />;
  }

  // Only results from the current branch: switching branch clears them.
  const result = found && found.branchId === branchId ? found : null;

  // Photo link expired before it loaded: repeat the same lookup once.
  const retryPhoto = () => {
    if (!result || result.photoRetried || busy.current) return;
    busy.current = true;
    setFound({ ...result, photoRetried: true });
    scan.mutate(result.input, {
      onSuccess: (data) => setFound({ ...result, data, photoRetried: true }),
      onSettled: () => {
        busy.current = false;
      },
    });
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const input = scanLookupInput(text);
    if (!input) {
      setError("Scan the card or type the application number.");
      return;
    }
    lookup(input, "typed");
  };

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <PageSectionHeader
        title="Scan Student ID"
        description={`Finds an application in ${branch?.name ?? "your branch"} from its Student Training ID. Scanning doesn't change anything.`}
      />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ScanLineIcon className="size-4" aria-hidden />
            Scanning in {branch?.name ?? "…"}
          </CardTitle>
          <CardDescription>
            Only cards from this branch are found. Working in another branch? Switch branch at the top first.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          {readOnly && (
            <p role="status" className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
              Scanning is unavailable while the school&apos;s account is suspended.
            </p>
          )}

          <form onSubmit={submit} className="grid gap-2" noValidate>
            <Label htmlFor="scan-lookup">Scan the QR or type the application number</Label>
            <div className="flex gap-2">
              <Input
                id="scan-lookup"
                ref={field}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="e.g. LA-000123"
                autoFocus
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                maxLength={500}
                disabled={disabled}
                aria-invalid={Boolean(error) || undefined}
                aria-describedby={error ? "scan-error" : "scan-hint"}
              />
              <Button type="submit" disabled={disabled || scan.isPending}>
                {scan.isPending ? <Loader2Icon className="animate-spin" /> : <SearchIcon />}
                Find
              </Button>
            </div>
            <p id="scan-hint" className="text-muted-foreground text-xs">
              A USB scanner works here too: click the box and scan.
            </p>
          </form>

          <div className="grid gap-3">
            <div>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCamera((on) => !on)}
                disabled={disabled}
                aria-pressed={camera}
              >
                {camera ? <CameraOffIcon /> : <CameraIcon />}
                {camera ? "Stop camera" : "Use camera"}
              </Button>
            </div>
            {camera && !disabled && <CameraScanner onCode={onCameraCode} />}
          </div>

          {error && (
            <p id="scan-error" role="alert" className="text-destructive text-sm">
              {error}
            </p>
          )}
        </CardContent>
      </Card>

      {scan.isPending && !result && (
        <p className="text-muted-foreground flex items-center gap-2 text-sm" role="status">
          <Loader2Icon className="size-4 animate-spin" aria-hidden />
          Looking up…
        </p>
      )}

      <div aria-live="polite">
        {result && (
          <div className="grid gap-3">
            <ResultCard result={result.data} canOpen={canOpen} onPhotoExpired={retryPhoto} />
            {lastVia === "camera" && !camera && (
              <div>
                <Button variant="outline" onClick={() => setCamera(true)} disabled={disabled}>
                  <CameraIcon />
                  Scan another
                </Button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
