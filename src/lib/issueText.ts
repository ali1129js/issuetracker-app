import { formatCreatedAt } from "./format";
import { PRIORITY_LABELS, STATUS_LABELS } from "./types";
import type { Issue } from "./types";

/**
 * ISS-25: pure plain-text form of one issue, for the Copy button on its card.
 * The title comes first, then Status, Priority, Assignee (only if set),
 * Due (only if set), Created, and the description (only if set), one per line.
 */
export function formatIssueText(issue: Issue): string {
  const lines: string[] = [
    issue.title.trim(),
    "Status: " + STATUS_LABELS[issue.status],
    "Priority: " + PRIORITY_LABELS[issue.priority],
  ];
  const assignee = issue.assignee?.trim() ?? "";
  if (assignee) lines.push("Assignee: " + assignee);
  const dueOn = issue.dueOn?.trim() ?? "";
  if (dueOn) lines.push("Due: " + dueOn);
  lines.push("Created: " + formatCreatedAt(issue.createdAt));
  const description = issue.description.trim();
  if (description) lines.push(description);
  return lines.join("\n");
}
