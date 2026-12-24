import { formatCreatedAt } from "../lib/format";
import { isOverdue } from "../lib/issues";
import { PRIORITY_LABELS, STATUS_LABELS } from "../lib/types";
import type { Issue } from "../lib/types";

interface Props {
  issue: Issue;
  now?: Date;
  onEdit: (issue: Issue) => void;
  onAskDelete: (issue: Issue) => void;
  /** ISS-23: "Mark done" (status -> done) or, when done, "Reopen" (status -> open). */
  onToggleDone?: (issue: Issue) => void;
}

export function IssueItem({ issue, now = new Date(), onEdit, onAskDelete, onToggleDone }: Props) {
  const done = issue.status === "done";
  const overdue = isOverdue(issue, now);
  return (
    <article className="issue card" aria-labelledby={`issue-${issue.id}-title`}>
      <header className="issue-head">
        <h3 id={`issue-${issue.id}-title`} className="issue-title">
          {issue.title}
        </h3>
        <div className="issue-badges">
          {issue.example ? <span className="badge badge-example">Example</span> : null}
          <span className={`badge badge-status badge-${issue.status}`}>
            {STATUS_LABELS[issue.status]}
          </span>
          <span className={`badge badge-priority badge-${issue.priority}`}>
            {PRIORITY_LABELS[issue.priority]}
          </span>
        </div>
      </header>
      {issue.description ? <p className="issue-desc">{issue.description}</p> : null}
      {issue.assignee || issue.dueOn ? (
        <div className="issue-meta">
          {issue.assignee ? (
            <span className="issue-assignee">Assigned: {issue.assignee}</span>
          ) : null}
          {issue.dueOn ? (
            <span className={overdue ? "issue-due is-overdue" : "issue-due"}>
              <time dateTime={issue.dueOn}>Due {issue.dueOn}</time>
              {overdue ? <span className="badge badge-overdue">Overdue</span> : null}
            </span>
          ) : null}
        </div>
      ) : null}
      <footer className="issue-foot">
        <span className="issue-dates">
          <time dateTime={issue.createdAt}>Created {formatCreatedAt(issue.createdAt)}</time>
          {issue.updatedAt !== issue.createdAt ? (
            <>
              {" · "}
              <time dateTime={issue.updatedAt}>Updated {formatCreatedAt(issue.updatedAt)}</time>
            </>
          ) : null}
        </span>
        <div className="issue-actions">
          {onToggleDone ? (
            <button
              type="button"
              className="button button-small"
              aria-label={(done ? "Reopen: " : "Mark done: ") + issue.title}
              onClick={() => onToggleDone(issue)}
            >
              {done ? "Reopen" : "Mark done"}
            </button>
          ) : null}
          <button type="button" className="button button-small" onClick={() => onEdit(issue)}>
            Edit
          </button>
          <button
            type="button"
            className="button button-small button-danger-ghost"
            onClick={() => onAskDelete(issue)}
          >
            Delete
          </button>
        </div>
      </footer>
    </article>
  );
}
