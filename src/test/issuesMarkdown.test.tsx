import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "../App";
import { escapeMarkdownCell, issuesToMarkdown } from "../lib/issuesMarkdown";
import type { Issue } from "../lib/types";

const sampleIssues: Issue[] = [
  {
    id: "1",
    title: "Fix | pipe\nbreak in parser",
    description: "Details",
    status: "in-progress",
    priority: "high",
    createdAt: "2026-10-10T09:00:00.000Z",
    updatedAt: "2026-10-10T09:00:00.000Z",
    assignee: "Ali",
    dueOn: "2026-10-20",
    example: false,
  },
  {
    id: "2",
    title: "Add docs",
    description: "",
    status: "open",
    priority: "low",
    createdAt: "2026-10-11T10:00:00.000Z",
    updatedAt: "2026-10-11T10:00:00.000Z",
    assignee: "",
    dueOn: "",
    example: false,
  },
];

afterEach(() => {
  window.localStorage.clear();
  window.history.replaceState(null, "", "/");
  vi.restoreAllMocks();
});

describe("issuesToMarkdown", () => {
  it("escapes pipes, backslashes, and newlines", () => {
    expect(escapeMarkdownCell("A | B\nC\\D")).toBe("A \\| B C\\\\D");
  });

  it("formats issues as a Markdown table preserving order and optional dashes", () => {
    const md = issuesToMarkdown(sampleIssues);
    expect(md).toContain("# Issues (2)");
    expect(md).toContain("| Title | Status | Priority | Assignee | Due | Created |");
    expect(md).toContain(
      "| Fix \\| pipe break in parser | In Progress | High | Ali | 2026-10-20 |",
    );
    expect(md).toContain("| Add docs | Open | Low | — | — |");
  });

  it("handles empty issue lists cleanly", () => {
    const md = issuesToMarkdown([]);
    expect(md).toContain("# Issues (0)");
    expect(md).toContain("No issues match the current filters.");
  });
});

describe("Toolbar Copy as Markdown", () => {
  it("copies filtered issues and announces polite status", async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    render(<App />);
    await user.click(screen.getByRole("button", { name: "Copy as Markdown" }));
    expect(writeText).toHaveBeenCalledTimes(1);
    expect(writeText.mock.calls[0]?.[0]).toContain("# Issues (");
    expect(screen.getByRole("status")).toHaveTextContent("Copied filtered issues as Markdown.");
  });

  it("announces failure gracefully when clipboard write rejects", async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockRejectedValue(new Error("denied"));
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    render(<App />);
    await user.click(screen.getByRole("button", { name: "Copy as Markdown" }));
    expect(screen.getByRole("status")).toHaveTextContent("Could not copy issues.");
  });
});
