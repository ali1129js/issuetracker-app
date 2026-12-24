import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { App } from "../App";
import { sortIssues } from "../lib/issues";
import { KEYS, sortSchema } from "../lib/storage";
import { SORT_LABELS, SORT_MODES } from "../lib/types";
import type { Issue } from "../lib/types";

function issue(id: string, updatedAt: string, dueOn?: string): Issue {
  return {
    id,
    title: `Issue ${id}`,
    description: "",
    status: "open",
    priority: "medium",
    createdAt: updatedAt,
    updatedAt,
    example: false,
    ...(dueOn ? { dueOn } : {}),
  };
}

const sample: Issue[] = [
  issue("none-old", "2026-01-01T10:00:00.000Z"),
  issue("late", "2026-01-02T10:00:00.000Z", "2026-03-20"),
  issue("soon", "2026-01-03T10:00:00.000Z", "2026-01-05"),
  issue("none-new", "2026-01-04T10:00:00.000Z"),
  issue("mid", "2026-01-05T10:00:00.000Z", "2026-02-10"),
];

describe("Due date sort (ISS-20)", () => {
  it("adds the due mode with the label Due date (soonest first)", () => {
    expect(SORT_MODES).toContain("due");
    expect(SORT_LABELS.due).toBe("Due date (soonest first)");
  });

  it("orders by due date, soonest first, with issues without a due date last", () => {
    expect(sortIssues(sample, "due").map((i) => i.id)).toEqual([
      "soon",
      "mid",
      "late",
      "none-new",
      "none-old",
    ]);
  });

  it("breaks a due-date tie with newest first and does not change the input", () => {
    const tie = [
      issue("older", "2026-01-01T10:00:00.000Z", "2026-02-01"),
      issue("newer", "2026-01-09T10:00:00.000Z", "2026-02-01"),
    ];
    expect(sortIssues(tie, "due").map((i) => i.id)).toEqual(["newer", "older"]);
    expect(tie.map((i) => i.id)).toEqual(["older", "newer"]);
  });

  it("accepts a saved due sort and still falls back safely for unknown values", () => {
    expect(sortSchema.parse("due")).toBe("due");
    expect(sortSchema.safeParse("due-latest").success).toBe(false);
  });
});

describe("Due date sort in the app (ISS-20)", () => {
  beforeEach(() => localStorage.clear());

  it("offers the option in Sort by and keeps it after a reload", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<App />);
    const select = screen.getByRole("combobox", { name: "Sort by" });
    expect(
      within(select).getByRole("option", { name: "Due date (soonest first)" }),
    ).toBeInTheDocument();
    await user.selectOptions(select, "due");
    expect(select).toHaveValue("due");
    expect(JSON.parse(localStorage.getItem(KEYS.sort) ?? '""')).toBe("due");
    unmount();

    render(<App />);
    expect(screen.getByRole("combobox", { name: "Sort by" })).toHaveValue("due");
  });
});
