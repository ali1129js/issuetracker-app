import { formatCreatedAt } from "./format";
import { PRIORITY_LABELS, STATUS_LABELS } from "./types";
import type { Issue } from "./types";

/** Escapes characters that would break a Markdown table cell. */
export function escapeMarkdownCell(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
}

function escapeMarkdownText(value: string): string {
  return value
    .split(/[\r\n]+/)
    .join(" ")
    .replace(/./g, (ch) =>
      ch.charCodeAt(0) === 92 || "*_[]<>#!".includes(ch) ? String.fromCharCode(92) + ch : ch,
    )
    .replaceAll(String.fromCharCode(96), String.fromCharCode(92, 96));
}

/** Pure formatter: filtered & sorted issues as a Markdown table. */
export function issuesToMarkdown(issues: readonly Issue[]): string {
  const lines: string[] = [`# Issues (${issues.length})`, ""];
  if (issues.length === 0) {
    lines.push("No issues match the current filters.");
    return `${lines.join("\n")}\n`;
  }
  lines.push(
    "| Title | Status | Priority | Assignee | Due | Created |",
    "| --- | --- | --- | --- | --- | --- |",
  );
  for (const issue of issues) {
    const title = escapeMarkdownCell(issue.title);
    const status = escapeMarkdownCell(STATUS_LABELS[issue.status]);
    const priority = escapeMarkdownCell(PRIORITY_LABELS[issue.priority]);
    const assignee = issue.assignee?.trim() ? escapeMarkdownCell(issue.assignee.trim()) : "—";
    const due = issue.dueOn?.trim() ? escapeMarkdownCell(issue.dueOn.trim()) : "—";
    const created = escapeMarkdownCell(formatCreatedAt(issue.createdAt));
    lines.push(`| ${title} | ${status} | ${priority} | ${assignee} | ${due} | ${created} |`);
  }
  const withChecklist = issues.filter((issue) => (issue.checklist ?? []).length > 0);
  if (withChecklist.length > 0) {
    lines.push("", "## Checklists");
    for (const issue of withChecklist) {
      const items = issue.checklist ?? [];
      const done = items.filter((item) => item.done).length;
      lines.push(
        "",
        "### " +
          escapeMarkdownText(issue.title) +
          " (" +
          String(done) +
          " of " +
          String(items.length) +
          " done)",
        "",
      );
      for (const item of items) {
        lines.push((item.done ? "- [x] " : "- [ ] ") + escapeMarkdownText(item.text));
      }
    }
  }
  return `${lines.join("\n")}\n`;
}

/** ISS-21: file name for the Markdown download, dated like the CSV export. */
export function issuesMarkdownFilename(now: Date = new Date()): string {
  const date = now.toISOString().slice(0, 10);
  return `issues-${date}.md`;
}

/** ISS-21: saves the same Markdown that Copy as Markdown copies, as a .md file. */
export function downloadIssuesMarkdown(issues: readonly Issue[], now: Date = new Date()): string {
  const filename = issuesMarkdownFilename(now);
  const blob = new Blob([issuesToMarkdown(issues)], { type: "text/markdown;charset=utf-8" });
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
