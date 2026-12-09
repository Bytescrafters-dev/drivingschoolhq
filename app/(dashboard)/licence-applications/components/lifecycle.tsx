"use client";

import { useState } from "react";
import Link from "next/link";
import {
  CheckCircle2Icon,
  CircleDashedIcon,
  CircleHelpIcon,
  Loader2Icon,
  PlayIcon,
  RocketIcon,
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
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { FieldError, errorProps } from "@/components/common/field-error";
import { FormErrorAlert } from "@/components/common/form-feedback";
import {
  useActivateApplication,
  useHoldApplication,
  useResumeApplication,
} from "@/hooks/licence-applications/useApplicationMutations";
import { ApiError } from "@/lib/api/client";
import {
  getApiErrorCode,
  getApiErrorMessage,
  isGloballyHandledError,
} from "@/lib/api/error-messages";
import { missingAcknowledgementKeys, type ReadinessItem } from "@/lib/licence-applications";
import { customerDetail } from "@/shared/constants/pageUrls";
import type { Application } from "@/types/licence-application";

// ── Readiness ──────────────────────────────────────────────────────────────

const ReadinessIcon = ({ done }: { done: boolean | null }) =>
  done === true ? (
    <CheckCircle2Icon className="size-4 text-emerald-600 dark:text-emerald-400" aria-hidden />
  ) : done === false ? (
    <CircleDashedIcon className="size-4 text-amber-600 dark:text-amber-400" aria-hidden />
  ) : (
    <CircleHelpIcon className="text-muted-foreground size-4" aria-hidden />
  );

/** What activation needs, before the button (the backend checks again). */
export const ReadinessCard = ({
  application,
  items,
  blocked,
  acknowledgementsMissing,
  onShowGuidelines,
  onShowPayments,
  onActivate,
}: {
  application: Application;
  items: ReadinessItem[];
  blocked: boolean;
  acknowledgementsMissing: number | null;
  onShowGuidelines: () => void;
  /** Absent without finance access. */
  onShowPayments?: () => void;
  onActivate: () => void;
}) => {
  const line = (item: ReadinessItem) => {
    switch (item.key) {
      case "price":
        return {
          title: "Package price agreed",
          hint:
            item.done === false ? (
              <>
                Agree the price on the Package card
                {onShowPayments && (
                  <>
                    {" "}or in{" "}
                    <button type="button" className="underline underline-offset-4" onClick={onShowPayments}>
                      Payments
                    </button>
                  </>
                )}
                .
              </>
            ) : item.done === null ? (
              "Checked when you activate."
            ) : null,
        };
      case "photo":
        return {
          title: "Applicant photo",
          hint:
            item.done === false ? (
              <>
                Add a photo to{" "}
                <Link href={customerDetail(application.customer.id)} className="underline underline-offset-4">
                  the customer
                </Link>
                , then use Refresh from customer on the applicant card.
              </>
            ) : null,
        };
      case "guidelines":
        return {
          title: "Guidelines reviewed",
          hint:
            item.done === false ? (
              <>
                {acknowledgementsMissing} still to review in{" "}
                <button type="button" className="underline underline-offset-4" onClick={onShowGuidelines}>
                  Guidelines
                </button>
                .
              </>
            ) : item.done === null ? (
              "Checked when you activate."
            ) : null,
        };
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <RocketIcon className="size-4" aria-hidden />
          Ready to activate?
        </CardTitle>
        <CardDescription>
          Activation completes the school registration and locks the applicant details.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <ul className="grid gap-2">
          {items.map((item) => {
            const { title, hint } = line(item);
            return (
              <li key={item.key} className="flex items-start gap-2 text-sm">
                <span className="mt-0.5">
                  <ReadinessIcon done={item.done} />
                </span>
                <span className="grid gap-0.5">
                  <span className={item.done === false ? "font-medium" : undefined}>{title}</span>
                  {hint && <span className="text-muted-foreground text-xs">{hint}</span>}
                </span>
              </li>
            );
          })}
        </ul>
        <p className="text-muted-foreground text-xs">
          These don&apos;t block activation: results below a guideline, stages still to confirm with
          the DMT, and documents not collected yet.
        </p>
        <div>
          <Button onClick={onActivate} disabled={blocked}>
            <RocketIcon />
            Activate
          </Button>
        </div>
      </CardContent>
    </Card>
  );
};

// ── Activate ───────────────────────────────────────────────────────────────

export const ActivateDialog = ({
  application,
  open,
  onOpenChange,
  onMissingAcknowledgements,
}: {
  application: Application;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Called with `details.missing` keys: open the Guidelines tab. */
  onMissingAcknowledgements: (keys: Set<string>) => void;
}) => {
  const activate = useActivateApplication(application.id);
  const close = () => {
    activate.reset();
    onOpenChange(false);
  };

  const confirm = () =>
    activate.mutate(undefined, {
      onSuccess: () => {
        toast.success(`${application.applicationNumber} is active`);
        close();
      },
      onError: (e) => {
        const code = getApiErrorCode(e);
        if (isGloballyHandledError(e)) close();
        else if (code === "APPLICATION_ACKNOWLEDGEMENT_REQUIRED") {
          toast.warning(getApiErrorMessage(e));
          onMissingAcknowledgements(missingAcknowledgementKeys(e instanceof ApiError ? e.details : null));
          close();
        } else if (code === "INVALID_APPLICATION_TRANSITION" || code === "BRANCH_CLOSED") {
          toast.error(getApiErrorMessage(e));
          close();
        }
        // Price / photo: explained in the alert; the readiness card reloads.
      },
    });

  return (
    <AlertDialog open={open} onOpenChange={(o) => (o ? onOpenChange(true) : close())}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Activate {application.applicationNumber}?</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="grid gap-2">
              <p>
                This completes the school registration. The applicant details, existing licence and
                application type are locked for good.
              </p>
              <p>Classes, payments, the DMT date and stage confirmations can still change.</p>
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <FormErrorAlert error={activate.error} />
        <AlertDialogFooter>
          <AlertDialogCancel disabled={activate.isPending}>Not yet</AlertDialogCancel>
          <Button onClick={confirm} disabled={activate.isPending}>
            {activate.isPending && <Loader2Icon className="animate-spin" />}
            Activate
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};

// ── Hold / resume ──────────────────────────────────────────────────────────

const HoldForm = ({ application, onDone }: { application: Application; onDone: () => void }) => {
  const hold = useHoldApplication(application.id);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string>();

  const submit = () => {
    const value = reason.trim();
    if (!value) {
      setError("Give a reason");
      return;
    }
    setError(undefined);
    hold.mutate(value, {
      onSuccess: () => {
        toast.success(`${application.applicationNumber} is on hold`);
        onDone();
      },
      onError: (e) => {
        const code = getApiErrorCode(e);
        if (code === "REASON_REQUIRED" || code === "VALIDATION_FAILED") {
          setError(getApiErrorMessage(e) ?? undefined);
        } else if (isGloballyHandledError(e)) onDone();
        else if (code === "INVALID_APPLICATION_TRANSITION" || code === "BRANCH_CLOSED") {
          toast.error(getApiErrorMessage(e));
          onDone();
        }
      },
    });
  };

  return (
    <div className="grid gap-5">
      <div className="grid gap-2">
        <Label htmlFor="hold-reason">Reason</Label>
        <Textarea
          id="hold-reason"
          rows={2}
          maxLength={500}
          placeholder="e.g. Customer abroad until March"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          disabled={hold.isPending}
          {...errorProps("hold-reason-error", error)}
        />
        <FieldError id="hold-reason-error" message={error} />
      </div>
      <FormErrorAlert
        error={["REASON_REQUIRED", "VALIDATION_FAILED"].includes(getApiErrorCode(hold.error) ?? "") ? null : hold.error}
      />
      <DialogFooter>
        <Button variant="outline" onClick={onDone} disabled={hold.isPending}>
          Cancel
        </Button>
        <Button onClick={submit} disabled={hold.isPending}>
          {hold.isPending && <Loader2Icon className="animate-spin" />}
          Put on hold
        </Button>
      </DialogFooter>
    </div>
  );
};

export const HoldDialog = ({
  application,
  open,
  onOpenChange,
}: {
  application: Application;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="sm:max-w-md">
      <DialogHeader>
        <DialogTitle>Put {application.applicationNumber} on hold?</DialogTitle>
        <DialogDescription>
          Pauses the case. Payments can still be recorded, and you can resume it any time.
        </DialogDescription>
      </DialogHeader>
      {open && <HoldForm application={application} onDone={() => onOpenChange(false)} />}
    </DialogContent>
  </Dialog>
);

export const ResumeDialog = ({
  application,
  open,
  onOpenChange,
}: {
  application: Application;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) => {
  const resume = useResumeApplication(application.id);
  const close = () => {
    resume.reset();
    onOpenChange(false);
  };
  const confirm = () =>
    resume.mutate(undefined, {
      onSuccess: () => {
        toast.success(`${application.applicationNumber} resumed`);
        close();
      },
      onError: (e) => {
        const code = getApiErrorCode(e);
        if (isGloballyHandledError(e)) close();
        else if (code === "INVALID_APPLICATION_TRANSITION" || code === "BRANCH_CLOSED") {
          toast.error(getApiErrorMessage(e));
          close();
        }
      },
    });

  return (
    <AlertDialog open={open} onOpenChange={(o) => (o ? onOpenChange(true) : close())}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Resume {application.applicationNumber}?</AlertDialogTitle>
          <AlertDialogDescription>
            The case becomes active again and the hold reason is cleared.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <FormErrorAlert error={resume.error} />
        <AlertDialogFooter>
          <AlertDialogCancel disabled={resume.isPending}>Not now</AlertDialogCancel>
          <Button onClick={confirm} disabled={resume.isPending}>
            {resume.isPending ? <Loader2Icon className="animate-spin" /> : <PlayIcon />}
            Resume
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};
