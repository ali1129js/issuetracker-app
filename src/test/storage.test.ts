import { isValidIsoDate, issuesSchema } from "../lib/storage";
import { describe, expect, it } from "vitest";
import { EXAMPLE_ISSUES } from "../lib/issues";
import {
  KEYS,
  preferredTheme,
  readIssues,
  readStored,
  themeSchema,
  writeIssues,
} from "../lib/storage";

describe("readIssues", () => {
  it("seeds examples when storage is empty", () => {
    expect(readIssues()).toEqual(EXAMPLE_ISSUES);
  });

  it("keeps an explicit empty list, so deleting everything survives a reload", () => {
    writeIssues([]);
    expect(readIssues()).toEqual([]);
  });

  it("returns saved issues when the data is valid", () => {
    const custom = [
      {
        id: "a",
        title: "Saved issue",
        description: "From storage",
        status: "open" as const,
        priority: "low" as const,
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-02T00:00:00.000Z",
        example: false,
      },
    ];
    writeIssues(custom);
    expect(readIssues()).toEqual(custom.map((i) => ({ ...i, checklist: [] })));
  });

  it("migrates issues saved without updatedAt: updatedAt equals createdAt (ISS-04)", () => {
    const old = {
      id: "old",
      title: "Saved before ISS-04",
      description: "",
      status: "open",
      priority: "medium",
      createdAt: "2026-02-01T08:00:00.000Z",
      example: false,
    };
    localStorage.setItem(KEYS.issues, JSON.stringify([old]));
    expect(readIssues()).toEqual([
      { ...old, checklist: [], updatedAt: "2026-02-01T08:00:00.000Z" },
    ]);
  });

  it("falls back to examples when the data is corrupt or the wrong shape", () => {
    localStorage.setItem(KEYS.issues, "{not json");
    expect(readIssues()).toEqual(EXAMPLE_ISSUES);
    localStorage.setItem(KEYS.issues, JSON.stringify([{ title: "missing fields" }]));
    expect(readIssues()).toEqual(EXAMPLE_ISSUES);
  });
});

describe("readStored", () => {
  it("returns the fallback for a missing or invalid theme", () => {
    expect(readStored(KEYS.theme, themeSchema, "khaki")).toBe("khaki");
    localStorage.setItem(KEYS.theme, JSON.stringify("neon"));
    expect(readStored(KEYS.theme, themeSchema, "khaki")).toBe("khaki");
    localStorage.setItem(KEYS.theme, JSON.stringify("midnight"));
    expect(readStored(KEYS.theme, themeSchema, "khaki")).toBe("midnight");
  });

  it("maps the old light, dark and darkgrey values onto gloss themes", () => {
    localStorage.setItem(KEYS.theme, JSON.stringify("light"));
    expect(readStored(KEYS.theme, themeSchema, "khaki")).toBe("khaki");
    localStorage.setItem(KEYS.theme, JSON.stringify("dark"));
    expect(readStored(KEYS.theme, themeSchema, "khaki")).toBe("graphite");
    localStorage.setItem(KEYS.theme, JSON.stringify("darkgrey"));
    expect(readStored(KEYS.theme, themeSchema, "khaki")).toBe("graphite");
  });
});

describe("preferredTheme", () => {
  it("follows the operating system", () => {
    expect(preferredTheme((query) => ({ matches: query.includes("dark") }))).toBe("graphite");
    expect(preferredTheme(() => ({ matches: false }))).toBe("khaki");
  });
});

describe("optional assignee and dueOn schema and migration (ISS-06)", () => {
  const baseRow = {
    id: "legacy-1",
    title: "Legacy row",
    description: "Saved before ISS-06",
    status: "open" as const,
    priority: "medium" as const,
    createdAt: "2026-03-10T10:00:00.000Z",
    updatedAt: "2026-03-10T10:00:00.000Z",
    example: false,
  };

  it("migrates legacy rows missing assignee and dueOn without dropping them", () => {
    localStorage.setItem(KEYS.issues, JSON.stringify([baseRow]));
    const loaded = readIssues();
    expect(loaded).toHaveLength(1);
    expect(loaded[0]?.assignee).toBeUndefined();
    expect(loaded[0]?.dueOn).toBeUndefined();
  });

  it("accepts valid assignee, valid ISO dueOn, and empty dueOn", () => {
    const valid = issuesSchema.safeParse([
      { ...baseRow, assignee: "  Alex  ", dueOn: "2026-12-31" },
      { ...baseRow, id: "empty-due", assignee: "", dueOn: "" },
    ]);
    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data[0]?.assignee).toBe("Alex");
      expect(valid.data[0]?.dueOn).toBe("2026-12-31");
      expect(valid.data[1]?.assignee).toBeUndefined();
      expect(valid.data[1]?.dueOn).toBeUndefined();
    }
  });

  it("rejects invalid calendar dates and non-ISO date strings", () => {
    expect(isValidIsoDate("2026-02-28")).toBe(true);
    expect(isValidIsoDate("2024-02-29")).toBe(true);
    expect(isValidIsoDate("2026-02-29")).toBe(false);
    expect(isValidIsoDate("2026-02-30")).toBe(false);
    expect(isValidIsoDate("2026-13-01")).toBe(false);
    expect(isValidIsoDate("31.12.2026")).toBe(false);
    expect(isValidIsoDate("not-a-date")).toBe(false);

    for (const bad of ["2026-02-30", "2026-13-01", "12/31/2026", "tomorrow"]) {
      const parsed = issuesSchema.safeParse([{ ...baseRow, dueOn: bad }]);
      expect(parsed.success).toBe(false);
    }
  });
});
