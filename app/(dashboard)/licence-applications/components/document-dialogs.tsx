"use client";

import { useState } from "react";
import { Loader2Icon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { FieldError, errorProps } from "@/components/common/field-error";
import { FormErrorAlert } from "@/components/common/form-feedback";
import {
  useAddExtraDocument,
  useArchiveDocument,
  useSetDocumentCollection,
} from "@/hooks/licence-applications/useApplicationMutations";
import {
  getApiErrorCode,
  getApiErrorMessage,
  isGloballyHandledError,
} from "@/lib/api/error-messages";
import { formatDateTime } from "@/lib/dates";
import { DOCUMENT_HISTORY_LABELS, collectionInput } from "@/lib/licence-applications";
import type { ApplicationDocument } from "@/types/licence-application";

// The item or application changed underneath: close (the checklist reloads).
const CLOSING_CODES = new Set([
  "DOCUMENT_REMOVED",
  "APPLICATION_DOCUMENT_NOT_FOUND",
  "DOCUMENT_NOT_REMOVABLE",
  "INVALID_APPLICATION_TRANSITION",
  "APPLICATION_NOT_FOUND",
  "BRANCH_CLOSED",
]);
const FIELD_CODES = new Set(["REASON_REQUIRED", "VALIDATION_FAILED"]);

/** Field error → `onField`; stale/global errors close; the rest stay in the alert. */
const handleError = (error: unknown, onField: (message?: string) => void, onDone: () => void) => {
  const code = getApiErrorCode(error) ?? "";
  if (FIELD_CODES.has(code)) onField(getApiErrorMessage(error) ?? undefined);
  else if (isGloballyHandledError(error)) onDone();
  else if (CLOSING_CODES.has(code)) {
    toast.error(getApiErrorMessage(error));
    onDone();
  }
};
const alertError = (error: unknown) => (FIELD_CODES.has(getApiErrorCode(error) ?? "") ? null : error);

// ── Mark collected / not collected ─────────────────────────────────────────

const CollectionForm = ({
  applicationId,
  document,
  collect,
  onDone,
}: {
  applicationId: string;
  document: ApplicationDocument;
  /** true = mark collected (note optional); false = un-mark (reason required). */
  collect: boolean;
  onDone: () => void;
}) => {
  const mutation = useSetDocumentCollection(applicationId);
  const [text, setText] = useState("");
  const [error, setError] = useState<string>();
  const max = collect ? 500 : 1000;

  const submit = () => {
    const input = collectionInput(collect, text);
    if (!input) {
      setError("Give a reason");
      return;
    }
    setError(undefined);
    mutation.mutate(
      { documentId: document.id, ...input },
      {
        onSuccess: () => {
          toast.success(`${document.label}: ${collect ? "collected" : "marked not collected"}`);
          onDone();
        },
        onError: (e) => handleError(e, setError, onDone),
      },
    );
  };

  return (
    <div className="grid gap-5">
      <div className="grid gap-2">
        <Label htmlFor="collection-text">{collect ? "Note (optional)" : "Reason"}</Label>
        <Textarea
          id="collection-text"
          rows={2}
          maxLength={max}
          autoFocus
          placeholder={collect ? "e.g. Original NIC sighted" : "e.g. Marked on the wrong application"}
          value={text}
          onChange={(e) => setText(e.target.value)}
          disabled={mutation.isPending}
          {...errorProps("collection-text-error", error)}
        />
        <FieldError id="collection-text-error" message={error} />
      </div>
      <FormErrorAlert error={alertError(mutation.error)} />
      <DialogFooter>
        <Button variant="outline" onClick={onDone} disabled={mutation.isPending}>
          Cancel
        </Button>
        <Button onClick={submit} disabled={mutation.isPending} variant={collect ? "default" : "destructive"}>
          {mutation.isPending && <Loader2Icon className="animate-spin" />}
          {collect ? "Mark collected" : "Mark not collected"}
        </Button>
      </DialogFooter>
    </div>
  );
};

export const CollectionDialog = ({
  applicationId,
  target,
  onOpenChange,
}: {
  applicationId: string;
  /** Null while closed. */
  target: { document: ApplicationDocument; collect: boolean } | null;
  onOpenChange: (open: boolean) => void;
}) => (
  <Dialog open={Boolean(target)} onOpenChange={onOpenChange}>
    <DialogContent className="sm:max-w-md">
      <DialogHeader>
        <DialogTitle>
          {target?.collect ? "Mark collected" : "Mark not collected"}: {target?.document.label}
        </DialogTitle>
        <DialogDescription>
          {target?.collect
            ? "You're recorded as the person who collected it. Keep the paper as usual; a scan is optional."
            : "The collection stays in the history. To correct a note, mark it not collected, then collected again."}
        </DialogDescription>
      </DialogHeader>
      {target && (
        <CollectionForm
          key={`${target.document.id}-${target.collect}`}
          applicationId={applicationId}
          document={target.document}
          collect={target.collect}
          onDone={() => onOpenChange(false)}
        />
      )}
    </DialogContent>
  </Dialog>
);

// ── Add an extra item ──────────────────────────────────────────────────────

const AddForm = ({ applicationId, onDone }: { applicationId: string; onDone: () => void }) => {
  const add = useAddExtraDocument(applicationId);
  const [label, setLabel] = useState("");
  const [instructions, setInstructions] = useState("");
  const [error, setError] = useState<string>();

  const submit = () => {
    const name = label.trim();
    if (!name) {
      setError("Enter the document name");
      return;
    }
    setError(undefined);
    const notes = instructions.trim();
    add.mutate(
      { label: name, ...(notes ? { instructions: notes } : {}) },
      {
        onSuccess: () => {
          toast.success(`${name} added to the checklist`);
          onDone();
        },
        onError: (e) => handleError(e, setError, onDone),
      },
    );
  };

  return (
    <div className="grid gap-5">
      <div className="grid gap-2">
        <Label htmlFor="extra-label">Document</Label>
        <Input
          id="extra-label"
          maxLength={200}
          autoFocus
          placeholder="e.g. Police report"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          disabled={add.isPending}
          {...errorProps("extra-label-error", error)}
        />
        <FieldError id="extra-label-error" message={error} />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="extra-instructions">Instructions (optional)</Label>
        <Textarea
          id="extra-instructions"
          rows={3}
          maxLength={2000}
          placeholder="e.g. For the lost licence"
          value={instructions}
          onChange={(e) => setInstructions(e.target.value)}
          disabled={add.isPending}
        />
      </div>
      <FormErrorAlert error={alertError(add.error)} />
      <DialogFooter>
        <Button variant="outline" onClick={onDone} disabled={add.isPending}>
          Cancel
        </Button>
        <Button onClick={submit} disabled={add.isPending}>
          {add.isPending && <Loader2Icon className="animate-spin" />}
          Add document
        </Button>
      </DialogFooter>
    </div>
  );
};

export const AddDocumentDialog = ({
  applicationId,
  open,
  onOpenChange,
}: {
  applicationId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="sm:max-w-md">
      <DialogHeader>
        <DialogTitle>Add a document</DialogTitle>
        <DialogDescription>
          An extra, optional item for this application only. It can be removed later with a reason.
        </DialogDescription>
      </DialogHeader>
      {open && <AddForm applicationId={applicationId} onDone={() => onOpenChange(false)} />}
    </DialogContent>
  </Dialog>
);

// ── Remove an extra item ───────────────────────────────────────────────────

const RemoveForm = ({
  applicationId,
  document,
  onDone,
}: {
  applicationId: string;
  document: ApplicationDocument;
  onDone: () => void;
}) => {
  const archive = useArchiveDocument(applicationId);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string>();

  const submit = () => {
    const value = reason.trim();
    if (!value) {
      setError("Give a reason");
      return;
    }
    setError(undefined);
    archive.mutate(
      { documentId: document.id, reason: value },
      {
        onSuccess: () => {
          toast.success(`${document.label} removed`);
          onDone();
        },
        onError: (e) => handleError(e, setError, onDone),
      },
    );
  };

  return (
    <div className="grid gap-5">
      <div className="grid gap-2">
        <Label htmlFor="remove-doc-reason">Reason</Label>
        <Textarea
          id="remove-doc-reason"
          rows={2}
          maxLength={1000}
          autoFocus
          placeholder="e.g. Not needed after all"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          disabled={archive.isPending}
          {...errorProps("remove-doc-reason-error", error)}
        />
        <FieldError id="remove-doc-reason-error" message={error} />
      </div>
      <FormErrorAlert error={alertError(archive.error)} />
      <DialogFooter>
        <Button variant="outline" onClick={onDone} disabled={archive.isPending}>
          Keep it
        </Button>
        <Button variant="destructive" onClick={submit} disabled={archive.isPending}>
          {archive.isPending && <Loader2Icon className="animate-spin" />}
          Remove
        </Button>
      </DialogFooter>
    </div>
  );
};

export const RemoveDocumentDialog = ({
  applicationId,
  document,
  onOpenChange,
}: {
  applicationId: string;
  document: ApplicationDocument | null;
  onOpenChange: (open: boolean) => void;
}) => (
  <Dialog open={Boolean(document)} onOpenChange={onOpenChange}>
    <DialogContent className="sm:max-w-md">
      <DialogHeader>
        <DialogTitle>Remove {document?.label}?</DialogTitle>
        <DialogDescription>
          It moves to &ldquo;Removed&rdquo;, keeping its history and any scan.
        </DialogDescription>
      </DialogHeader>
      {document && (
        <RemoveForm
          key={document.id}
          applicationId={applicationId}
          document={document}
          onDone={() => onOpenChange(false)}
        />
      )}
    </DialogContent>
  </Dialog>
);

// ── History ────────────────────────────────────────────────────────────────

export const DocumentHistorySheet = ({
  document,
  onOpenChange,
}: {
  document: ApplicationDocument | null;
  onOpenChange: (open: boolean) => void;
}) => {
  // Newest first (the backend's order isn't specified).
  const entries = [...(document?.history ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return (
    <Sheet open={Boolean(document)} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>{document?.label}</SheetTitle>
          <SheetDescription>Every change to this document, newest first.</SheetDescription>
        </SheetHeader>
        <div className="px-4 pb-6">
          {entries.length === 0 ? (
            <p className="text-muted-foreground text-sm">No changes yet.</p>
          ) : (
            <ol className="grid gap-3 border-l pl-4">
              {entries.map((h) => (
                <li key={h.id} className="grid gap-0.5 text-sm">
                  <span className="font-medium">{DOCUMENT_HISTORY_LABELS[h.kind] ?? h.kind}</span>
                  {h.notes && <span className="text-xs wrap-break-word">{h.notes}</span>}
                  <span className="text-muted-foreground text-xs">
                    {formatDateTime(h.createdAt)} · {h.actor.fullName}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
};
