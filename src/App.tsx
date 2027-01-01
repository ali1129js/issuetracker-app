import { useEffect, useMemo, useRef, useState } from "react";
import { ConfirmDialog } from "./components/ConfirmDialog";
import { EmptyState } from "./components/EmptyState";
import { IssueForm } from "./components/IssueForm";
import { IssueList } from "./components/IssueList";
import { Toolbar } from "./components/Toolbar";
import { useStoredState } from "./hooks/useStoredState";
import { downloadBackup, parseBackup, readFileText } from "./lib/backup";
import {
  countActiveFilters,
  defaultFilters,
  listAssignees,
  resolveAssigneeFilter,
} from "./lib/filterState";
import { computeIssueStats } from "./lib/issueStats";
import { downloadIssuesCsv } from "./lib/issuesCsv";
import { downloadIssuesMarkdown, issuesToMarkdown } from "./lib/issuesMarkdown";
import { buildPrintTitle } from "./lib/printTitle";
import { isTypingTarget } from "./lib/shortcuts";
import { parseFiltersFromSearch, syncFiltersToUrl } from "./lib/urlState";
import {
  countByStatus,
  createIssue,
  draftFromIssue,
  filterIssues,
  removeExampleIssues,
  removeIssue,
  setIssueStatus,
  sortIssues,
  toggleChecklistItem,
  updateIssue,
} from "./lib/issues";
import {
  KEYS,
  motionSchema,
  sortSchema,
  preferredTheme,
  readIssues,
  themeSchema,
  writeIssues,
} from "./lib/storage";
import type { Issue, IssueDraft, IssueFilters, MotionName, SortMode, ThemeName } from "./lib/types";
import { EMPTY_DRAFT } from "./lib/types";
import { MotionToggle } from "./theme/MotionToggle";
import { ThemeSwitcher } from "./theme/ThemeSwitcher";
import { applyMotion, applyTheme, prefersReducedMotion } from "./theme/themes";

type FormMode =
  { kind: "closed" } | { kind: "create" } | { kind: "edit"; issue: Issue; initial: IssueDraft };
interface PendingImport {
  issues: Issue[];
  fileName: string;
}

export interface AppProps {
  /** Clock function; tests inject a fixed date for deterministic due-date filtering. */
  now?: () => Date;
}

export function App({ now = () => new Date() }: AppProps = {}) {
  const [theme, setTheme] = useStoredState<ThemeName>(KEYS.theme, themeSchema, preferredTheme());
  const [motion, setMotion] = useStoredState<MotionName>(KEYS.motion, motionSchema, "static");
  const reducedMotion = prefersReducedMotion();
  const [issues, setIssues] = useState<Issue[]>(() => readIssues());
  const [filters, setFilters] = useState<IssueFilters>(() =>
    parseFiltersFromSearch(window.location.search),
  );
  const [sort, setSort] = useStoredState<SortMode>(KEYS.sort, sortSchema, "status");
  const [form, setForm] = useState<FormMode>({ kind: "closed" });
  const [pendingDelete, setPendingDelete] = useState<Issue | null>(null);
  const [pendingRemoveExamples, setPendingRemoveExamples] = useState(false);
  const [removedExamplesStatus, setRemovedExamplesStatus] = useState("");
  const removeExamplesRef = useRef<HTMLButtonElement>(null);
  const examplesFocus = useRef<"button" | "search" | null>(null);
  const [pendingImport, setPendingImport] = useState<PendingImport | null>(null);
  const [backupError, setBackupError] = useState<string | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const assignees = useMemo(() => listAssignees(issues), [issues]);
  const activeFilters = useMemo(() => resolveAssigneeFilter(filters, issues), [filters, issues]);

  useEffect(() => applyTheme(theme), [theme]);
  useEffect(() => syncFiltersToUrl(activeFilters), [activeFilters]);
  // ISS-26: remember the fallback, so the old filter does not return if that person is added again.
  useEffect(() => {
    if (activeFilters !== filters) setFilters(activeFilters);
  }, [activeFilters, filters]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
      const isNew = event.key.toLowerCase() === "n";
      const isSearch = event.key === "/";
      if (!isNew && !isSearch) return;
      if (pendingDelete !== null || pendingImport !== null || pendingRemoveExamples) return;
      if (isTypingTarget(event.target)) return;
      if (event.target instanceof HTMLElement && event.target.closest('[role="dialog"]') !== null) {
        return;
      }
      event.preventDefault();
      if (isSearch) {
        searchInputRef.current?.focus();
        return;
      }
      if (form.kind === "create") {
        document.querySelector<HTMLInputElement>('form input[name="title"]')?.focus();
      } else {
        setForm({ kind: "create" });
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [form.kind, pendingDelete, pendingImport, pendingRemoveExamples]);
  useEffect(
    () => applyMotion(motion, document.documentElement, reducedMotion),
    [motion, reducedMotion],
  );

  function commit(next: Issue[]) {
    setIssues(next);
    setSaveFailed(!writeIssues(next));
  }

  function handleSubmit(draft: IssueDraft) {
    if (form.kind === "edit") {
      commit(
        issues.map((issue) => {
          if (issue.id !== form.issue.id) return issue;
          // Keep ticks made in the list while this form was open.
          if (!draft.checklist) return updateIssue(issue, draft);
          const checklist = draft.checklist.map((item) => {
            const current = issue.checklist?.find((saved) => saved.id === item.id);
            return current ? { ...item, done: current.done } : item;
          });
          return updateIssue(issue, { ...draft, checklist });
        }),
      );
    } else {
      commit([...issues, createIssue(draft)]);
    }
    setForm({ kind: "closed" });
  }

  // ISS-23: quick status toggle from the issue card, saved through the same commit path.
  const [doneStatus, setDoneStatus] = useState("");

  function handleToggleDone(issue: Issue) {
    const reopen = issue.status === "done";
    const next = setIssueStatus(issue, reopen ? "open" : "done", { now: now() });
    commit(issues.map((item) => (item.id === issue.id ? next : item)));
    if (form.kind === "edit" && form.issue.id === issue.id) {
      setForm({ ...form, issue: next });
    }
    setDoneStatus((reopen ? "Reopened: " : "Marked done: ") + issue.title);
  }

  function handleToggleChecklist(issue: Issue, itemId: string) {
    commit(
      issues.map((item) =>
        item.id === issue.id ? toggleChecklistItem(item, itemId, now()) : item,
      ),
    );
  }

  function confirmDelete() {
    if (!pendingDelete) return;
    commit(removeIssue(issues, pendingDelete.id));
    if (form.kind === "edit" && form.issue.id === pendingDelete.id) {
      setForm({ kind: "closed" });
    }
    setPendingDelete(null);
  }

  const exampleCount = issues.filter((issue) => issue.example === true).length;

  function cancelRemoveExamples() {
    examplesFocus.current = "button";
    setPendingRemoveExamples(false);
  }

  function confirmRemoveExamples() {
    const count = issues.filter((issue) => issue.example === true).length;
    commit(removeExampleIssues(issues));
    if (form.kind === "edit") {
      const edited = issues.find((issue) => issue.id === form.issue.id) ?? form.issue;
      if (edited.example === true) setForm({ kind: "closed" });
    }
    setPendingRemoveExamples(false);
    setRemovedExamplesStatus(
      count === 1 ? "Removed 1 example issue." : `Removed ${count} example issues.`,
    );
    examplesFocus.current = "search";
  }

  useEffect(() => {
    const target = examplesFocus.current;
    if (!target || pendingRemoveExamples) return;
    examplesFocus.current = null;
    if (target === "button") removeExamplesRef.current?.focus();
    else searchInputRef.current?.focus();
  }, [pendingRemoveExamples]);

  function handleExport() {
    setBackupError(null);
    downloadBackup(issues);
  }

  function handleExportCsv() {
    downloadIssuesCsv(visible, now());
  }

  function handleDownloadMarkdown() {
    downloadIssuesMarkdown(visible, now());
  }

  async function handleCopyMarkdown(): Promise<boolean> {
    if (!navigator.clipboard || typeof navigator.clipboard.writeText !== "function") {
      return false;
    }
    try {
      await navigator.clipboard.writeText(issuesToMarkdown(visible));
      return true;
    } catch {
      return false;
    }
  }

  async function handleImportFile(file: File) {
    try {
      const raw = await readFileText(file);
      const parsed = parseBackup(raw);
      if (!parsed.ok) {
        setBackupError(parsed.error);
        return;
      }
      setBackupError(null);
      setPendingImport({ issues: parsed.issues, fileName: file.name });
    } catch {
      setBackupError("Could not read the selected file.");
    }
  }

  function confirmImport() {
    if (!pendingImport) return;
    commit(pendingImport.issues);
    setForm({ kind: "closed" });
    setPendingImport(null);
  }

  const today = now();
  const visible = useMemo(
    () => sortIssues(filterIssues(issues, activeFilters, today), sort),
    [issues, activeFilters, sort, today],
  );
  const counts = countByStatus(issues);
  const visibleStats = computeIssueStats(visible, today);
  const hasActiveFilters = countActiveFilters(activeFilters) > 0;

  function handleClearFilters() {
    setFilters(defaultFilters());
  }

  // ISS-27: keep the same initial object while editing, so rerenders do not reset the form.
  const formInitial: IssueDraft = form.kind === "edit" ? form.initial : EMPTY_DRAFT;
  const formKey = form.kind === "edit" ? form.issue.id : form.kind;

  return (
    <div className="app">
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <header className="app-header">
        <div>
          <h1 className="app-title">Issue Tracker</h1>
          <p className="app-sub">
            {counts.open} open · {counts["in-progress"]} in progress · {counts.done} done
          </p>
        </div>
        <div className="theme-tools">
          <ThemeSwitcher value={theme} onChange={setTheme} />
          <MotionToggle value={motion} onChange={setMotion} reducedMotion={reducedMotion} />
        </div>
      </header>

      <main id="main" tabIndex={-1} className="app-main">
        <p className="print-heading">{buildPrintTitle(activeFilters)}</p>
        <Toolbar
          filters={activeFilters}
          assignees={assignees}
          onChange={setFilters}
          onClearFilters={handleClearFilters}
          formOpen={form.kind !== "closed"}
          onNewIssue={() => setForm({ kind: "create" })}
          sort={sort}
          onSortChange={setSort}
          onExport={handleExport}
          onPrint={() => window.print()}
          onExportCsv={handleExportCsv}
          exportCsvDisabled={visible.length === 0}
          onCopyMarkdown={handleCopyMarkdown}
          copyMarkdownDisabled={visible.length === 0}
          onDownloadMarkdown={handleDownloadMarkdown}
          downloadMarkdownDisabled={visible.length === 0}
          onImportFile={(file) => {
            void handleImportFile(file);
          }}
          searchInputRef={searchInputRef}
          dialogBlocked={pendingDelete !== null || pendingImport !== null || pendingRemoveExamples}
        />

        {exampleCount > 0 ? (
          <div className="remove-examples">
            <button
              ref={removeExamplesRef}
              type="button"
              className="button button-danger-ghost"
              onClick={() => setPendingRemoveExamples(true)}
            >
              Remove example issues ({exampleCount})
            </button>
          </div>
        ) : null}

        {backupError ? (
          <div role="alert" className="card backup-error">
            <span>{backupError}</span>
            <button
              type="button"
              className="button button-small"
              onClick={() => setBackupError(null)}
            >
              Dismiss
            </button>
          </div>
        ) : null}

        {form.kind !== "closed" ? (
          <IssueForm
            key={formKey}
            initial={formInitial}
            {...(form.kind === "edit" ? { currentStatus: form.issue.status } : {})}
            heading={form.kind === "edit" ? "Edit issue" : "New issue"}
            submitLabel={form.kind === "edit" ? "Save changes" : "Create issue"}
            onSubmit={handleSubmit}
            onCancel={() => setForm({ kind: "closed" })}
          />
        ) : null}

        {saveFailed ? (
          <div role="alert" className="card backup-error">
            <span>
              Your changes could not be saved in this browser. Export a backup to keep them.
            </span>{" "}
            <button type="button" className="button button-small" onClick={handleExport}>
              Export JSON
            </button>
          </div>
        ) : null}

        {issues.length === 0 ? (
          <EmptyState
            title="No issues yet"
            message="Create one to get started. Nothing is stored until you add an issue."
            actionLabel="New issue"
            onAction={() => setForm({ kind: "create" })}
          />
        ) : visible.length === 0 ? (
          <EmptyState
            title="No matching issues"
            message="Nothing matches the current search or filters."
            {...(hasActiveFilters
              ? { actionLabel: "Clear filters", onAction: handleClearFilters }
              : {})}
          />
        ) : (
          <>
            <p className="result-count" aria-live="polite">
              Showing {visible.length} of {issues.length} issue{issues.length === 1 ? "" : "s"}
            </p>
            <dl className="issue-stats" aria-label="Filtered issue stats" data-testid="issue-stats">
              <div className="issue-stat">
                <dt>Shown</dt>
                <dd>{visibleStats.total}</dd>
              </div>
              <div className="issue-stat">
                <dt>Open</dt>
                <dd>{visibleStats.byStatus.open}</dd>
              </div>
              <div className="issue-stat">
                <dt>In progress</dt>
                <dd>{visibleStats.byStatus["in-progress"]}</dd>
              </div>
              <div className="issue-stat">
                <dt>Closed</dt>
                <dd>{visibleStats.byStatus.done}</dd>
              </div>
              <div className="issue-stat">
                <dt>High</dt>
                <dd>{visibleStats.byPriority.high}</dd>
              </div>
              <div className="issue-stat">
                <dt>Medium</dt>
                <dd>{visibleStats.byPriority.medium}</dd>
              </div>
              <div className="issue-stat">
                <dt>Low</dt>
                <dd>{visibleStats.byPriority.low}</dd>
              </div>
              <div className="issue-stat">
                <dt>Overdue</dt>
                <dd>{visibleStats.overdue}</dd>
              </div>
            </dl>
            <IssueList
              issues={visible}
              now={today}
              onEdit={(issue) => setForm({ kind: "edit", issue, initial: draftFromIssue(issue) })}
              onAskDelete={setPendingDelete}
              onToggleDone={handleToggleDone}
              onToggleChecklist={handleToggleChecklist}
            />
          </>
        )}
      </main>

      {doneStatus ? (
        <p role="status" aria-live="polite" className="sr-only" data-testid="done-status">
          {doneStatus}
        </p>
      ) : null}

      {pendingDelete ? (
        <ConfirmDialog
          title="Delete this issue?"
          message={`“${pendingDelete.title}” will be removed. This cannot be undone.`}
          confirmLabel="Delete issue"
          onConfirm={confirmDelete}
          onCancel={() => setPendingDelete(null)}
        />
      ) : null}

      {removedExamplesStatus ? (
        <p
          role="status"
          aria-live="polite"
          className="sr-only"
          data-testid="removed-examples-status"
        >
          {removedExamplesStatus}
        </p>
      ) : null}

      {pendingRemoveExamples ? (
        <ConfirmDialog
          title="Remove example issues?"
          message={
            exampleCount === 1
              ? "1 example issue will be removed, even if you edited it. Your own issues stay. This cannot be undone."
              : `${exampleCount} example issues will be removed, including any you edited. Your own issues stay. This cannot be undone.`
          }
          confirmLabel="Remove examples"
          onConfirm={confirmRemoveExamples}
          onCancel={cancelRemoveExamples}
        />
      ) : null}

      {pendingImport ? (
        <ConfirmDialog
          title="Replace current issues?"
          message={`Import ${pendingImport.issues.length} issue${pendingImport.issues.length === 1 ? "" : "s"} from “${pendingImport.fileName}”? This will replace your current ${issues.length} issue${issues.length === 1 ? "" : "s"}.`}
          confirmLabel="Replace issues"
          onConfirm={confirmImport}
          onCancel={() => setPendingImport(null)}
        />
      ) : null}
    </div>
  );
}
