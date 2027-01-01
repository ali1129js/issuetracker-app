import { useEffect, useRef, useState } from "react";
import { ChecklistView } from "./IssueChecklist";
import { formatCreatedAt } from "../lib/format";
import { formatIssueText } from "../lib/issueText";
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
  onToggleChecklist?: (issue: Issue, itemId: string) => void;
}

/** ISS-25: how long the Copy button reads "Copied" after a successful copy. */
const COPIED_MS = 2000;

type CopyState = "idle" | "copied" | "failed";

async function copyText(text: string): Promise<boolean> {
  if (!navigator.clipboard || typeof navigator.clipboard.writeText !== "function") {
    return false;
  }
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function IssueItem({
  issue,
  now = new Date(),
  onEdit,
  onAskDelete,
  onToggleDone,
  onToggleChecklist,
}: Props) {
  const done = issue.status === "done";
  const overdue = isOverdue(issue, now);
  const [copyState, setCopyState] = useState<CopyState>("idle");
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (copiedTimer.current !== null) clearTimeout(copiedTimer.current);
    },
    [],
  );

  async function handleCopy() {
    const ok = await copyText(formatIssueText(issue));
    if (copiedTimer.current !== null) {
      clearTimeout(copiedTimer.current);
      copiedTimer.current = null;
    }
    if (!ok) {
      setCopyState("failed");
      return;
    }
    setCopyState("copied");
    copiedTimer.current = setTimeout(() => {
      copiedTimer.current = null;
      setCopyState("idle");
    }, COPIED_MS);
  }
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
      <ChecklistView
        items={issue.checklist ?? []}
        {...(onToggleChecklist
          ? { onToggle: (itemId: string) => onToggleChecklist(issue, itemId) }
          : {})}
      />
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
          <button
            type="button"
            className="button button-small"
            aria-label={"Copy issue: " + issue.title}
            onClick={() => void handleCopy()}
          >
            {copyState === "copied" ? "Copied" : "Copy"}
          </button>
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
      {/* Always mounted so screen readers announce the change; no role="status" so the
          existing single-status queries in tests keep matching only their own region. */}
      <p
        aria-live="polite"
        className={copyState === "failed" ? "issue-copy-status" : "sr-only"}
        data-testid="issue-copy-status"
      >
        {copyState === "copied"
          ? "Copied issue: " + issue.title
          : copyState === "failed"
            ? "Could not copy issue: " + issue.title
            : ""}
      </p>
    </article>
  );
}
