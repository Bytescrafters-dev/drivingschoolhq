"use client";

import { useRef } from "react";

/**
 * One request id per payload: a retry of the same payload reuses it (the server
 * returns the earlier result), a changed payload gets a new one. `reset()` forces a new id.
 */
export const useRequestId = () => {
  const ref = useRef<{ key: string; id: string } | null>(null);
  const idFor = (payload: unknown) => {
    const key = JSON.stringify(payload);
    if (ref.current?.key !== key) ref.current = { key, id: crypto.randomUUID() };
    return ref.current.id;
  };
  idFor.reset = () => {
    ref.current = null;
  };
  return idFor;
};
