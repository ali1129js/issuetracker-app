import { isValidIsoDate, MAX_ASSIGNEE_LENGTH } from "./storage";
import type { ChecklistItem, Issue, IssueDraft, IssueFilters, SortMode, Status } from "./types";
import { checklistError } from "./types";
import { matchesAssignee, resolveAssigneeFilter } from "./filterState";

const STATUS_ORDER = { open: 0, "in-progress": 1, done: 2 } as const;
const PRIORITY_ORDER = { high: 0, medium: 1, low: 2 } as const;

/** Fixed seed issues, clearly marked as examples. Used only when storage is empty. */
export const EXAMPLE_ISSUES: readonly Issue[] = [
  {
    id: "ex-blank-password",
    title: "Login form accepts a blank password",
    description:
      "Example issue. On the sign-in page, submitting with an empty password still sends the request.",
    status: "open",
    priority: "high",
    createdAt: "2026-03-12T09:15:00.000Z",
    updatedAt: "2026-03-12T09:15:00.000Z",
    example: true,
  },
  {
    id: "ex-search-filters",
    title: "Search results do not update when a filter changes",
    description:
      "Example issue. Changing a category chip leaves the previous result list on screen until the page is reloaded.",
    status: "in-progress",
    priority: "medium",
    createdAt: "2026-03-10T14:40:00.000Z",
    updatedAt: "2026-03-10T14:40:00.000Z",
    example: true,
  },
  {
    id: "ex-export-csv",
    title: "CSV export drops the last row",
    description:
      "Example issue. A report with 20 rows downloads as 19. The missing row is always the last one in the table.",
    status: "open",
    priority: "high",
    createdAt: "2026-03-08T11:05:00.000Z",
    updatedAt: "2026-03-08T11:05:00.000Z",
    example: true,
  },
  {
    id: "ex-dark-theme-flash",
    title: "Dark theme flashes white on the first load",
    description:
      "Example issue. The saved theme is applied after the first paint, so a dark-theme user sees a brief white screen.",
    status: "done",
    priority: "low",
    createdAt: "2026-02-27T16:20:00.000Z",
    updatedAt: "2026-02-27T16:20:00.000Z",
    example: true,
  },
  {
    id: "ex-profile-typo",
    title: "Profile page heading has a typo",
    description: 'Example issue. The heading reads "Acccount" with three c\'s.',
    status: "done",
    priority: "low",
    createdAt: "2026-02-18T08:50:00.000Z",
    updatedAt: "2026-02-18T08:50:00.000Z",
    example: true,
  },
];

export function cloneExamples(): Issue[] {
  return EXAMPLE_ISSUES.map((issue) => ({ ...issue }));
}

export function newId(random: () => string = () => crypto.randomUUID()): string {
  return random();
}

function normalizeAssignee(value: string | undefined): string {
  return (value ?? "").trim().slice(0, MAX_ASSIGNEE_LENGTH);
}

function normalizeDueOn(value: string | undefined): string {
  const trimmed = (value ?? "").trim();
  if (trimmed === "") return "";
  if (!isValidIsoDate(trimmed)) {
    throw new Error("Due date must be a valid YYYY-MM-DD date");
  }
  return trimmed;
}

export function createIssue(draft: IssueDraft, options: { now?: Date; id?: string } = {}): Issue {
  const title = draft.title.trim();
  if (title.length === 0) {
    throw new Error("Title is required");
  }
  const now = options.now ?? new Date();
  const id = options.id ?? newId();
  const assignee = normalizeAssignee(draft.assignee);
  const dueOn = normalizeDueOn(draft.dueOn);
  const next: Issue = {
    id,
    title,
    description: draft.description.trim(),
    status: draft.status,
    priority: draft.priority,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
    example: false,
  };
  if (assignee) next.assignee = assignee;
  if (dueOn) next.dueOn = dueOn;
  if (draft.checklist) next.checklist = normalizeChecklist(draft.checklist);
  return next;
}

function normalizeChecklist(items: readonly ChecklistItem[]): ChecklistItem[] {
  const error = checklistError(items);
  if (error) throw new Error(error);
  return items.map((item) => ({ ...item, text: item.text.trim() }));
}

/** Applies an edit. createdAt stays, updatedAt becomes now. */
export function updateIssue(issue: Issue, draft: IssueDraft, options: { now?: Date } = {}): Issue {
  const title = draft.title.trim();
  if (title.length === 0) {
    throw new Error("Title is required");
  }
  const assignee = normalizeAssignee(draft.assignee);
  const dueOn = normalizeDueOn(draft.dueOn);
  const next: Issue = {
    id: issue.id,
    title,
    description: draft.description.trim(),
    status: draft.status,
    priority: draft.priority,
    createdAt: issue.createdAt,
    updatedAt: (options.now ?? new Date()).toISOString(),
    example: issue.example,
  };
  if (assignee) next.assignee = assignee;
  if (dueOn) next.dueOn = dueOn;
  if (draft.checklist) next.checklist = normalizeChecklist(draft.checklist);
  else if (issue.checklist) next.checklist = issue.checklist.map((item) => ({ ...item }));
  return next;
}

/** ISS-32: ticking a step never changes the issue status. */
export function toggleChecklistItem(issue: Issue, itemId: string, now: Date = new Date()): Issue {
  if (!issue.checklist?.some((item) => item.id === itemId)) return issue;
  return {
    ...issue,
    checklist: issue.checklist.map((item) =>
      item.id === itemId ? { ...item, done: !item.done } : item,
    ),
    updatedAt: now.toISOString(),
  };
}

/**
 * ISS-23: sets only the status, through the same edit path as the form,
 * so createdAt and the other fields stay and updatedAt becomes now.
 */
export function setIssueStatus(issue: Issue, status: Status, options: { now?: Date } = {}): Issue {
  return updateIssue(issue, { ...draftFromIssue(issue), status }, options);
}

export function removeIssue(issues: readonly Issue[], id: string): Issue[] {
  return issues.filter((issue) => issue.id !== id);
}

/** ISS-29: removes every example issue and keeps all other issues unchanged and in order. */
export function removeExampleIssues(issues: readonly Issue[]): Issue[] {
  return issues.filter((issue) => issue.example !== true);
}

export function draftFromIssue(issue: Issue): IssueDraft {
  return {
    title: issue.title,
    description: issue.description,
    status: issue.status,
    priority: issue.priority,
    assignee: issue.assignee ?? "",
    dueOn: issue.dueOn ?? "",
    checklist: (issue.checklist ?? []).map((item) => ({ ...item })),
  };
}

export function toIsoDay(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export function isOverdue(issue: Issue, now: Date = new Date()): boolean {
  if (issue.status === "done" || !issue.dueOn) return false;
  return issue.dueOn < toIsoDay(now);
}

export function isDueThisWeek(issue: Issue, now: Date = new Date()): boolean {
  if (issue.status === "done" || !issue.dueOn) return false;
  const today = toIsoDay(now);
  const weekEnd = toIsoDay(new Date(now.getTime() + 7 * 86_400_000));
  return issue.dueOn >= today && issue.dueOn <= weekEnd;
}

export function filterIssues(
  issues: readonly Issue[],
  filters: IssueFilters,
  now: Date = new Date(),
): Issue[] {
  const query = filters.query.trim().toLowerCase();
  const dueFilter = filters.due ?? "all";
  const assignee = resolveAssigneeFilter(filters, issues).assignee;
  return issues.filter((issue) => {
    if (filters.status !== "all" && issue.status !== filters.status) return false;
    if (filters.priority !== "all" && issue.priority !== filters.priority) return false;
    if (dueFilter === "overdue" && !isOverdue(issue, now)) return false;
    if (dueFilter === "due-this-week" && !isDueThisWeek(issue, now)) return false;
    if (!matchesAssignee(issue, assignee)) return false;
    if (query.length === 0) return true;
    return (
      issue.title.toLowerCase().includes(query) ||
      issue.description.toLowerCase().includes(query) ||
      (issue.assignee ?? "").toLowerCase().includes(query)
    );
  });
}

/**
 * "Newest" means the latest updatedAt (an edit counts), then the latest createdAt.
 * "status" (the default): open, then in progress, then done; within a status, newest first.
 * "newest": newest first across all statuses. "priority": high, then medium, then low; newest first on a tie.
 * "due": soonest due date first; issues without a due date go last; newest first on a tie.
 * "title" (ISS-22): title A to Z, case-insensitive locale compare; newest first on a tie.
 * "oldest" (ISS-24): oldest createdAt first (an edit does not move it); id ascending on a tie.
 */
export function sortIssues(issues: readonly Issue[], mode: SortMode = "status"): Issue[] {
  const newestFirst = (a: Issue, b: Issue) =>
    b.updatedAt.localeCompare(a.updatedAt) || b.createdAt.localeCompare(a.createdAt);
  return [...issues].sort((a, b) => {
    if (mode === "newest") return newestFirst(a, b);
    if (mode === "oldest") {
      return a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id);
    }
    if (mode === "title") {
      const title = a.title.localeCompare(b.title, undefined, { sensitivity: "accent" });
      return title !== 0 ? title : newestFirst(a, b);
    }
    if (mode === "due") {
      // Soonest due date first; issues without a due date go last, newest first among them.
      if (a.dueOn && b.dueOn) {
        const due = a.dueOn.localeCompare(b.dueOn);
        return due !== 0 ? due : newestFirst(a, b);
      }
      if (a.dueOn) return -1;
      if (b.dueOn) return 1;
      return newestFirst(a, b);
    }
    if (mode === "priority") {
      const priority = PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority];
      return priority !== 0 ? priority : newestFirst(a, b);
    }
    const status = STATUS_ORDER[a.status] - STATUS_ORDER[b.status];
    return status !== 0 ? status : newestFirst(a, b);
  });
}

export function countByStatus(
  issues: readonly Issue[],
): Record<"open" | "in-progress" | "done", number> {
  const counts = { open: 0, "in-progress": 0, done: 0 };
  for (const issue of issues) {
    counts[issue.status] += 1;
  }
  return counts;
}
