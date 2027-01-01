export const STATUSES = ["open", "in-progress", "done"] as const;
export type Status = (typeof STATUSES)[number];

export const STATUS_LABELS: Readonly<Record<Status, string>> = {
  open: "Open",
  "in-progress": "In Progress",
  done: "Done",
};

export const PRIORITIES = ["high", "medium", "low"] as const;
export type Priority = (typeof PRIORITIES)[number];

export const PRIORITY_LABELS: Readonly<Record<Priority, string>> = {
  high: "High",
  medium: "Medium",
  low: "Low",
};

export const THEME_NAMES = ["khaki", "graphite", "midnight"] as const;
export type ThemeName = (typeof THEME_NAMES)[number];

export const LEGACY_THEMES: Readonly<Record<string, ThemeName>> = {
  light: "khaki",
  dark: "graphite",
  darkgrey: "graphite",
};

export const DUE_FILTERS = ["all", "overdue", "due-this-week"] as const;
export type DueFilter = (typeof DUE_FILTERS)[number];

export const DUE_FILTER_LABELS: Readonly<Record<DueFilter, string>> = {
  all: "Any due date",
  overdue: "Overdue",
  "due-this-week": "Due this week",
};

export const SORT_MODES = ["status", "newest", "oldest", "priority", "due", "title"] as const;
export type SortMode = (typeof SORT_MODES)[number];

export const SORT_LABELS: Readonly<Record<SortMode, string>> = {
  status: "Status, then newest",
  newest: "Newest first",
  oldest: "Oldest first",
  priority: "Priority (high to low)",
  due: "Due date (soonest first)",
  title: "Title (A to Z)",
};

export const MOTION_NAMES = ["static", "animated"] as const;
export type MotionName = (typeof MOTION_NAMES)[number];

export const MAX_CHECKLIST_ITEMS = 30;
export const MAX_CHECKLIST_TEXT = 120;

export interface ChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export function checklistError(items: readonly ChecklistItem[]): string | null {
  if (items.length > MAX_CHECKLIST_ITEMS) {
    return "An issue can have up to " + String(MAX_CHECKLIST_ITEMS) + " checklist items.";
  }
  for (const [index, item] of items.entries()) {
    const text = item.text.trim();
    if (text.length === 0 || text.length > MAX_CHECKLIST_TEXT) {
      return (
        "Checklist item " +
        String(index + 1) +
        " must have between 1 and " +
        String(MAX_CHECKLIST_TEXT) +
        " characters."
      );
    }
  }
  return null;
}

export interface Issue {
  id: string;
  title: string;
  description: string;
  status: Status;
  priority: Priority;
  createdAt: string;
  /** Set on create and on every edit. Older saved issues get it from createdAt when read. */
  updatedAt: string;
  /** Optional short text for who owns the issue. Migrated to "" for older rows. */
  assignee?: string;
  /** Optional ISO calendar date (YYYY-MM-DD) or "". Migrated to "" for older rows. */
  dueOn?: string;
  example: boolean;
  /** ISS-32: older stored issues load with an empty checklist. */
  checklist?: ChecklistItem[];
}

export interface IssueDraft {
  title: string;
  description: string;
  status: Status;
  priority: Priority;
  assignee?: string;
  dueOn?: string;
  checklist?: ChecklistItem[];
}

/** ISS-26: a tagged value keeps people named "all" or "unassigned" distinct from the fixed options. */
export type AssigneeFilter =
  { kind: "all" } | { kind: "unassigned" } | { kind: "person"; name: string };

export interface IssueFilters {
  query: string;
  status: Status | "all";
  priority: Priority | "all";
  due?: DueFilter;
  assignee?: AssigneeFilter;
}

export const EMPTY_DRAFT: IssueDraft = {
  title: "",
  description: "",
  status: "open",
  priority: "medium",
  assignee: "",
  dueOn: "",
};

export const EMPTY_FILTERS: IssueFilters = {
  query: "",
  status: "all",
  priority: "all",
  due: "all",
};
