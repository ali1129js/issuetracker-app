import { DUE_FILTERS, EMPTY_FILTERS, PRIORITIES, STATUSES } from "./types";
import type { DueFilter, IssueFilters, Priority, Status } from "./types";

function isStatus(value: string): value is Status {
  return (STATUSES as readonly string[]).includes(value);
}

function isPriority(value: string): value is Priority {
  return (PRIORITIES as readonly string[]).includes(value);
}

function isDueFilter(value: string): value is DueFilter {
  return (DUE_FILTERS as readonly string[]).includes(value);
}

/** Parse ?q=&status=&priority=&assignee=&due= into IssueFilters, ignoring invalid values. */
export function parseFiltersFromSearch(search: string): IssueFilters {
  const params = new URLSearchParams(search);
  const rawQuery = params.get("q");
  const rawStatus = params.get("status");
  const rawPriority = params.get("priority");
  const rawDue = params.get("due");

  const filters: IssueFilters = {
    ...EMPTY_FILTERS,
    query: rawQuery ?? "",
    status: rawStatus && isStatus(rawStatus) ? rawStatus : "all",
    priority: rawPriority && isPriority(rawPriority) ? rawPriority : "all",
    due: rawDue && isDueFilter(rawDue) ? rawDue : "all",
  };
  const assignee = params.get("assignee")?.trim();
  if (assignee) filters.assignee = { kind: "person", name: assignee };
  else if (params.get("unassigned") === "1") filters.assignee = { kind: "unassigned" };
  return filters;
}

/** Serialize active filters to a query string ("" when all are default). */
export function serializeFiltersToSearch(filters: IssueFilters): string {
  const params = new URLSearchParams();
  if (filters.query) params.set("q", filters.query);
  if (filters.status !== "all") params.set("status", filters.status);
  if (filters.priority !== "all") params.set("priority", filters.priority);
  if (filters.assignee?.kind === "person") params.set("assignee", filters.assignee.name);
  else if (filters.assignee?.kind === "unassigned") params.set("unassigned", "1");
  if (filters.due && filters.due !== "all") params.set("due", filters.due);
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}

/** Sync filters to the current URL without pushing a new browser history entry. */
export function syncFiltersToUrl(filters: IssueFilters): void {
  if (typeof window === "undefined") return;
  const nextSearch = serializeFiltersToSearch(filters);
  if (nextSearch === window.location.search) return;
  const nextUrl = `${window.location.pathname}${nextSearch}${window.location.hash}`;
  window.history.replaceState(null, "", nextUrl);
}
