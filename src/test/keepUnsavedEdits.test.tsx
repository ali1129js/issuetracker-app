import { StrictMode } from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { App } from "../App";
import { KEYS } from "../lib/storage";
import type { Issue, Status } from "../lib/types";

const CREATED = "2026-01-01T10:00:00.000Z";
function issue(id: string, title: string, status: Status = "open"): Issue {
  return {
    id,
    title,
    description: "Description of " + title,
    status,
    priority: "high",
    createdAt: CREATED,
    updatedAt: CREATED,
    assignee: "Sam",
    dueOn: "",
    example: false,
  };
}
const sample = [issue("a", "Fix login"), issue("b", "Write docs"), issue("c", "Ship release")];
const saved = (): Issue[] => JSON.parse(localStorage.getItem(KEYS.issues) ?? "[]") as Issue[];
const card = (title: string) => screen.getByRole("article", { name: title });
const form = () => within(screen.getByRole("form", { name: "Edit issue" }));
const field = (name: string) => form().getByLabelText(name) as HTMLInputElement;
const status = (name: string) =>
  within(form().getByRole("group", { name: "Status" })).getByRole("button", { name });

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem(KEYS.issues, JSON.stringify(sample));
});

async function start() {
  const user = userEvent.setup();
  render(
    <StrictMode>
      <App now={() => new Date("2026-03-05T08:30:00.000Z")} />
    </StrictMode>,
  );
  await user.click(within(card("Fix login")).getByRole("button", { name: "Edit" }));
  fireEvent.change(field("Title"), { target: { value: "Fix login properly" } });
  fireEvent.change(field("Description"), { target: { value: "Unsaved description" } });
  fireEvent.change(field("Assignee"), { target: { value: "Alex" } });
  return user;
}

function expectDraft() {
  expect(field("Title")).toHaveValue("Fix login properly");
  expect(field("Description")).toHaveValue("Unsaved description");
  expect(field("Assignee")).toHaveValue("Alex");
}

describe("ISS-27 keep unsaved edits when the issue list changes", () => {
  it("keeps edits through search, filters, sorting, theme and other issues, then saves them", async () => {
    const user = await start();
    const search = screen.getByRole("searchbox", { name: "Search issues" });
    await user.type(search, "Write");
    expect(search).toHaveFocus();
    expectDraft();
    await user.clear(search);

    const sort = screen.getByRole("combobox", { name: "Sort by" });
    await user.selectOptions(sort, "title");
    expect(sort).toHaveFocus();
    expectDraft();

    const priority = screen.getByRole("combobox", { name: "Priority" });
    await user.selectOptions(priority, "high");
    expect(priority).toHaveFocus();
    expectDraft();

    const themes = within(screen.getByRole("group", { name: "Theme" })).getAllByRole("button");
    const otherTheme = themes.find((b) => b.getAttribute("aria-pressed") === "false")!;
    await user.click(otherTheme);
    expect(otherTheme).toHaveFocus();
    expectDraft();

    const toggle = screen.getByRole("button", { name: "Mark done: Write docs" });
    await user.click(toggle);
    expect(toggle).toHaveFocus();
    expectDraft();
    expect(status("Open")).toHaveAttribute("aria-pressed", "true");

    await user.click(within(card("Ship release")).getByRole("button", { name: "Delete" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: /delete/i }));
    expectDraft();

    await user.click(form().getByRole("button", { name: "Save changes" }));
    expect(saved().find((i) => i.id === "a")).toMatchObject({
      title: "Fix login properly",
      description: "Unsaved description",
      assignee: "Alex",
      status: "open",
    });
    expect(saved().find((i) => i.id === "b")?.status).toBe("done");
    expect(saved().some((i) => i.id === "c")).toBe(false);
  });

  it("updates only the status when the edited issue is marked done or reopened", async () => {
    const user = await start();
    await user.click(screen.getByRole("button", { name: "Mark done: Fix login" }));
    expectDraft();
    expect(status("Done")).toHaveAttribute("aria-pressed", "true");
    expect(field("Title")).not.toHaveFocus();

    await user.click(screen.getByRole("button", { name: "Reopen: Fix login" }));
    expectDraft();
    expect(status("Open")).toHaveAttribute("aria-pressed", "true");

    await user.click(screen.getByRole("button", { name: "Mark done: Fix login" }));
    await user.click(form().getByRole("button", { name: "Save changes" }));
    expect(saved().find((i) => i.id === "a")).toMatchObject({
      title: "Fix login properly",
      description: "Unsaved description",
      status: "done",
    });
  });

  it("loads another issue and focuses its title; Cancel discards edits", async () => {
    const user = await start();
    await user.click(within(card("Write docs")).getByRole("button", { name: "Edit" }));
    const title = field("Title");
    expect(title).toHaveValue("Write docs");
    expect(field("Description")).toHaveValue("Description of Write docs");
    expect(field("Assignee")).toHaveValue("Sam");
    expect(title).toHaveFocus();
    expect(title.selectionStart).toBe(0);
    expect(title.selectionEnd).toBe("Write docs".length);

    fireEvent.change(title, { target: { value: "Discard me" } });
    await user.click(form().getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("form", { name: "Edit issue" })).toBeNull();
    expect(saved()).toEqual(sample);
  });

  it("still creates a new issue", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getAllByRole("button", { name: /New issue/ })[0]!);
    const create = within(screen.getByRole("form", { name: "New issue" }));
    expect(create.getByLabelText("Title")).toHaveValue("");
    await user.type(create.getByLabelText("Title"), "Brand new");
    await user.type(screen.getByRole("searchbox", { name: "Search issues" }), "x");
    expect(create.getByLabelText("Title")).toHaveValue("Brand new");
    await user.click(create.getByRole("button", { name: "Create issue" }));
    expect(saved().some((i) => i.title === "Brand new")).toBe(true);
  });
});
