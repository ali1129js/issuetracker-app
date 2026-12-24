import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { App } from "../App";
import { computeIssueStats } from "../lib/issueStats";
import { createIssue } from "../lib/issues";
import { KEYS } from "../lib/storage";
import type { Issue, IssueDraft } from "../lib/types";

const FIXED_NOW = new Date("2026-04-10T12:00:00.000Z");

function make(id: string, draft: Partial<IssueDraft> & { title: string }): Issue {
  return createIssue(
    { description: "", status: "open", priority: "medium", ...draft },
    { now: FIXED_NOW, id },
  );
}

const issues: Issue[] = [
  make("a", { title: "Alpha", status: "open", priority: "high", dueOn: "2026-04-01" }),
  make("b", { title: "Beta", status: "in-progress", priority: "medium", dueOn: "2026-04-09" }),
  make("c", { title: "Gamma", status: "done", priority: "low", dueOn: "2026-04-02" }),
  make("d", { title: "Delta", status: "open", priority: "low" }),
];

afterEach(() => {
  localStorage.clear();
  window.history.replaceState(null, "", "/");
});

describe("computeIssueStats (ISS-19)", () => {
  it("returns zeros for an empty list", () => {
    expect(computeIssueStats([], FIXED_NOW)).toEqual({
      total: 0,
      byStatus: { open: 0, "in-progress": 0, done: 0 },
      notDone: 0,
      byPriority: { high: 0, medium: 0, low: 0 },
      overdue: 0,
    });
  });

  it("counts status, priority and overdue, and never counts done issues as overdue", () => {
    expect(computeIssueStats(issues, FIXED_NOW)).toEqual({
      total: 4,
      byStatus: { open: 2, "in-progress": 1, done: 1 },
      notDone: 3,
      byPriority: { high: 1, medium: 1, low: 2 },
      overdue: 2,
    });
  });
});

describe("filtered issue stats strip (ISS-19)", () => {
  function statValue(label: string): string {
    const strip = screen.getByTestId("issue-stats");
    const term = within(strip).getByText(label, { selector: "dt" });
    return term.parentElement?.querySelector("dd")?.textContent ?? "";
  }

  it("summarizes all issues and updates when a filter changes", async () => {
    localStorage.setItem(KEYS.issues, JSON.stringify(issues));
    const user = userEvent.setup();
    render(<App now={() => FIXED_NOW} />);

    expect(screen.getByLabelText("Filtered issue stats")).toBe(screen.getByTestId("issue-stats"));
    expect(statValue("Shown")).toBe("4");
    expect(statValue("Open")).toBe("2");
    expect(statValue("In progress")).toBe("1");
    expect(statValue("Closed")).toBe("1");
    expect(statValue("High")).toBe("1");
    expect(statValue("Low")).toBe("2");
    expect(statValue("Overdue")).toBe("2");

    await user.selectOptions(screen.getByRole("combobox", { name: "Status" }), "done");
    expect(statValue("Shown")).toBe("1");
    expect(statValue("Open")).toBe("0");
    expect(statValue("Closed")).toBe("1");
    expect(statValue("Overdue")).toBe("0");

    await user.selectOptions(screen.getByRole("combobox", { name: "Status" }), "all");
    await user.selectOptions(screen.getByRole("combobox", { name: "Priority" }), "low");
    expect(statValue("Shown")).toBe("2");
    expect(statValue("Low")).toBe("2");
    expect(statValue("High")).toBe("0");
  });

  it("sits above the issue list", () => {
    localStorage.setItem(KEYS.issues, JSON.stringify(issues));
    render(<App now={() => FIXED_NOW} />);
    const strip = screen.getByTestId("issue-stats");
    const list = screen.getByRole("list");
    expect(strip.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
