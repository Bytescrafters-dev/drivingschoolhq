import { useCallback } from "react";
import { useMe } from "@/hooks/my-profile/useProfile";

/**
 * True while the school is SUSPENDED: reads work, changes are blocked
 * (`403 TENANT_SUSPENDED`). Access can change mid-session; the global error
 * handler refetches `me` when the backend starts refusing.
 */
export const useReadOnly = (): boolean =>
  useMe().data?.tenant.accessStatus === "SUSPENDED";

// Per-item action flags the backend sends on vehicles, bookings, instructors
// and staff. While suspended none of those actions can succeed.
const ACTION_FLAGS = [
  "canOperate",
  "canManage",
  "canCreate",
  "canEdit",
  "canChangeStatus",
  "canRecordTrainingCertificate",
  "canVoidTrainingCertificate",
] as const;

/** A copy of `item` with every action flag it has set to false. */
export const withoutActions = <T extends object>(item: T): T => {
  const copy = { ...item } as Record<string, unknown>;
  for (const flag of ACTION_FLAGS) {
    if (flag in copy) copy[flag] = false;
  }
  return copy as T;
};

export type ActionMask = <T extends object>(item: T) => T;

const keepActions: ActionMask = (item) => item;

/**
 * A stable `select` for queries returning items with action flags: while
 * read-only, the flags are switched off so every action UI hides itself.
 * `map` applies `mask` to the query's data shape (one item, a list, a page)
 * and may reshape it. Pass a module-level `map` so the select stays stable.
 */
export const useReadOnlySelect = <TData, TResult = TData>(
  map: (data: TData, mask: ActionMask) => TResult,
) => {
  const readOnly = useReadOnly();
  return useCallback(
    (data: TData) => map(data, readOnly ? withoutActions : keepActions),
    [map, readOnly],
  );
};
