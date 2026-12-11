"use client";

import { useRef } from "react";
import { FileTextIcon, PaperclipIcon, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DOCUMENT_FILE_ACCEPT, documentContentType, documentFileIssue, formatFileSize } from "@/lib/licence-applications";
import type { PickedCopy } from "@/hooks/learner-permits/usePermitMutations";

/** Pick a PDF/JPEG/PNG copy (uploaded on save). `onChange(null)` removes it. */
export const CopyPicker = ({
  copy,
  error,
  disabled,
  label = "Attach the permit copy (optional)",
  onChange,
  onError,
}: {
  copy: PickedCopy | null;
  error: string | null;
  disabled: boolean;
  label?: string;
  onChange: (copy: PickedCopy | null) => void;
  onError: (message: string | null) => void;
}) => {
  const input = useRef<HTMLInputElement>(null);
  const pick = (file: File | undefined) => {
    if (input.current) input.current.value = "";
    if (!file) return;
    const contentType = documentContentType(file);
    const issue = documentFileIssue(file) ?? (contentType ? null : "Choose a PDF, JPEG or PNG file.");
    onError(issue);
    if (!issue && contentType) onChange({ file, contentType });
  };
  return (
    <div className="grid gap-1.5">
      <input
        ref={input}
        type="file"
        accept={DOCUMENT_FILE_ACCEPT}
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => pick(e.target.files?.[0])}
      />
      {copy ? (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <FileTextIcon className="size-4" aria-hidden />
          <span className="max-w-56 truncate font-medium" title={copy.file.name}>
            {copy.file.name}
          </span>
          <span className="text-muted-foreground">{formatFileSize(copy.file.size)}</span>
          <Button type="button" variant="ghost" size="sm" onClick={() => onChange(null)} disabled={disabled}>
            <XIcon />
            Remove
          </Button>
        </div>
      ) : (
        <div>
          <Button type="button" variant="outline" size="sm" onClick={() => input.current?.click()} disabled={disabled}>
            <PaperclipIcon />
            {label}
          </Button>
        </div>
      )}
      <p className="text-muted-foreground text-xs">PDF, JPEG or PNG up to 10 MB.</p>
      {error && (
        <p role="alert" className="text-destructive text-xs">
          {error}
        </p>
      )}
    </div>
  );
};
