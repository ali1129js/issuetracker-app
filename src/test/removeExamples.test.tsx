import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "../App";
import { EXAMPLE_ISSUES, removeExampleIssues } from "../lib/issues";
import { KEYS } from "../lib/storage";
import type { Issue } from "../lib/types";

function own(id: string, title: string): Issue {
  return {
    id,
    title,
    description: "My own issue",
    status: "open",
    priority: "medium",
    createdAt: "2026-01-01T10:00:00.000Z",
    updatedAt: "2026-01-01T10:00:00.000Z",
    assignee: "Sam",
    example: false,
  };
}

const ex1: Issue = { ...EXAMPLE_ISSUES[0]!, title: "Edited example issue" };
const ex2 = EXAMPLE_ISSUES[1]!;
const mine1 = own("z", "Zeta own issue");
const mine2 = own("a", "Alpha own issue");
const mixed = [mine1, ex1, mine2, ex2];

function store(issues: readonly Issue[]) {
  localStorage.setItem(KEYS.issues, JSON.stringify(issues));
}
const raw = () => localStorage.getItem(KEYS.issues);
const removeButton = () => screen.getByRole("button", { name: /^Remove example issues/ });
const card = (title: string) => screen.getByRole("article", { name: title });

function confirmRemoval() {
  fireEvent.click(removeButton());
  fireEvent.click(
    within(screen.getByRole("dialog", { name: "Remove example issues?" })).getByRole("button", {
      name: "Remove examples",
    }),
  );
}

afterEach(() => vi.restoreAllMocks());

describe("ISS-29 remove all example issues", () => {
  it("removes every example in one save and keeps own issues unchanged and in order", () => {
    store(mixed);
    expect(removeExampleIssues(mixed)).toEqual([mine1, mine2]);
    expect(removeExampleIssues(mixed)[0]).toBe(mine1);
    render(<App />);
    const toolbar = screen.getByRole("searchbox", { name: "Search issues" }).closest(".toolbar");
    expect(toolbar?.nextElementSibling).toContainElement(removeButton());
    expect(removeButton()).toHaveAccessibleName("Remove example issues (2)");

    const save = vi.spyOn(Storage.prototype, "setItem");
    fireEvent.click(removeButton());
    const dialog = screen.getByRole("dialog", { name: "Remove example issues?" });
    expect(dialog).toHaveTextContent(
      "2 example issues will be removed, including any you edited. Your own issues stay. This cannot be undone.",
    );
    expect(JSON.parse(raw()!)).toEqual(mixed);
    fireEvent.click(within(dialog).getByRole("button", { name: "Remove examples" }));

    expect(save.mock.calls.filter(([key]) => key === KEYS.issues)).toHaveLength(1);
    expect(JSON.parse(raw()!)).toEqual([mine1, mine2].map((i) => ({ ...i, checklist: [] })));
    expect(screen.queryByRole("article", { name: ex1.title })).toBeNull();
    expect(screen.queryByRole("article", { name: ex2.title })).toBeNull();
    expect(card(mine1.title)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Remove example issues/ })).toBeNull();
    const status = screen.getByText("Removed 2 example issues.");
    expect(status).toHaveAttribute("aria-live", "polite");
    expect(screen.getByRole("searchbox", { name: "Search issues" })).toHaveFocus();
  });

  it("counts hidden examples when filters match nothing", () => {
    render(<App />);
    fireEvent.change(screen.getByRole("searchbox", { name: "Search issues" }), {
      target: { value: "no issue matches this" },
    });
    expect(screen.getByText("No matching issues")).toBeInTheDocument();
    expect(removeButton()).toHaveAccessibleName("Remove example issues (5)");
    confirmRemoval();
    expect(JSON.parse(raw()!)).toEqual([]);
    expect(screen.getByText("Removed 5 example issues.")).toBeInTheDocument();
  });

  it("uses singular wording for one example", () => {
    store([mine1, ex1]);
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Remove example issues (1)" }));
    const dialog = screen.getByRole("dialog", { name: "Remove example issues?" });
    expect(dialog).toHaveTextContent(
      "1 example issue will be removed, even if you edited it. Your own issues stay. This cannot be undone.",
    );
    fireEvent.click(within(dialog).getByRole("button", { name: "Remove examples" }));
    expect(screen.getByText("Removed 1 example issue.")).toBeInTheDocument();
  });

  it.each(["Cancel", "Escape"])(
    "%s changes nothing and returns focus to the button",
    async (how) => {
      const user = userEvent.setup();
      store(mixed);
      render(<App />);
      await user.click(removeButton());
      if (how === "Escape") await user.keyboard("{Escape}");
      else
        await user.click(
          within(screen.getByRole("dialog")).getByRole("button", { name: "Cancel" }),
        );
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(JSON.parse(raw()!)).toEqual(mixed);
      expect(card(ex1.title)).toBeInTheDocument();
      expect(removeButton()).toHaveFocus();
      expect(screen.queryByText(/^Removed /)).toBeNull();
    },
  );

  it("closes the editor when the edited issue is an example", () => {
    store(mixed);
    render(<App />);
    fireEvent.click(within(card(ex1.title)).getByRole("button", { name: "Edit" }));
    expect(screen.getByRole("form", { name: "Edit issue" })).toBeInTheDocument();
    confirmRemoval();
    expect(screen.queryByRole("form")).toBeNull();
    expect(screen.getByRole("searchbox", { name: "Search issues" })).toHaveFocus();
  });

  it("keeps an open edit of an own issue with its unsaved input", () => {
    store(mixed);
    render(<App />);
    fireEvent.click(within(card(mine1.title)).getByRole("button", { name: "Edit" }));
    const title = within(screen.getByRole("form", { name: "Edit issue" })).getByLabelText("Title");
    fireEvent.change(title, { target: { value: "Unsaved own edit" } });
    confirmRemoval();
    expect(
      within(screen.getByRole("form", { name: "Edit issue" })).getByLabelText("Title"),
    ).toHaveValue("Unsaved own edit");
  });

  it("keeps a new-issue form with its unsaved input", () => {
    store(mixed);
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: /New issue/ }));
    const title = within(screen.getByRole("form", { name: "New issue" })).getByLabelText("Title");
    fireEvent.change(title, { target: { value: "Unsaved new issue" } });
    confirmRemoval();
    expect(
      within(screen.getByRole("form", { name: "New issue" })).getByLabelText("Title"),
    ).toHaveValue("Unsaved new issue");
  });

  it.each([
    { name: "own issues remain", initial: mixed, remaining: [mine1, mine2] },
    { name: "no issues remain", initial: [...EXAMPLE_ISSUES], remaining: [] as Issue[] },
  ])("does not bring examples back after a reload when $name", ({ initial, remaining }) => {
    store(initial);
    const first = render(<App />);
    confirmRemoval();
    first.unmount();
    render(<App />);
    expect(JSON.parse(raw()!)).toEqual(remaining.map((i) => ({ ...i, checklist: [] })));
    expect(screen.queryAllByRole("article")).toHaveLength(remaining.length);
    expect(screen.queryByRole("button", { name: /^Remove example issues/ })).toBeNull();
    if (remaining.length === 0) expect(screen.getByText("No issues yet")).toBeInTheDocument();
  });

  it("shows the existing warning when saving fails", () => {
    store(mixed);
    render(<App />);
    const original = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, key, value) {
      if (key === KEYS.issues) throw new DOMException("Full", "QuotaExceededError");
      original.call(this, key, value);
    });
    confirmRemoval();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Your changes could not be saved in this browser. Export a backup to keep them.",
    );
    expect(screen.queryByRole("article", { name: ex1.title })).toBeNull();
    expect(JSON.parse(raw()!)).toEqual(mixed);
  });
});
