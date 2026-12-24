import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { App } from "../App";
import { sortIssues } from "../lib/issues";
import { KEYS, sortSchema } from "../lib/storage";
import { SORT_LABELS, SORT_MODES } from "../lib/types";
import type { Issue } from "../lib/types";

function issue(id: string, createdAt: string, updatedAt = createdAt): Issue {
  return {
    id,
    title: id,
    description: "",
    status: "open",
    priority: "medium",
    createdAt,
    updatedAt,
    example: false,
  };
}

const sample: Issue[] = [
  issue("c", "2026-01-03T10:00:00.000Z"),
  issue("tie-b", "2026-01-02T10:00:00.000Z"),
  issue("a", "2026-01-01T10:00:00.000Z", "2026-02-01T10:00:00.000Z"),
  issue("tie-a", "2026-01-02T10:00:00.000Z"),
];

describe("Oldest first sort (ISS-24)", () => {
  it("adds the oldest mode with the label Oldest first", () => {
    expect(SORT_MODES).toContain("oldest");
    expect(SORT_LABELS.oldest).toBe("Oldest first");
  });

  it("orders by createdAt ascending, ignores edits, and does not change the input", () => {
    expect(sortIssues(sample, "oldest").map((i) => i.id)).toEqual(["a", "tie-a", "tie-b", "c"]);
    expect(sample.map((i) => i.id)).toEqual(["c", "tie-b", "a", "tie-a"]);
  });

  it("falls back to id ascending when createdAt is equal", () => {
    expect(
      sortIssues([...sample].reverse(), "oldest")
        .filter((i) => i.createdAt === "2026-01-02T10:00:00.000Z")
        .map((i) => i.id),
    ).toEqual(["tie-a", "tie-b"]);
  });

  it("accepts a saved oldest sort and still falls back safely for unknown values", () => {
    expect(sortSchema.parse("oldest")).toBe("oldest");
    expect(sortSchema.safeParse("oldest-first").success).toBe(false);
  });
});

describe("Oldest first sort in the app (ISS-24)", () => {
  beforeEach(() => localStorage.clear());

  it("offers the option in Sort by, sorts the list and keeps it after a reload", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<App />);
    const select = screen.getByRole("combobox", { name: "Sort by" });
    expect(within(select).getByRole("option", { name: "Oldest first" })).toBeInTheDocument();
    await user.selectOptions(select, "oldest");
    expect(select).toHaveValue("oldest");
    expect(JSON.parse(localStorage.getItem(KEYS.sort) ?? '""')).toBe("oldest");

    const byCreation = () =>
      screen
        .getAllByRole("heading", { level: 3 })
        .map((h) => h.textContent ?? "")
        .filter((t) => t.length > 0);
    const oldest = byCreation();
    expect(oldest.length).toBeGreaterThan(1);

    await user.selectOptions(select, "newest");
    const newest = byCreation();
    expect(newest).not.toEqual(oldest);
    await user.selectOptions(select, "oldest");
    expect(byCreation()).toEqual(oldest);
    unmount();

    render(<App />);
    expect(screen.getByRole("combobox", { name: "Sort by" })).toHaveValue("oldest");
    expect(byCreation()).toEqual(oldest);
  });
});
