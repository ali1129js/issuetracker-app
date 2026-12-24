import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { App } from "../App";
import { sortIssues } from "../lib/issues";
import { KEYS, sortSchema } from "../lib/storage";
import { SORT_LABELS, SORT_MODES } from "../lib/types";
import type { Issue } from "../lib/types";

function issue(id: string, title: string, updatedAt: string): Issue {
  return {
    id,
    title,
    description: "",
    status: "open",
    priority: "medium",
    createdAt: updatedAt,
    updatedAt,
    example: false,
  };
}

const sample: Issue[] = [
  issue("cherry", "cherry picker", "2026-01-01T10:00:00.000Z"),
  issue("banana", "Banana split", "2026-01-02T10:00:00.000Z"),
  issue("apple-old", "apple", "2026-01-03T10:00:00.000Z"),
  issue("apple-new", "Apple", "2026-01-04T10:00:00.000Z"),
  issue("zebra", "Zebra", "2026-01-05T10:00:00.000Z"),
];

describe("Title sort (ISS-22)", () => {
  it("adds the title mode with the label Title (A to Z)", () => {
    expect(SORT_MODES).toContain("title");
    expect(SORT_LABELS.title).toBe("Title (A to Z)");
  });

  it("orders by title A to Z, ignoring case, and does not change the input", () => {
    expect(sortIssues(sample, "title").map((i) => i.id)).toEqual([
      "apple-new",
      "apple-old",
      "banana",
      "cherry",
      "zebra",
    ]);
    expect(sample.map((i) => i.id)).toEqual([
      "cherry",
      "banana",
      "apple-old",
      "apple-new",
      "zebra",
    ]);
  });

  it("falls back to newest first when titles are equal ignoring case", () => {
    expect(
      sortIssues(sample, "title")
        .filter((i) => i.title.toLowerCase() === "apple")
        .map((i) => i.id),
    ).toEqual(["apple-new", "apple-old"]);
  });

  it("accepts a saved title sort and still falls back safely for unknown values", () => {
    expect(sortSchema.parse("title")).toBe("title");
    expect(sortSchema.safeParse("title-desc").success).toBe(false);
  });
});

describe("Title sort in the app (ISS-22)", () => {
  beforeEach(() => localStorage.clear());

  it("offers the option in Sort by, sorts the list and keeps it after a reload", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<App />);
    const select = screen.getByRole("combobox", { name: "Sort by" });
    expect(within(select).getByRole("option", { name: "Title (A to Z)" })).toBeInTheDocument();
    await user.selectOptions(select, "title");
    expect(select).toHaveValue("title");
    expect(JSON.parse(localStorage.getItem(KEYS.sort) ?? '""')).toBe("title");

    const titles = screen
      .getAllByRole("heading", { level: 3 })
      .map((h) => h.textContent ?? "")
      .filter((t) => t.length > 0);
    const sorted = [...titles].sort((a, b) =>
      a.localeCompare(b, undefined, { sensitivity: "accent" }),
    );
    expect(titles.length).toBeGreaterThan(1);
    expect(titles).toEqual(sorted);
    unmount();

    render(<App />);
    expect(screen.getByRole("combobox", { name: "Sort by" })).toHaveValue("title");
  });
});
