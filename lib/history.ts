/** Changed fields of a history event, as field/before/after (for display). */
export const eventChanges = (
  previous: Record<string, unknown> | null,
  next: Record<string, unknown> | null,
): { field: string; before: unknown; after: unknown }[] => {
  const keys = [...new Set([...Object.keys(previous ?? {}), ...Object.keys(next ?? {})])];
  return keys
    .filter((k) => !previous || JSON.stringify(previous[k] ?? null) !== JSON.stringify(next?.[k] ?? null))
    .map((k) => ({ field: k, before: previous?.[k] ?? null, after: next?.[k] ?? null }));
};
