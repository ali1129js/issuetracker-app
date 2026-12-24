import { isOverdue } from "./issues";
import type { Issue, Priority, Status } from "./types";

export interface IssueStats {
  total: number;
  byStatus: Record<Status, number>;
  /** Open plus in progress: everything not done. */
  notDone: number;
  byPriority: Record<Priority, number>;
  overdue: number;
}

/** Pure summary of a list of issues (pass the filtered list to describe what is shown). */
export function computeIssueStats(issues: readonly Issue[], now: Date = new Date()): IssueStats {
  const byStatus: Record<Status, number> = { open: 0, "in-progress": 0, done: 0 };
  const byPriority: Record<Priority, number> = { high: 0, medium: 0, low: 0 };
  let overdue = 0;
  for (const issue of issues) {
    byStatus[issue.status] += 1;
    byPriority[issue.priority] += 1;
    if (isOverdue(issue, now)) overdue += 1;
  }
  return {
    total: issues.length,
    byStatus,
    notDone: byStatus.open + byStatus["in-progress"],
    byPriority,
    overdue,
  };
}
