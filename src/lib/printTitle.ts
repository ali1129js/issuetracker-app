import { DUE_FILTER_LABELS, PRIORITY_LABELS, STATUS_LABELS, type IssueFilters } from "./types";

export function buildPrintTitle(filters: IssueFilters): string {
  const parts: string[] = [];

  if (filters.status !== "all") {
    parts.push(STATUS_LABELS[filters.status]);
  }
  if (filters.priority !== "all") {
    parts.push(PRIORITY_LABELS[filters.priority]);
  }
  const due = filters.due ?? "all";
  if (due !== "all") {
    parts.push(DUE_FILTER_LABELS[due]);
  }
  if (filters.assignee?.kind === "person") {
    parts.push(filters.assignee.name);
  } else if (filters.assignee?.kind === "unassigned") {
    parts.push("Unassigned");
  }
  const query = filters.query.trim();
  if (query) {
    parts.push(`"${query}"`);
  }

  return parts.length > 0 ? `Issue Tracker — ${parts.join(" · ")}` : "Issue Tracker";
}
