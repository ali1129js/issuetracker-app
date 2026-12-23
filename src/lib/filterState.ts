import { EMPTY_FILTERS } from "./types";
import type { IssueFilters } from "./types";

/** Return a fresh copy of the default (unfiltered) IssueFilters state. */
export function defaultFilters(): IssueFilters {
  return { ...EMPTY_FILTERS };
}

/** Count how many filter criteria are currently active (0 to 4). */
export function countActiveFilters(filters: IssueFilters): number {
  let count = 0;
  if (filters.query.trim().length > 0) count += 1;
  if (filters.status !== "all") count += 1;
  if (filters.priority !== "all") count += 1;
  if ((filters.due ?? "all") !== "all") count += 1;
  return count;
}
