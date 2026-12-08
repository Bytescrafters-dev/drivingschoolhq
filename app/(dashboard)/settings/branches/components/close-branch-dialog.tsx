"use client";

import { useRouter } from "next/navigation";
import { AlertCircleIcon, Loader2Icon } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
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
import { useActiveBranch } from "@/components/branches/active-branch-provider";
import { useCloseBranch } from "@/hooks/branches/useBranchMutations";
import {
  getApiErrorCode,
  getApiErrorMessage,
  isGloballyHandledError,
} from "@/lib/api/error-messages";
import {
  LICENCE_APPLICATIONS,
  VEHICLES,
  VEHICLE_LOANS,
} from "@/shared/constants/pageUrls";
import type { BranchListItem, CloseBranchResponse } from "@/types/branch";

type Props = {
  branch: BranchListItem | null;
  onOpenChange: (open: boolean) => void;
  onClosed: (result: CloseBranchResponse) => void;
};

const CloseBranchContent = ({
  branch,
  onOpenChange,
  onClosed,
}: Props & { branch: BranchListItem }) => {
  const close = useCloseBranch();
  const router = useRouter();
  const { branches: workable, setActiveBranch } = useActiveBranch();
  const hasVehicles = getApiErrorCode(close.error) === "BRANCH_HAS_VEHICLES";
  const isBorrowing =
    getApiErrorCode(close.error) === "BRANCH_HAS_VEHICLE_BOOKINGS";
  const hasApplications =
    getApiErrorCode(close.error) === "BRANCH_HAS_OPEN_APPLICATIONS";
  // Only offer the links for a branch the user can work in.
  const canOpenBranch = workable.some((b) => b.id === branch.id);

  // These lists show the active branch, so switch to this one first.
  const openForBranch = (href: string) => {
    setActiveBranch(branch.id);
    onOpenChange(false);
    router.push(href);
  };

  const onConfirm = () =>
    close.mutate(branch.id, {
      onSuccess: (result) => {
        onOpenChange(false);
        onClosed(result);
      },
      // Errors (incl. LAST_ACTIVE_BRANCH) stay inline; the dialog stays open.
    });

  const error =
    close.error && !isGloballyHandledError(close.error)
      ? getApiErrorMessage(close.error)
      : null;

  return (
    <>
      <AlertDialogHeader>
        <AlertDialogTitle>Close {branch.name}?</AlertDialogTitle>
        <AlertDialogDescription asChild>
          <div className="grid gap-2">
            <p>
              Its records are kept and it can be reopened later. Staff whose
              default is {branch.name} will move to another branch.
            </p>
            <p className="text-foreground font-medium">
              Staff who work only in {branch.name} will be signed out and
              can&apos;t sign in until it reopens or they get another branch.
            </p>
          </div>
        </AlertDialogDescription>
      </AlertDialogHeader>
      {error && (
        <Alert variant="destructive" role="alert">
          <AlertCircleIcon />
          <AlertTitle>
            {hasVehicles
              ? "This branch still has vehicles"
              : isBorrowing
                ? "This branch is borrowing vehicles"
                : hasApplications
                  ? "This branch has open licence applications"
                  : error}
          </AlertTitle>
          {hasVehicles && (
            <AlertDescription>
              <p>Transfer or retire this branch&apos;s vehicles first.</p>
              {canOpenBranch && (
                <Button
                  size="sm"
                  variant="outline"
                  className="mt-1"
                  onClick={() => openForBranch(VEHICLES)}
                >
                  View its vehicles
                </Button>
              )}
            </AlertDescription>
          )}
          {isBorrowing && (
            <AlertDescription>
              <p>Return or cancel the loans to this branch first.</p>
              {canOpenBranch && (
                <Button
                  size="sm"
                  variant="outline"
                  className="mt-1"
                  onClick={() => openForBranch(`${VEHICLE_LOANS}?direction=IN`)}
                >
                  View its loans
                </Button>
              )}
            </AlertDescription>
          )}
          {hasApplications && (
            <AlertDescription>
              <p>Cancel or abandon this branch&apos;s open licence applications first.</p>
              {canOpenBranch && (
                <Button
                  size="sm"
                  variant="outline"
                  className="mt-1"
                  onClick={() => openForBranch(`${LICENCE_APPLICATIONS}?status=OPEN`)}
                >
                  View its applications
                </Button>
              )}
            </AlertDescription>
          )}
        </Alert>
      )}
      <AlertDialogFooter>
        <AlertDialogCancel disabled={close.isPending}>Cancel</AlertDialogCancel>
        <Button
          variant="destructive"
          onClick={onConfirm}
          disabled={close.isPending}
        >
          {close.isPending && <Loader2Icon className="animate-spin" />}
          Close branch
        </Button>
      </AlertDialogFooter>
    </>
  );
};

export const CloseBranchDialog = ({
  branch,
  onOpenChange,
  onClosed,
}: Props) => (
  <AlertDialog open={Boolean(branch)} onOpenChange={onOpenChange}>
    <AlertDialogContent>
      {branch && (
        <CloseBranchContent
          key={branch.id}
          branch={branch}
          onOpenChange={onOpenChange}
          onClosed={onClosed}
        />
      )}
    </AlertDialogContent>
  </AlertDialog>
);
