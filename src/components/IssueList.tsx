import type { Issue } from "../lib/types";
import { IssueItem } from "./IssueItem";

interface Props {
  issues: readonly Issue[];
  now?: Date;
  onEdit: (issue: Issue) => void;
  onAskDelete: (issue: Issue) => void;
  onToggleDone?: (issue: Issue) => void;
  onToggleChecklist?: (issue: Issue, itemId: string) => void;
}

export function IssueList({
  issues,
  now,
  onEdit,
  onAskDelete,
  onToggleDone,
  onToggleChecklist,
}: Props) {
  return (
    <ul className="issue-list">
      {issues.map((issue) => (
        <li key={issue.id}>
          <IssueItem
            issue={issue}
            {...(now ? { now } : {})}
            onEdit={onEdit}
            onAskDelete={onAskDelete}
            {...(onToggleDone ? { onToggleDone } : {})}
            {...(onToggleChecklist ? { onToggleChecklist } : {})}
          />
        </li>
      ))}
    </ul>
  );
}
