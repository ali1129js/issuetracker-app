import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { App } from "../App";
import { setIssueStatus } from "../lib/issues";
import { KEYS } from "../lib/storage";
import type { Issue, Status } from "../lib/types";

const CREATED = "2026-01-01T10:00:00.000Z";
const LATER = new Date("2026-03-05T08:30:00.000Z");

function issue(id: string, title: string, status: Status): Issue {
  return {
    id,
    title,
    description: "Some text",
    status,
    priority: "high",
    createdAt: CREATED,
    updatedAt: CREATED,
    assignee: "Sam",
    dueOn: "2026-02-01",
    example: false,
  };
}

const sample: Issue[] = [
  issue("a", "Fix login", "open"),
  issue("b", "Write docs", "in-progress"),
  issue("c", "Ship release", "done"),
];

function seed() {
  localStorage.setItem(KEYS.issues, JSON.stringify(sample));
}

function saved(): Issue[] {
  return JSON.parse(localStorage.getItem(KEYS.issues) ?? "[]") as Issue[];
}

function card(title: string): HTMLElement {
  return screen.getByRole("article", { name: title });
}

describe("setIssueStatus (ISS-23)", () => {
  it("changes only the status and updatedAt, through the edit path", () => {
    const next = setIssueStatus(sample[0]!, "done", { now: LATER });
    expect(next).toEqual({
      ...sample[0]!,
      status: "done",
      checklist: [],
      updatedAt: LATER.toISOString(),
    });
    expect(sample[0]!.status).toBe("open");
  });
});

describe("Mark done / Reopen on issue cards (ISS-23)", () => {
  beforeEach(() => localStorage.clear());

  it("shows Mark done for open and in-progress issues and Reopen for done ones, named with the title", () => {
    seed();
    render(<App now={() => LATER} />);
    expect(
      within(card("Fix login")).getByRole("button", { name: "Mark done: Fix login" }),
    ).toHaveTextContent("Mark done");
    expect(
      within(card("Write docs")).getByRole("button", { name: "Mark done: Write docs" }),
    ).toBeInTheDocument();
    expect(
      within(card("Ship release")).getByRole("button", { name: "Reopen: Ship release" }),
    ).toHaveTextContent("Reopen");
    expect(screen.queryByTestId("done-status")).toBeNull();
  });

  it("marks an open issue done, refreshes updatedAt, saves it and announces it politely", async () => {
    const user = userEvent.setup();
    seed();
    render(<App now={() => LATER} />);
    await user.click(screen.getByRole("button", { name: "Mark done: Fix login" }));

    const updated = card("Fix login");
    expect(within(updated).getByText("Done")).toBeInTheDocument();
    expect(within(updated).getByRole("button", { name: "Reopen: Fix login" })).toBeInTheDocument();
    const status = screen.getByTestId("done-status");
    expect(status).toHaveAttribute("role", "status");
    expect(status).toHaveAttribute("aria-live", "polite");
    expect(status).toHaveTextContent("Marked done: Fix login");

    const stored = saved().find((i) => i.id === "a")!;
    expect(stored.status).toBe("done");
    expect(stored.updatedAt).toBe(LATER.toISOString());
    expect(stored.createdAt).toBe(CREATED);
    expect(stored.assignee).toBe("Sam");
    expect(stored.dueOn).toBe("2026-02-01");
    expect(stored.description).toBe("Some text");
    // Other issues are untouched.
    expect(saved().find((i) => i.id === "b")).toEqual({ ...sample[1], checklist: [] });
  });

  it("marks an in-progress issue done as well", async () => {
    const user = userEvent.setup();
    seed();
    render(<App now={() => LATER} />);
    await user.click(screen.getByRole("button", { name: "Mark done: Write docs" }));
    expect(saved().find((i) => i.id === "b")!.status).toBe("done");
    expect(screen.getByTestId("done-status")).toHaveTextContent("Marked done: Write docs");
  });

  it("reopens a done issue by setting it to open, refreshes updatedAt and saves it", async () => {
    const user = userEvent.setup();
    seed();
    render(<App now={() => LATER} />);
    await user.click(screen.getByRole("button", { name: "Reopen: Ship release" }));

    const updated = card("Ship release");
    expect(within(updated).getByText("Open")).toBeInTheDocument();
    expect(
      within(updated).getByRole("button", { name: "Mark done: Ship release" }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("done-status")).toHaveTextContent("Reopened: Ship release");

    const stored = saved().find((i) => i.id === "c")!;
    expect(stored.status).toBe("open");
    expect(stored.updatedAt).toBe(LATER.toISOString());
  });

  it("keeps the change after a reload", async () => {
    const user = userEvent.setup();
    seed();
    const { unmount } = render(<App now={() => LATER} />);
    await user.click(screen.getByRole("button", { name: "Mark done: Fix login" }));
    unmount();
    render(<App now={() => LATER} />);
    expect(
      within(card("Fix login")).getByRole("button", { name: "Reopen: Fix login" }),
    ).toBeInTheDocument();
  });
});
