import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { App } from "../App";
import { createIssue, filterIssues, isDueThisWeek, isOverdue } from "../lib/issues";
import { EMPTY_FILTERS } from "../lib/types";

const FIXED_NOW = new Date("2026-04-10T12:00:00.000Z");

afterEach(() => {
  localStorage.clear();
});

describe("overdue and due-this-week helpers with injected clock (ISS-07)", () => {
  const pastOpen = createIssue(
    { title: "Past open", description: "", status: "open", priority: "high", dueOn: "2026-04-09" },
    { now: FIXED_NOW, id: "past-open" },
  );
  const pastDone = createIssue(
    { title: "Past done", description: "", status: "done", priority: "low", dueOn: "2026-04-01" },
    { now: FIXED_NOW, id: "past-done" },
  );
  const dueToday = createIssue(
    {
      title: "Due today",
      description: "",
      status: "open",
      priority: "medium",
      dueOn: "2026-04-10",
    },
    { now: FIXED_NOW, id: "due-today" },
  );
  const dueIn7 = createIssue(
    {
      title: "Due in 7d",
      description: "",
      status: "in-progress",
      priority: "medium",
      dueOn: "2026-04-17",
    },
    { now: FIXED_NOW, id: "due-7" },
  );
  const dueIn8 = createIssue(
    { title: "Due in 8d", description: "", status: "open", priority: "low", dueOn: "2026-04-18" },
    { now: FIXED_NOW, id: "due-8" },
  );
  const noDue = createIssue(
    { title: "No due", description: "", status: "open", priority: "low" },
    { now: FIXED_NOW, id: "no-due" },
  );

  const all = [pastOpen, pastDone, dueToday, dueIn7, dueIn8, noDue];

  it("identifies overdue and due-this-week issues excluding done rows", () => {
    expect(isOverdue(pastOpen, FIXED_NOW)).toBe(true);
    expect(isOverdue(pastDone, FIXED_NOW)).toBe(false);
    expect(isOverdue(dueToday, FIXED_NOW)).toBe(false);

    expect(isDueThisWeek(dueToday, FIXED_NOW)).toBe(true);
    expect(isDueThisWeek(dueIn7, FIXED_NOW)).toBe(true);
    expect(isDueThisWeek(dueIn8, FIXED_NOW)).toBe(false);
    expect(isDueThisWeek(pastOpen, FIXED_NOW)).toBe(false);
    expect(isDueThisWeek(noDue, FIXED_NOW)).toBe(false);
  });

  it("filters by overdue and due-this-week deterministically", () => {
    expect(
      filterIssues(all, { ...EMPTY_FILTERS, due: "overdue" }, FIXED_NOW).map((i) => i.id),
    ).toEqual(["past-open"]);
    expect(
      filterIssues(all, { ...EMPTY_FILTERS, due: "due-this-week" }, FIXED_NOW).map((i) => i.id),
    ).toEqual(["due-today", "due-7"]);
  });
});

describe("form, list display, clearing, and due filters in App (ISS-07)", () => {
  it("sets and clears assignee and due date via the form and filters with injected clock", async () => {
    const user = userEvent.setup();
    render(<App now={() => FIXED_NOW} />);

    // Create an overdue issue with assignee
    await user.click(screen.getByRole("button", { name: "New issue" }));
    await user.type(screen.getByLabelText("Title"), "Fix billing cron");
    await user.type(screen.getByRole("textbox", { name: "Assignee" }), "Sam");
    await user.type(screen.getByLabelText("Due date"), "2026-04-08");
    await user.click(screen.getByRole("button", { name: "Create issue" }));

    const billingCard = screen.getByRole("article", { name: "Fix billing cron" });
    expect(within(billingCard).getByText("Assigned: Sam")).toBeInTheDocument();
    expect(within(billingCard).getByText("Due 2026-04-08")).toBeInTheDocument();
    expect(within(billingCard).getByText("Overdue")).toBeInTheDocument();

    // Create a due-this-week issue
    await user.click(screen.getByRole("button", { name: "New issue" }));
    await user.type(screen.getByLabelText("Title"), "Ship release notes");
    await user.type(screen.getByRole("textbox", { name: "Assignee" }), "Nora");
    await user.type(screen.getByLabelText("Due date"), "2026-04-14");
    await user.click(screen.getByRole("button", { name: "Create issue" }));

    // Filter: Overdue
    const dueSelect = screen.getByLabelText("Due");
    await user.selectOptions(dueSelect, "overdue");
    expect(screen.getByRole("article", { name: "Fix billing cron" })).toBeInTheDocument();
    expect(screen.queryByRole("article", { name: "Ship release notes" })).not.toBeInTheDocument();

    // Filter: Due this week
    await user.selectOptions(dueSelect, "due-this-week");
    expect(screen.getByRole("article", { name: "Ship release notes" })).toBeInTheDocument();
    expect(screen.queryByRole("article", { name: "Fix billing cron" })).not.toBeInTheDocument();

    // Reset filter and edit to clear both fields
    await user.selectOptions(dueSelect, "all");
    const editCard = screen.getByRole("article", { name: "Fix billing cron" });
    await user.click(within(editCard).getByRole("button", { name: "Edit" }));
    await user.click(screen.getByRole("button", { name: "Clear assignee" }));
    await user.click(screen.getByRole("button", { name: "Clear due date" }));
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    const updatedCard = screen.getByRole("article", { name: "Fix billing cron" });
    expect(within(updatedCard).queryByText(/Assigned:/)).not.toBeInTheDocument();
    expect(within(updatedCard).queryByText(/Due /)).not.toBeInTheDocument();
  });
});
