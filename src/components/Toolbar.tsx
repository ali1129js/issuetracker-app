import { useEffect, useRef, useState, type RefObject } from "react";
import { countActiveFilters, defaultFilters, withAssigneeFilter } from "../lib/filterState";
import { isTypingTarget, SHORTCUTS } from "../lib/shortcuts";
import {
  DUE_FILTER_LABELS,
  DUE_FILTERS,
  PRIORITIES,
  PRIORITY_LABELS,
  SORT_LABELS,
  SORT_MODES,
  STATUSES,
  STATUS_LABELS,
} from "../lib/types";
import type { DueFilter, IssueFilters, Priority, SortMode, Status } from "../lib/types";

interface Props {
  filters: IssueFilters;
  assignees?: readonly string[];
  onChange: (filters: IssueFilters) => void;
  onClearFilters?: () => void;
  onNewIssue: () => void;
  formOpen: boolean;
  sort: SortMode;
  onSortChange: (sort: SortMode) => void;
  onExport: () => void;
  onExportCsv: () => void;
  exportCsvDisabled?: boolean;
  onCopyMarkdown?: () => Promise<boolean> | boolean;
  copyMarkdownDisabled?: boolean;
  onDownloadMarkdown?: () => void;
  downloadMarkdownDisabled?: boolean;
  onImportFile: (file: File) => void;
  onPrint?: () => void;
  searchInputRef?: RefObject<HTMLInputElement | null>;
  dialogBlocked?: boolean;
}

export function Toolbar({
  filters,
  assignees = [],
  onChange,
  onClearFilters,
  onNewIssue,
  formOpen,
  sort,
  onSortChange,
  onExport,
  onExportCsv,
  exportCsvDisabled = false,
  onCopyMarkdown,
  copyMarkdownDisabled = false,
  onDownloadMarkdown,
  downloadMarkdownDisabled = false,
  onImportFile,
  onPrint,
  searchInputRef,
  dialogBlocked = false,
}: Props) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const helpButtonRef = useRef<HTMLButtonElement>(null);
  const closeHelpRef = useRef<HTMLButtonElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [copyStatus, setCopyStatus] = useState<string | null>(null);
  const activeFilterCount = countActiveFilters(filters);

  async function handleCopyMarkdownClick() {
    if (!onCopyMarkdown) return;
    try {
      const ok = await onCopyMarkdown();
      setCopyStatus(ok ? "Copied filtered issues as Markdown." : "Could not copy issues.");
    } catch {
      setCopyStatus("Could not copy issues.");
    }
  }

  function openHelp(opener?: HTMLElement | null) {
    returnFocusRef.current =
      opener ??
      (document.activeElement instanceof HTMLElement
        ? document.activeElement
        : helpButtonRef.current);
    setHelpOpen(true);
  }

  function closeHelp() {
    setHelpOpen(false);
    const target = returnFocusRef.current ?? helpButtonRef.current;
    returnFocusRef.current = null;
    if (target && target.isConnected) {
      target.focus();
    }
  }

  useEffect(() => {
    if (helpOpen) {
      closeHelpRef.current?.focus();
    }
  }, [helpOpen]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key === "Escape" && helpOpen) {
        event.preventDefault();
        closeHelp();
        return;
      }
      if (event.key === "?") {
        if (dialogBlocked || isTypingTarget(event.target)) return;
        event.preventDefault();
        if (helpOpen) {
          closeHelp();
        } else {
          openHelp();
        }
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [dialogBlocked, helpOpen]);

  return (
    <div className="toolbar">
      <button
        type="button"
        className="button button-primary"
        onClick={onNewIssue}
        aria-expanded={formOpen}
        aria-keyshortcuts="n"
        aria-describedby="new-issue-shortcut-hint"
      >
        New issue
      </button>
      <span id="new-issue-shortcut-hint" className="sr-only">
        Press N to start a new issue
      </span>
      <label className="search">
        <span className="sr-only">Search issues</span>
        <input
          ref={searchInputRef}
          type="search"
          name="search"
          placeholder="Search title or description"
          aria-keyshortcuts="/"
          value={filters.query}
          onChange={(event) => onChange({ ...filters, query: event.target.value })}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              if (filters.query.length > 0) {
                onChange({ ...filters, query: "" });
              }
              event.currentTarget.blur();
            }
          }}
        />
      </label>
      <label className="select-field">
        <span>Status</span>
        <select
          name="status"
          value={filters.status}
          onChange={(event) =>
            onChange({ ...filters, status: event.target.value as Status | "all" })
          }
        >
          <option value="all">All</option>
          {STATUSES.map((status) => (
            <option key={status} value={status}>
              {STATUS_LABELS[status]}
            </option>
          ))}
        </select>
      </label>
      <label className="select-field">
        <span>Priority</span>
        <select
          name="priority"
          value={filters.priority}
          onChange={(event) =>
            onChange({ ...filters, priority: event.target.value as Priority | "all" })
          }
        >
          <option value="all">All</option>
          {PRIORITIES.map((priority) => (
            <option key={priority} value={priority}>
              {PRIORITY_LABELS[priority]}
            </option>
          ))}
        </select>
      </label>
      <label className="select-field">
        <span>Due</span>
        <select
          name="due"
          value={filters.due ?? "all"}
          onChange={(event) => onChange({ ...filters, due: event.target.value as DueFilter })}
        >
          {DUE_FILTERS.map((due) => (
            <option key={due} value={due}>
              {DUE_FILTER_LABELS[due]}
            </option>
          ))}
        </select>
      </label>
      <label className="select-field">
        <span>Assignee</span>
        <select
          name="assignee"
          value={
            filters.assignee?.kind === "person"
              ? `person:${filters.assignee.name}`
              : filters.assignee?.kind === "unassigned"
                ? "unassigned"
                : "all"
          }
          onChange={(event) => {
            const value = event.target.value;
            const assignee =
              value === "unassigned"
                ? ({ kind: "unassigned" } as const)
                : value.startsWith("person:")
                  ? ({ kind: "person", name: value.slice("person:".length) } as const)
                  : ({ kind: "all" } as const);
            onChange(withAssigneeFilter(filters, assignee));
          }}
        >
          <option value="all">All</option>
          <option value="unassigned">Unassigned</option>
          {assignees.map((name) => (
            <option key={name} value={`person:${name}`}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <label className="select-field">
        <span>Sort by</span>
        <select
          name="sort"
          value={sort}
          onChange={(event) => onSortChange(event.target.value as SortMode)}
        >
          {SORT_MODES.map((mode) => (
            <option key={mode} value={mode}>
              {SORT_LABELS[mode]}
            </option>
          ))}
        </select>
      </label>
      {activeFilterCount > 0 ? (
        <button
          type="button"
          className="button clear-filters-button"
          onClick={() => (onClearFilters ? onClearFilters() : onChange(defaultFilters()))}
        >
          Clear filters{" "}
          <span className="filter-badge" aria-label={`${activeFilterCount} active`}>
            {activeFilterCount}
          </span>
        </button>
      ) : null}
      <div className="backup-actions">
        <button
          ref={helpButtonRef}
          type="button"
          className="button"
          aria-label="Keyboard shortcuts (?)"
          aria-haspopup="dialog"
          aria-expanded={helpOpen}
          aria-keyshortcuts="?"
          onClick={() => openHelp(helpButtonRef.current)}
        >
          ?
        </button>
        {onCopyMarkdown ? (
          <button
            type="button"
            className="button"
            onClick={() => void handleCopyMarkdownClick()}
            disabled={copyMarkdownDisabled}
          >
            Copy as Markdown
          </button>
        ) : null}
        {onDownloadMarkdown ? (
          <button
            type="button"
            className="button"
            onClick={onDownloadMarkdown}
            disabled={downloadMarkdownDisabled}
          >
            Download .md
          </button>
        ) : null}
        <button
          type="button"
          className="button"
          onClick={() => (onPrint ? onPrint() : window.print())}
        >
          Print
        </button>
        <button type="button" className="button" onClick={onExportCsv} disabled={exportCsvDisabled}>
          Export CSV
        </button>
        <button type="button" className="button" onClick={onExport}>
          Export JSON
        </button>
        <button type="button" className="button" onClick={() => fileInputRef.current?.click()}>
          Import JSON
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="application/json,.json"
          className="sr-only"
          tabIndex={-1}
          aria-label="Import backup JSON file"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) onImportFile(file);
          }}
        />
      </div>
      {copyStatus ? (
        <p role="status" aria-live="polite" className="copy-status">
          {copyStatus}
        </p>
      ) : null}
      {helpOpen ? (
        <div
          className="dialog-backdrop"
          onClick={(event) => {
            if (event.target === event.currentTarget) closeHelp();
          }}
        >
          <div
            className="dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="shortcuts-help-title"
          >
            <h2 id="shortcuts-help-title">Keyboard shortcuts</h2>
            <dl className="shortcut-list">
              {SHORTCUTS.map((item) => (
                <div key={item.keys} className="shortcut-row">
                  <dt>
                    <kbd>{item.keys}</kbd>
                  </dt>
                  <dd>{item.description}</dd>
                </div>
              ))}
            </dl>
            <div className="dialog-actions">
              <button ref={closeHelpRef} type="button" className="button" onClick={closeHelp}>
                Close
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
