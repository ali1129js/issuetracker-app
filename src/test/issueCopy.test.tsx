import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../App";
import { formatCreatedAt } from "../lib/format";
import { formatIssueText } from "../lib/issueText";
import { KEYS } from "../lib/storage";
import type { Issue } from "../lib/types";

const CREATED = "2026-01-01T10:00:00.000Z";

function issue(id: string, title: string, extra: Partial<Issue> = {}): Issue {
  return {
    id,
    title,
    description: "",
    status: "open",
    priority: "medium",
    createdAt: CREATED,
    updatedAt: CREATED,
    assignee: "",
    dueOn: "",
    example: false,
    ...extra,
  };
}

const full = issue("a", "Fix login", {
  description: "Login fails on Safari.",
  status: "in-progress",
  priority: "high",
  assignee: "Sam",
  dueOn: "2026-02-01",
});
const bare = issue("b", "Write docs");

function card(title: string): HTMLElement {
  return screen.getByRole("article", { name: title });
}

function mockClipboard(writeText: ReturnType<typeof vi.fn>) {
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
}

describe("formatIssueText (ISS-25)", () => {
  it("writes title, Status, Priority, Assignee, Due, Created and description, one per line", () => {
    expect(formatIssueText(full)).toBe(
      [
        "Fix login",
        "Status: In Progress",
        "Priority: High",
        "Assignee: Sam",
        "Due: 2026-02-01",
        "Created: " + formatCreatedAt(CREATED),
        "Login fails on Safari.",
      ].join("\n"),
    );
  });

  it("leaves out Assignee, Due and description when they are not set", () => {
    expect(formatIssueText(bare)).toBe(
      [
        "Write docs",
        "Status: Open",
        "Priority: Medium",
        "Created: " + formatCreatedAt(CREATED),
      ].join("\n"),
    );
    expect(
      formatIssueText(issue("c", "Blank", { assignee: "  ", dueOn: " ", description: " " })),
    ).toBe(formatIssueText(issue("c", "Blank")));
  });

  it("does not change the issue", () => {
    const copy = { ...full };
    formatIssueText(full);
    expect(full).toEqual(copy);
  });
});

describe("Copy button on issue cards (ISS-25)", () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem(KEYS.issues, JSON.stringify([full, bare]));
  });

  it("shows a Copy button named with the title on each card, with an empty polite live region", () => {
    render(<App />);
    const button = within(card("Fix login")).getByRole("button", { name: "Copy issue: Fix login" });
    expect(button).toHaveTextContent("Copy");
    expect(
      within(card("Write docs")).getByRole("button", { name: "Copy issue: Write docs" }),
    ).toBeInTheDocument();
    const live = within(card("Fix login")).getByTestId("issue-copy-status");
    expect(live).toHaveAttribute("aria-live", "polite");
    expect(live).toHaveTextContent("");
  });

  it("copies that issue as plain text, shows Copied for 2 seconds and announces it", async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    mockClipboard(writeText);
    render(<App />);
    await user.click(screen.getByRole("button", { name: "Copy issue: Fix login" }));

    expect(writeText).toHaveBeenCalledTimes(1);
    expect(writeText).toHaveBeenCalledWith(formatIssueText(full));
    const login = card("Fix login");
    expect(within(login).getByRole("button", { name: "Copy issue: Fix login" })).toHaveTextContent(
      "Copied",
    );
    expect(within(login).getByTestId("issue-copy-status")).toHaveTextContent(
      "Copied issue: Fix login",
    );
    expect(within(card("Write docs")).getByTestId("issue-copy-status")).toHaveTextContent("");

    // Still "Copied" shortly before 2 seconds, back to "Copy" after 2 seconds.
    await new Promise((resolve) => setTimeout(resolve, 1200));
    expect(
      within(card("Fix login")).getByRole("button", { name: "Copy issue: Fix login" }),
    ).toHaveTextContent("Copied");
    await vi.waitFor(
      () =>
        expect(
          within(card("Fix login")).getByRole("button", { name: "Copy issue: Fix login" }),
        ).toHaveTextContent(/^Copy$/),
      { timeout: 2500 },
    );
  });

  it("shows a failure note on that card when the clipboard write fails", async () => {
    const user = userEvent.setup();
    mockClipboard(vi.fn().mockRejectedValue(new Error("denied")));
    render(<App />);
    await user.click(screen.getByRole("button", { name: "Copy issue: Write docs" }));

    const docs = card("Write docs");
    const note = within(docs).getByTestId("issue-copy-status");
    expect(note).toHaveTextContent("Could not copy issue: Write docs");
    expect(note).toHaveClass("issue-copy-status");
    expect(within(docs).getByRole("button", { name: "Copy issue: Write docs" })).toHaveTextContent(
      "Copy",
    );
  });
});
