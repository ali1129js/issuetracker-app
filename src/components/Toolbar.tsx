import { useRef, type RefObject } from "react";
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
  onChange: (filters: IssueFilters) => void;
  onNewIssue: () => void;
  formOpen: boolean;
  sort: SortMode;
  onSortChange: (sort: SortMode) => void;
  onExport: () => void;
  onExportCsv: () => void;
  exportCsvDisabled?: boolean;
  onImportFile: (file: File) => void;
  searchInputRef?: RefObject<HTMLInputElement | null>;
}

export function Toolbar({
  filters,
  onChange,
  onNewIssue,
  formOpen,
  sort,
  onSortChange,
  onExport,
  onExportCsv,
  exportCsvDisabled = false,
  onImportFile,
  searchInputRef,
}: Props) {
  const fileInputRef = useRef<HTMLInputElement>(null);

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
      <div className="backup-actions">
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
    </div>
  );
}
