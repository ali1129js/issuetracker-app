import { EMPTY_FILTERS } from "./types";
import type { AssigneeFilter, Issue, IssueFilters } from "./types";

/** Return a fresh copy of the default (unfiltered) IssueFilters state. */
export function defaultFilters(): IssueFilters {
  return { ...EMPTY_FILTERS };
}

/** Count how many filter criteria are currently active (0 to 5). */
export function countActiveFilters(filters: IssueFilters): number {
  let count = 0;
  if (filters.query.trim().length > 0) count += 1;
  if (filters.status !== "all") count += 1;
  if (filters.priority !== "all") count += 1;
  if ((filters.due ?? "all") !== "all") count += 1;
  if (filters.assignee && filters.assignee.kind !== "all") count += 1;
  return count;
}

/** Distinct assignees across all stored issues, A to Z. */
export function listAssignees(issues: readonly Issue[]): string[] {
  const names = new Set<string>();
  for (const issue of issues) {
    const name = (issue.assignee ?? "").trim();
    if (name) names.add(name);
  }
  return [...names].sort(
    (a, b) =>
      a.localeCompare(b, undefined, { sensitivity: "accent" }) || (a < b ? -1 : a > b ? 1 : 0),
  );
}

export function withAssigneeFilter(filters: IssueFilters, assignee: AssigneeFilter): IssueFilters {
  const next = { ...filters };
  if (assignee.kind === "all") delete next.assignee;
  else next.assignee = assignee;
  return next;
}

/** Falls back to All when no stored issue belongs to the chosen person any more. */
export function resolveAssigneeFilter(
  filters: IssueFilters,
  issues: readonly Issue[],
): IssueFilters {
  const selected = filters.assignee;
  if (selected?.kind !== "person") return filters;
  if (issues.some((issue) => (issue.assignee ?? "").trim() === selected.name)) return filters;
  return withAssigneeFilter(filters, { kind: "all" });
}

export function matchesAssignee(issue: Issue, filter: AssigneeFilter | undefined): boolean {
  if (!filter || filter.kind === "all") return true;
  const name = (issue.assignee ?? "").trim();
  if (filter.kind === "unassigned") return name === "";
  return name === filter.name;
}
