"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Loader2Icon, PrinterIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { useStudentIdCard } from "@/hooks/licence-applications/useLicenceApplications";
import { getApiErrorMessage } from "@/lib/api/error-messages";
import { formatDate } from "@/lib/dates";
import type { StudentIdCard } from "@/types/licence-application";

/** SVG data URL of the payload, encoded exactly as given (level M). */
const useQrDataUrl = (payload: string | undefined) => {
  const [qr, setQr] = useState<{ payload: string; url: string } | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!payload) return;
    let cancelled = false;
    setFailed(false);
    // Loaded only when a card is previewed.
    import("qrcode")
      .then((QRCode) =>
        QRCode.toString(payload, { type: "svg", errorCorrectionLevel: "M", margin: 1 }),
      )
      .then((svg) => {
        if (!cancelled) {
          setQr({ payload, url: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}` });
        }
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [payload]);

  return { url: qr && qr.payload === payload ? qr.url : null, failed };
};

/**
 * The card at real size (85.6 × 54 mm). Fixed light colours so it prints the
 * same in dark mode. Only what the response holds: no identity numbers,
 * birth date, address or phone.
 */
const Card = ({
  card,
  qrUrl,
  onPhotoLoad,
  onPhotoError,
}: {
  card: StudentIdCard;
  qrUrl: string;
  onPhotoLoad?: () => void;
  onPhotoError?: () => void;
}) => (
  <div
    className="student-id-card flex h-[54mm] w-[85.6mm] shrink-0 flex-col overflow-hidden rounded-[3mm] border border-neutral-300 bg-white text-neutral-900"
    style={{ printColorAdjust: "exact", WebkitPrintColorAdjust: "exact" }}
  >
    <div className="flex items-start justify-between gap-[2mm] bg-neutral-900 px-[3mm] py-[1.5mm] text-white">
      <div className="min-w-0">
        <p className="truncate text-[8pt] leading-tight font-semibold">{card.school.displayName}</p>
        <p className="truncate text-[6pt] leading-tight opacity-80">{card.issuingBranch.name}</p>
      </div>
      <p className="shrink-0 text-[6.5pt] leading-tight font-semibold tracking-wide uppercase">
        {card.title}
      </p>
    </div>

    <div className="flex min-h-0 flex-1 gap-[2.5mm] px-[3mm] pt-[2mm]">
      <div className="h-[25mm] w-[20mm] shrink-0 overflow-hidden rounded-[1mm] border border-neutral-300 bg-neutral-100">
        {card.photo ? (
          // eslint-disable-next-line @next/next/no-img-element -- short-lived signed link, not optimisable
          <img
            src={card.photo.url}
            alt={`Photo of ${card.applicant.nameWithInitials}`}
            className="size-full object-cover"
            onLoad={onPhotoLoad}
            onError={onPhotoError}
          />
        ) : (
          <span className="flex size-full items-center justify-center text-center text-[6pt] text-neutral-500">
            No photo
          </span>
        )}
      </div>

      <div className="grid min-w-0 flex-1 content-start gap-[0.8mm]">
        <p className="line-clamp-2 text-[8pt] leading-tight font-semibold">
          {card.applicant.nameWithInitials}
        </p>
        <p className="font-mono text-[11pt] leading-none font-bold tracking-wide">
          {card.applicationNumber}
        </p>
        <p className="truncate text-[6.5pt] leading-tight">{card.applicationType.name}</p>
        <p className="line-clamp-2 text-[6.5pt] leading-tight">
          <span className="text-neutral-500">Classes </span>
          <span className="font-semibold">
            {card.vehicleClasses.map((c) => c.code).join(", ") || "None"}
          </span>
        </p>
        <p className="text-[6pt] leading-tight">
          <span className="text-neutral-500">Registered </span>
          {formatDate(card.registeredAt)}
          {card.activatedAt && (
            <>
              <span className="text-neutral-500"> · Activated </span>
              {formatDate(card.activatedAt)}
            </>
          )}
        </p>
      </div>

      {/* eslint-disable-next-line @next/next/no-img-element -- generated SVG */}
      <img
        src={qrUrl}
        alt={`QR code for ${card.applicationNumber}`}
        className="size-[26mm] shrink-0 self-start"
      />
    </div>

    <p className="px-[3mm] pb-[1.5mm] text-[5pt] leading-tight text-neutral-600">{card.disclaimer}</p>
  </div>
);

type PhotoState = { url: string; status: "loaded" | "failed" } | null;

const Preview = ({
  applicationId,
  isDraft,
  onClose,
}: {
  applicationId: string;
  isDraft: boolean;
  onClose: () => void;
}) => {
  const query = useStudentIdCard(applicationId, true);
  const card = query.data;
  const qr = useQrDataUrl(card?.qr.payload);
  const [photo, setPhoto] = useState<PhotoState>(null);
  // One automatic refetch if the photo link expired (another audited print).
  const [photoRetried, setPhotoRetried] = useState(false);

  if (query.isPending) {
    return (
      <div className="grid justify-items-center gap-3" aria-busy="true">
        <Skeleton className="h-[54mm] w-[85.6mm] rounded-[3mm]" />
        <span className="sr-only">Loading the card</span>
      </div>
    );
  }
  if (query.isError) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed p-8 text-center">
        <p className="text-sm">{getApiErrorMessage(query.error) ?? "Couldn't load the card."}</p>
        <Button variant="outline" size="sm" onClick={() => query.refetch()} disabled={query.isFetching}>
          Try again
        </Button>
      </div>
    );
  }
  if (!card) return null;

  const photoUrl = card.photo?.url ?? null;
  const photoStatus = photoUrl && photo?.url === photoUrl ? photo.status : null;
  const photoSettled = !photoUrl || photoStatus !== null;
  const ready = Boolean(qr.url) && photoSettled && !query.isFetching;

  const onPhotoError = () => {
    if (!photoUrl) return;
    if (!photoRetried) {
      setPhotoRetried(true);
      void query.refetch();
      return;
    }
    setPhoto({ url: photoUrl, status: "failed" });
  };
  const handlers = {
    onPhotoLoad: () => photoUrl && setPhoto({ url: photoUrl, status: "loaded" }),
    onPhotoError,
  };

  return (
    <div className="grid gap-4">
      <div className="flex justify-center overflow-x-auto rounded-lg bg-neutral-100 p-4 dark:bg-neutral-800">
        {qr.url ? (
          <Card card={card} qrUrl={qr.url} {...handlers} />
        ) : qr.failed ? (
          <p className="text-destructive py-10 text-sm">Couldn&apos;t create the QR code. Close and try again.</p>
        ) : (
          <Skeleton className="h-[54mm] w-[85.6mm] rounded-[3mm]" />
        )}
      </div>

      <div className="text-muted-foreground grid gap-1 text-xs">
        {!card.photo && (
          <p>
            No photo on this application.
            {isDraft &&
              " If the customer has a new photo, use “Refresh from customer” on the Overview tab, then print again."}
          </p>
        )}
        {photoStatus === "failed" && <p className="text-destructive">The photo couldn&apos;t be loaded. Close and try again.</p>}
        <p>Print at 100% scale (not &ldquo;fit to page&rdquo;) so the card is credit-card size.</p>
      </div>

      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Close
        </Button>
        <Button onClick={() => window.print()} disabled={!ready}>
          {ready ? <PrinterIcon /> : <Loader2Icon className="animate-spin" />}
          Print
        </Button>
      </DialogFooter>

      {/* The copy that prints: everything else is hidden by the print CSS. */}
      {qr.url &&
        createPortal(
          <div data-print-root>
            <Card card={card} qrUrl={qr.url} />
          </div>,
          document.body,
        )}
    </div>
  );
};

/** Print preview of the application's Student Training ID. */
export const StudentIdDialog = ({
  applicationId,
  isDraft,
  open,
  onOpenChange,
}: {
  applicationId: string;
  isDraft: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>Student Training ID</DialogTitle>
        <DialogDescription>
          For use inside the school only. Each preview is recorded as a print.
        </DialogDescription>
      </DialogHeader>
      {/* Mounted only while open: card data (and its photo link) is never kept. */}
      {open && <Preview applicationId={applicationId} isDraft={isDraft} onClose={() => onOpenChange(false)} />}
    </DialogContent>
  </Dialog>
);
