"use client";

import { ExternalLinkIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { usePermitFileLink } from "@/hooks/learner-permits/useLearnerPermits";
import { getApiErrorMessage } from "@/lib/api/error-messages";

/** The signed link isn't typed (PDF or image): a frame shows either. */
const CopyViewer = ({ permitId }: { permitId: string }) => {
  const link = usePermitFileLink(permitId, true);
  if (link.isPending) return <Skeleton className="h-[60vh] w-full" />;
  if (link.isError) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed p-10 text-center">
        <p className="text-sm">{getApiErrorMessage(link.error) ?? "Couldn't open the copy."}</p>
        <Button variant="outline" size="sm" onClick={() => link.refetch()} disabled={link.isFetching}>
          Try again
        </Button>
      </div>
    );
  }
  return (
    <div className="grid gap-3">
      <iframe src={link.data.url} title="Learner permit copy" className="h-[65vh] w-full rounded-md border" />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-muted-foreground text-xs">The link works for a few minutes only. Each view is recorded.</p>
        <Button asChild variant="outline" size="sm">
          <a href={link.data.url} target="_blank" rel="noopener noreferrer">
            <ExternalLinkIcon />
            Open in new tab
          </a>
        </Button>
      </div>
    </div>
  );
};

export const PermitCopyDialog = ({
  permitId,
  title,
  open,
  onOpenChange,
}: {
  permitId: string | null;
  /** e.g. "First permit · issued 10 Dec 2026" (never identity details). */
  title: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) => (
  <Dialog open={open && Boolean(permitId)} onOpenChange={onOpenChange}>
    <DialogContent className="sm:max-w-3xl">
      <DialogHeader>
        <DialogTitle>Permit copy</DialogTitle>
        <DialogDescription>{title}</DialogDescription>
      </DialogHeader>
      {open && permitId && <CopyViewer permitId={permitId} />}
    </DialogContent>
  </Dialog>
);
