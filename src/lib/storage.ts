import { z } from "zod";
import { cloneExamples } from "./issues";
import type { Issue, ThemeName } from "./types";
import {
  LEGACY_THEMES,
  MAX_CHECKLIST_ITEMS,
  MAX_CHECKLIST_TEXT,
  MOTION_NAMES,
  PRIORITIES,
  SORT_MODES,
  STATUSES,
  THEME_NAMES,
} from "./types";

export const KEYS = {
  issues: "issuetracker.v1.issues",
  theme: "issuetracker.v1.theme",
  motion: "issuetracker.v1.motion",
  sort: "issuetracker.v1.sort",
} as const;

export const motionSchema = z.enum(MOTION_NAMES);

/** A missing or unknown saved sort falls back to the default, "status". */
export const sortSchema = z.enum(SORT_MODES);

export const themeSchema = z.preprocess(
  (value) => (typeof value === "string" && value in LEGACY_THEMES ? LEGACY_THEMES[value] : value),
  z.enum(THEME_NAMES),
);

const isoDate = z.string().refine((value) => !Number.isNaN(Date.parse(value)), "invalid date");

export const MAX_ASSIGNEE_LENGTH = 80;

/** Strict YYYY-MM-DD calendar date check (rejects 2026-02-30, 2026-13-01, etc.). */
export function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  if (year === undefined || month === undefined || day === undefined) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

const optionalAssignee = z.string().trim().max(MAX_ASSIGNEE_LENGTH).optional();
const optionalDueOn = z
  .string()
  .refine((value) => value === "" || isValidIsoDate(value), "invalid due date")
  .optional();

const issueSchema = z
  .object({
    id: z.string().min(1),
    title: z.string().min(1),
    description: z.string(),
    status: z.enum(STATUSES),
    priority: z.enum(PRIORITIES),
    createdAt: isoDate,
    updatedAt: isoDate.optional(),
    assignee: optionalAssignee,
    dueOn: optionalDueOn,
    example: z.boolean(),
    checklist: z
      .array(
        z.object({
          id: z.string().min(1),
          text: z.string().trim().min(1).max(MAX_CHECKLIST_TEXT),
          done: z.boolean(),
        }),
      )
      .max(MAX_CHECKLIST_ITEMS)
      .optional(),
  })
  // Issues saved before ISS-04/ISS-06 may lack updatedAt, assignee, or dueOn: migrate on read, never drop them.
  .transform((issue) => {
    const next: Issue = {
      id: issue.id,
      title: issue.title,
      description: issue.description,
      status: issue.status,
      priority: issue.priority,
      createdAt: issue.createdAt,
      updatedAt: issue.updatedAt ?? issue.createdAt,
      example: issue.example,
    };
    if (issue.assignee) next.assignee = issue.assignee;
    if (issue.dueOn) next.dueOn = issue.dueOn;
    next.checklist = issue.checklist ?? [];
    return next;
  });

export const issuesSchema = z.array(issueSchema);

/** Reads and validates a value. Missing, corrupt or wrong-shaped data gives the fallback. */
export function readStored<T>(key: string, schema: z.ZodType<T>, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    const parsed = schema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : fallback;
  } catch {
    return fallback;
  }
}

/** Storage can be full or blocked; the app still works, it just forgets. */
export function writeStored(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* ignore */
  }
}

/**
 * Loads issues from storage. A missing key seeds the example list.
 * An explicit empty array is kept, so deleting every issue survives a reload.
 * Corrupt data falls back to the examples.
 */
export function readIssues(): Issue[] {
  try {
    const raw = localStorage.getItem(KEYS.issues);
    if (raw === null) return cloneExamples();
    const parsed = issuesSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : cloneExamples();
  } catch {
    return cloneExamples();
  }
}

/** ISS-28: returns false when the issues could not be saved, so the app can warn the user. */
export function writeIssues(issues: readonly Issue[]): boolean {
  try {
    localStorage.setItem(KEYS.issues, JSON.stringify(issues));
    return true;
  } catch {
    return false;
  }
}

export function preferredTheme(
  match: (query: string) => { matches: boolean } = (query) => window.matchMedia(query),
): ThemeName {
  return match("(prefers-color-scheme: dark)").matches ? "graphite" : "khaki";
}
