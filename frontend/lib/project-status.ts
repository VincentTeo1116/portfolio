/** A hidden project keeps its sort_order, so publishing it again needs no re-sorting. */
export const PROJECT_STATUSES = ["published", "hidden"] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

/** Anything other than "hidden" counts as published, including rows from before the status column existed. */
export function normalizeProjectStatus(value: unknown): ProjectStatus {
  return value === "hidden" ? "hidden" : "published";
}

/** Undefined when the form has no status (the column isn't there yet) or the value isn't one we know. */
export function statusFromForm(value: FormDataEntryValue | null): ProjectStatus | undefined {
  return typeof value === "string" && (PROJECT_STATUSES as readonly string[]).includes(value) ? (value as ProjectStatus) : undefined;
}

/** Hidden rows are skipped, never renumbered. */
export function publishedOnly<T extends { status?: unknown }>(rows: T[]): T[] {
  return rows.filter((row) => normalizeProjectStatus(row.status) === "published");
}
