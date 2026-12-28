"use client";

import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { setApplicationLabel } from "@/lib/api/licence-applications";
import { getApiErrorCode, getApiErrorMessage, isGloballyHandledError } from "@/lib/api/error-messages";
import { withLabel } from "@/lib/licence-applications";
import { queryKeys } from "@/shared/constants/query-keys";
import type { ApplicationColorLabel, ApplicationResponse } from "@/types/licence-application";

/**
 * Optimistic colour labels for one application. Clicks show at once and are sent one at a time
 * (a queue), so a late reply never overwrites a newer click. When the queue drains, the server's
 * set (which may include another user's change) replaces the local one; a failed colour is put
 * back. Then the detail cache is updated and the lists / customer history refetched.
 */
export const useApplicationLabels = (applicationId: string, serverLabels: ApplicationColorLabel[], customerId: string) => {
  const queryClient = useQueryClient();
  const [labels, setLabels] = useState(serverLabels);
  const [pending, setPending] = useState(0);
  const [closedBranch, setClosedBranch] = useState(false);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const inFlight = useRef(0);
  // The latest server set while the queue runs (null once a later request failed).
  const latest = useRef<ApplicationColorLabel[] | null>(null);

  // Follow refetched data, unless clicks are still on their way.
  const serverKey = serverLabels.join(",");
  const [seen, setSeen] = useState(serverKey);
  if (serverKey !== seen) {
    setSeen(serverKey);
    if (pending === 0) setLabels(serverLabels);
  }

  const settle = (result: ApplicationColorLabel[]) => {
    setLabels(result);
    queryClient.setQueryData<ApplicationResponse>(queryKeys.applications.detail(applicationId), (old) =>
      old ? { ...old, application: { ...old.application, labels: result } } : old,
    );
    void queryClient.invalidateQueries({ queryKey: ["applications", "list"] });
    void queryClient.invalidateQueries({ queryKey: queryKeys.applications.customer(customerId) });
  };

  const toggle = (color: ApplicationColorLabel, selected: boolean) => {
    setLabels((current) => withLabel(current, color, selected));
    inFlight.current += 1;
    setPending(inFlight.current);
    queue.current = queue.current.then(async () => {
      try {
        latest.current = (await setApplicationLabel(applicationId, color, selected)).labels;
      } catch (error) {
        latest.current = null;
        setLabels((current) => withLabel(current, color, !selected));
        const code = getApiErrorCode(error);
        if (code === "BRANCH_CLOSED") setClosedBranch(true);
        if (code === "APPLICATION_NOT_FOUND") {
          void queryClient.invalidateQueries({ queryKey: queryKeys.applications.detail(applicationId) });
        }
        if (!isGloballyHandledError(error)) toast.error(getApiErrorMessage(error) ?? "Couldn't change the label.");
      } finally {
        inFlight.current -= 1;
        setPending(inFlight.current);
        if (inFlight.current === 0) {
          if (latest.current) settle(latest.current);
          // The last request failed: reload what the server has.
          else void queryClient.invalidateQueries({ queryKey: queryKeys.applications.detail(applicationId) });
        }
      }
    });
  };

  return { labels, toggle, pending: pending > 0, closedBranch };
};
