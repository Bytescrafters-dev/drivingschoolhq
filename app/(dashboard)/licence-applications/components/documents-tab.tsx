"use client";

import { useState } from "react";
import {
  ChevronDownIcon,
  FilePlus2Icon,
  HistoryIcon,
  Trash2Icon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { useApplicationDocuments } from "@/hooks/licence-applications/useLicenceApplications";
import { formatDateTime } from "@/lib/dates";
import { documentProgressText } from "@/lib/licence-applications";
import type { ApplicationDocument, DocumentProgress } from "@/types/licence-application";
import {
  AddDocumentDialog,
  CollectionDialog,
  DocumentHistorySheet,
  RemoveDocumentDialog,
} from "./document-dialogs";
import { DocumentScan } from "./document-scans";

const ProgressCard = ({ progress }: { progress: DocumentProgress }) => {
  const pct = progress.required === 0 ? 100 : Math.round((progress.requiredCollected / progress.required) * 100);
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-sm font-medium">{documentProgressText(progress)}</p>
        <p className="text-muted-foreground text-xs">
          {progress.optional > 0 && `Optional: ${progress.optionalCollected} of ${progress.optional} · `}
          Scans attached: {progress.withFile}
        </p>
      </div>
      {progress.required > 0 && (
        <div
          role="progressbar"
          aria-label="Required documents collected"
          aria-valuemin={0}
          aria-valuemax={progress.required}
          aria-valuenow={progress.requiredCollected}
          className="bg-muted h-2 overflow-hidden rounded-full"
        >
          <div
            className="h-full rounded-full bg-emerald-500 transition-[width]"
            style={{ width: `${pct}%` }}
          />
        </div>
      )}
      <p className="text-muted-foreground text-xs">
        Documents never block activation. &ldquo;Required&rdquo; means the school should collect it.
      </p>
    </div>
  );
};

const DocumentRow = ({
  applicationId,
  document,
  canEdit,
  canViewScans,
  onCollect,
  onHistory,
  onRemove,
}: {
  applicationId: string;
  document: ApplicationDocument;
  canEdit: boolean;
  /** APPLICATIONS_MANAGE: scan names and viewing. */
  canViewScans: boolean;
  onCollect: (document: ApplicationDocument, collect: boolean) => void;
  onHistory: (document: ApplicationDocument) => void;
  /** Extra items only. */
  onRemove?: (document: ApplicationDocument) => void;
}) => {
  const switchId = `doc-collected-${document.id}`;
  const removed = Boolean(document.removed);
  return (
    <li className="grid gap-2 border-b py-3 last:border-b-0">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid min-w-0 gap-1">
          <span className="flex flex-wrap items-center gap-2 font-medium">
            {document.label}
            {document.isRequired ? (
              <Badge variant="outline">Required</Badge>
            ) : (
              <Badge variant="secondary">Optional</Badge>
            )}
            {document.source === "EXTRA" && <Badge variant="secondary">Extra</Badge>}
          </span>
          {document.instructions && (
            <p className="text-muted-foreground text-xs wrap-break-word">{document.instructions}</p>
          )}
          <span className="text-xs">
            {document.collected ? (
              <span className="text-emerald-700 dark:text-emerald-400">
                Collected {formatDateTime(document.collected.at)} by {document.collected.by.fullName}
                {document.collected.notes && (
                  <span className="text-muted-foreground"> · {document.collected.notes}</span>
                )}
              </span>
            ) : (
              <span className="text-muted-foreground">Not collected</span>
            )}
          </span>
          <DocumentScan
            applicationId={applicationId}
            document={document}
            canView={canViewScans}
            canEdit={canEdit && !removed}
          />
          {document.removed && (
            <span className="text-muted-foreground text-xs">
              Removed {formatDateTime(document.removed.at)} by {document.removed.by.fullName} ·{" "}
              {document.removed.reason}
            </span>
          )}
          {document.addedBy && !removed && (
            <span className="text-muted-foreground text-xs">Added by {document.addedBy.fullName}</span>
          )}
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {canEdit && !removed && (
            <div className="flex items-center gap-2">
              <Switch
                id={switchId}
                checked={Boolean(document.collected)}
                onCheckedChange={(on) => onCollect(document, on)}
              />
              <Label htmlFor={switchId} className="text-sm font-normal">
                Collected
              </Label>
            </div>
          )}
          <Button variant="ghost" size="sm" onClick={() => onHistory(document)}>
            <HistoryIcon />
            History ({document.history.length})
          </Button>
          {onRemove && (
            <Button
              variant="ghost"
              size="sm"
              className="text-destructive"
              onClick={() => onRemove(document)}
              aria-label={`Remove ${document.label}`}
            >
              <Trash2Icon />
              Remove
            </Button>
          )}
        </div>
      </div>
    </li>
  );
};

/** The application's document checklist. */
export const DocumentsTab = ({
  applicationId,
  canEdit,
  canViewScans,
}: {
  applicationId: string;
  /** canWrite(APPLICATIONS_MANAGE) and the application is open. */
  canEdit: boolean;
  /** APPLICATIONS_MANAGE (identity documents are sensitive). */
  canViewScans: boolean;
}) => {
  const query = useApplicationDocuments(applicationId);
  const [collectTarget, setCollectTarget] = useState<{ document: ApplicationDocument; collect: boolean } | null>(
    null,
  );
  const [historyOf, setHistoryOf] = useState<ApplicationDocument | null>(null);
  const [removing, setRemoving] = useState<ApplicationDocument | null>(null);
  const [adding, setAdding] = useState(false);

  if (query.isPending) {
    return (
      <div className="grid gap-3" aria-busy="true">
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-64 w-full" />
        <span className="sr-only">Loading documents</span>
      </div>
    );
  }
  if (query.isError) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed p-10 text-center">
        <p className="font-medium">Couldn&apos;t load the documents</p>
        <Button variant="outline" onClick={() => query.refetch()} disabled={query.isFetching}>
          Retry
        </Button>
      </div>
    );
  }

  const { progress, items, removed } = query.data;
  // History opens from the latest data (after a change the list refreshes).
  const historyDoc = historyOf
    ? ([...items, ...removed].find((d) => d.id === historyOf.id) ?? historyOf)
    : null;

  return (
    <div className="grid gap-6">
      <Card>
        <CardHeader>
          <CardTitle>Documents</CardTitle>
          <CardDescription>
            Mark what you&apos;ve collected. Schools keep the paper; a scan is optional.
          </CardDescription>
          {canEdit && (
            <CardAction>
              <Button size="sm" variant="outline" onClick={() => setAdding(true)}>
                <FilePlus2Icon />
                Add document
              </Button>
            </CardAction>
          )}
        </CardHeader>
        <CardContent className="grid gap-4">
          <ProgressCard progress={progress} />
          {items.length === 0 ? (
            <p className="text-muted-foreground rounded-lg border border-dashed p-8 text-center text-sm">
              This application has no document checklist.
            </p>
          ) : (
            <ul>
              {items.map((d) => (
                <DocumentRow
                  key={d.id}
                  applicationId={applicationId}
                  document={d}
                  canEdit={canEdit}
                  canViewScans={canViewScans}
                  onCollect={(document, collect) => setCollectTarget({ document, collect })}
                  onHistory={setHistoryOf}
                  onRemove={canEdit && d.source === "EXTRA" ? setRemoving : undefined}
                />
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {removed.length > 0 && (
        <Collapsible>
          <CollapsibleTrigger className="text-muted-foreground hover:text-foreground group flex items-center gap-1 text-sm">
            Removed ({removed.length})
            <ChevronDownIcon className="size-4 transition-transform group-data-[state=open]:rotate-180" aria-hidden />
          </CollapsibleTrigger>
          <CollapsibleContent>
            <Card className="mt-2">
              <CardContent>
                <ul>
                  {removed.map((d) => (
                    <DocumentRow
                      key={d.id}
                      applicationId={applicationId}
                      document={d}
                      canEdit={false}
                      canViewScans={canViewScans}
                      onCollect={() => undefined}
                      onHistory={setHistoryOf}
                    />
                  ))}
                </ul>
              </CardContent>
            </Card>
          </CollapsibleContent>
        </Collapsible>
      )}

      <CollectionDialog
        applicationId={applicationId}
        target={canEdit ? collectTarget : null}
        onOpenChange={(o) => !o && setCollectTarget(null)}
      />
      <AddDocumentDialog applicationId={applicationId} open={canEdit && adding} onOpenChange={setAdding} />
      <RemoveDocumentDialog
        applicationId={applicationId}
        document={canEdit ? removing : null}
        onOpenChange={(o) => !o && setRemoving(null)}
      />
      <DocumentHistorySheet document={historyDoc} onOpenChange={(o) => !o && setHistoryOf(null)} />
    </div>
  );
};
