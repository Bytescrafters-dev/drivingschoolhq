"use client";

import { useRef, useState } from "react";
import {
  ExternalLinkIcon,
  EyeIcon,
  Loader2Icon,
  PaperclipIcon,
  RefreshCwIcon,
  Trash2Icon,
  UploadIcon,
} from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useAttachDocumentFile,
  useRemoveDocumentFile,
} from "@/hooks/licence-applications/useApplicationMutations";
import { useDocumentFileLink } from "@/hooks/licence-applications/useLicenceApplications";
import {
  getApiErrorCode,
  getApiErrorMessage,
  isGloballyHandledError,
} from "@/lib/api/error-messages";
import { formatDateTime } from "@/lib/dates";
import {
  DOCUMENT_FILE_ACCEPT,
  documentContentType,
  documentFileIssue,
  documentUploadMessage,
  formatFileSize,
  isFullFile,
} from "@/lib/licence-applications";
import type { ApplicationDocument, DocumentFile } from "@/types/licence-application";

const showError = (error: unknown) => {
  if (isGloballyHandledError(error)) return;
  const code = getApiErrorCode(error);
  toast.error(documentUploadMessage(code) ?? getApiErrorMessage(error));
};

// ── Viewer ─────────────────────────────────────────────────────────────────

const ScanViewer = ({
  applicationId,
  document,
  file,
}: {
  applicationId: string;
  document: ApplicationDocument;
  file: DocumentFile;
}) => {
  const link = useDocumentFileLink(applicationId, document.id, file.fileId, true);
  // One retry if the link expired before the image loaded.
  const [retried, setRetried] = useState(false);

  if (link.isPending) return <Skeleton className="h-[60vh] w-full" />;
  if (link.isError) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed p-10 text-center">
        <p className="text-sm">
          {getApiErrorCode(link.error) === "DOCUMENT_FILE_NOT_SET"
            ? "This document no longer has a scan."
            : "Couldn't open the scan."}
        </p>
        <Button variant="outline" size="sm" onClick={() => link.refetch()} disabled={link.isFetching}>
          Try again
        </Button>
      </div>
    );
  }

  const url = link.data.url;
  const isPdf = file.contentType === "application/pdf";
  return (
    <div className="grid gap-3">
      {isPdf ? (
        <iframe
          src={url}
          title={`Scan of ${document.label}`}
          className="h-[65vh] w-full rounded-md border"
        />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element -- short-lived signed link, not optimisable
        <img
          src={url}
          alt={`Scan of ${document.label}`}
          className="mx-auto max-h-[65vh] w-auto rounded-md border object-contain"
          onError={() => {
            if (!retried) {
              setRetried(true);
              void link.refetch();
            }
          }}
        />
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-muted-foreground text-xs">
          The link works for a few minutes only. Each view is recorded.
        </p>
        <Button asChild variant="outline" size="sm">
          <a href={url} target="_blank" rel="noopener noreferrer">
            <ExternalLinkIcon />
            Open in new tab
          </a>
        </Button>
      </div>
    </div>
  );
};

export const ScanViewerDialog = ({
  applicationId,
  document,
  file,
  open,
  onOpenChange,
}: {
  applicationId: string;
  document: ApplicationDocument;
  file: DocumentFile;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="sm:max-w-3xl">
      <DialogHeader>
        <DialogTitle>{document.label}</DialogTitle>
        <DialogDescription className="wrap-anywhere">
          {file.fileName} · {formatFileSize(file.sizeBytes)}
        </DialogDescription>
      </DialogHeader>
      {/* Mounted only while open: a fresh link per viewing, dropped on close. */}
      {open && <ScanViewer applicationId={applicationId} document={document} file={file} />}
    </DialogContent>
  </Dialog>
);

// ── Controls per row ───────────────────────────────────────────────────────

/**
 * The scan area of one checklist row. Managers upload, view, replace and
 * remove; others only see that a scan exists (no name, no link).
 */
export const DocumentScan = ({
  applicationId,
  document,
  canView,
  canEdit,
}: {
  applicationId: string;
  document: ApplicationDocument;
  /** APPLICATIONS_MANAGE (read): open scans. */
  canView: boolean;
  /** canWrite(APPLICATIONS_MANAGE) and the application is open. */
  canEdit: boolean;
}) => {
  const attach = useAttachDocumentFile(applicationId);
  const remove = useRemoveDocumentFile(applicationId);
  const input = useRef<HTMLInputElement>(null);
  const [viewing, setViewing] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const file = document.file;
  const full = isFullFile(file) ? file : null;
  const busy = attach.isPending || remove.isPending;

  const onPick = (picked: File | undefined) => {
    if (input.current) input.current.value = "";
    if (!picked) return;
    const issue = documentFileIssue(picked);
    const contentType = documentContentType(picked);
    if (issue || !contentType) {
      toast.error(issue ?? "Choose a PDF, JPEG or PNG file.");
      return;
    }
    attach.mutate(
      { documentId: document.id, file: picked, contentType },
      {
        onSuccess: () => toast.success(`${full ? "Scan replaced" : "Scan attached"}: ${document.label}`),
        onError: showError,
      },
    );
  };

  const doRemove = () =>
    remove.mutate(document.id, {
      onSuccess: () => {
        toast.success(`Scan removed: ${document.label}`);
        setConfirmRemove(false);
      },
      onError: (e) => {
        showError(e);
        setConfirmRemove(false);
      },
    });

  return (
    <div className="grid gap-1.5">
      {file && (
        <span className="text-muted-foreground flex flex-wrap items-center gap-1 text-xs">
          <PaperclipIcon className="size-3" aria-hidden />
          {full ? (
            <>
              <span className="text-foreground max-w-56 truncate font-medium" title={full.fileName}>
                {full.fileName}
              </span>
              · {formatFileSize(full.sizeBytes)} · attached {formatDateTime(full.attachedAt)} by{" "}
              {full.attachedBy.fullName}
            </>
          ) : (
            <>Scan attached {formatDateTime(file.attachedAt)}</>
          )}
        </span>
      )}

      {(canEdit || (canView && full)) && (
        <div className="flex flex-wrap items-center gap-1">
          {canView && full && (
            <Button variant="outline" size="sm" onClick={() => setViewing(true)} disabled={busy}>
              <EyeIcon />
              View
            </Button>
          )}
          {canEdit && (
            <>
              <input
                ref={input}
                type="file"
                accept={DOCUMENT_FILE_ACCEPT}
                className="sr-only"
                tabIndex={-1}
                aria-hidden
                onChange={(e) => onPick(e.target.files?.[0])}
              />
              <Button
                variant={full ? "ghost" : "outline"}
                size="sm"
                onClick={() => input.current?.click()}
                disabled={busy}
              >
                {attach.isPending ? (
                  <Loader2Icon className="animate-spin" />
                ) : full ? (
                  <RefreshCwIcon />
                ) : (
                  <UploadIcon />
                )}
                {attach.step === "uploading"
                  ? "Uploading…"
                  : attach.step === "saving"
                    ? "Saving…"
                    : full
                      ? "Replace"
                      : "Upload scan"}
              </Button>
              {full && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-destructive"
                  onClick={() => setConfirmRemove(true)}
                  disabled={busy}
                >
                  <Trash2Icon />
                  Remove scan
                </Button>
              )}
            </>
          )}
        </div>
      )}
      {canEdit && !file && (
        <span className="text-muted-foreground text-xs">
          Optional · PDF, JPEG or PNG up to 10 MB. Front and back or several pages? Upload one PDF.
        </span>
      )}

      {full && (
        <ScanViewerDialog
          applicationId={applicationId}
          document={document}
          file={full}
          open={canView && viewing}
          onOpenChange={setViewing}
        />
      )}
      <AlertDialog open={canEdit && confirmRemove} onOpenChange={(o) => !remove.isPending && setConfirmRemove(o)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove the scan of {document.label}?</AlertDialogTitle>
            <AlertDialogDescription>
              It stays in the document&apos;s history. The document stays collected if it was.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={remove.isPending}>Keep it</AlertDialogCancel>
            <Button variant="destructive" onClick={doRemove} disabled={remove.isPending}>
              {remove.isPending && <Loader2Icon className="animate-spin" />}
              Remove scan
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};
