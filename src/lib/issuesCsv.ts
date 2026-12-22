import { filterIssues, sortIssues } from "./issues";
import { PRIORITY_LABELS, STATUS_LABELS } from "./types";
import type { Issue, IssueFilters, SortMode } from "./types";

const FORMULA_PREFIX = /^[=+@\t\r]/;
const PLAIN_NUMBER = /^-?\d+(\.\d+)?$/;

/** RFC-4180 CSV cell escaping with spreadsheet formula neutralization. */
export function escapeCsvCell(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? "" : String(value);
  const needsNeutralize =
    FORMULA_PREFIX.test(raw) || (raw.startsWith("-") && !PLAIN_NUMBER.test(raw));
  const safe = needsNeutralize ? `'${raw}` : raw;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

/** Pure CSV serializer with UTF-8 BOM and CRLF line endings. */
export function issuesToCsv(issues: readonly Issue[]): string {
  const header = [
    "ID",
    "Title",
    "Status",
    "Priority",
    "Assignee",
    "Due",
    "Created",
    "Updated",
    "Description",
  ];
  const rows = issues.map((issue) => [
    escapeCsvCell(issue.id),
    escapeCsvCell(issue.title),
    escapeCsvCell(STATUS_LABELS[issue.status]),
    escapeCsvCell(PRIORITY_LABELS[issue.priority]),
    escapeCsvCell(issue.assignee ?? ""),
    escapeCsvCell(issue.dueOn ?? ""),
    escapeCsvCell(issue.createdAt),
    escapeCsvCell(issue.updatedAt),
    escapeCsvCell(issue.description),
  ]);
  return (
    "\uFEFF" + [header.map(escapeCsvCell).join(","), ...rows.map((r) => r.join(","))].join("\r\n")
  );
}

/** Filters and sorts issues using the app's exact pipeline, then serializes to CSV. */
export function exportFilteredIssuesToCsv(
  issues: readonly Issue[],
  filters: IssueFilters,
  sort: SortMode,
  now: Date = new Date(),
): string {
  const visible = sortIssues(filterIssues(issues, filters, now), sort);
  return issuesToCsv(visible);
}

export function issuesCsvFilename(now: Date = new Date()): string {
  const date = now.toISOString().slice(0, 10);
  return `issues-${date}.csv`;
}

export function downloadIssuesCsv(issues: readonly Issue[], now: Date = new Date()): string {
  const filename = issuesCsvFilename(now);
  const blob = new Blob([issuesToCsv(issues)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  return filename;
}
