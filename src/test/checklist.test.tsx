import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { App } from "../App";
import { parseBackup, serializeBackup } from "../lib/backup";
import { createIssue, updateIssue } from "../lib/issues";
import { issuesToMarkdown } from "../lib/issuesMarkdown";
import { KEYS, readIssues } from "../lib/storage";
import type { Issue } from "../lib/types";

const created = "2026-01-01T10:00:00.000Z";
const later = new Date("2026-03-05T08:30:00.000Z");
const legacy: Issue = {
  id: "a",
  title: "Fix login",
  description: "",
  status: "open",
  priority: "high",
  createdAt: created,
  updatedAt: created,
  example: false,
};
const withList: Issue = {
  ...legacy,
  checklist: [
    { id: "1", text: "Reproduce", done: true },
    { id: "2", text: "Write a test", done: false },
    { id: "3", text: "Fix the bug", done: false },
  ],
};
const other: Issue = {
  ...legacy,
  id: "b",
  title: "Write docs",
  checklist: [{ id: "4", text: "Draft guide", done: false }],
};

const saved = (): Issue[] => JSON.parse(localStorage.getItem(KEYS.issues) ?? "[]") as Issue[];
const card = (title = "Fix login") => within(screen.getByRole("article", { name: title }));

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem(KEYS.issues, "[]");
});

function start(issues: Issue[] = []) {
  localStorage.setItem(KEYS.issues, JSON.stringify(issues));
  render(<App now={() => later} />);
  return userEvent.setup();
}

describe("ISS-32 issue checklists", () => {
  it("creates, renames, reorders and removes checklist items", async () => {
    const user = start();
    await user.click(screen.getAllByRole("button", { name: /New issue/ })[0]!);
    const form = within(screen.getByRole("form", { name: "New issue" }));
    await user.type(form.getByLabelText("Title"), "Fix login");
    for (const [index, text] of ["First", "Second", "Third"].entries()) {
      await user.click(form.getByRole("button", { name: "Add checklist item" }));
      await user.type(form.getByLabelText("Checklist item " + String(index + 1)), text);
    }
    await user.click(form.getByRole("button", { name: "Move checklist item 3 up" }));
    await user.click(form.getByRole("button", { name: "Create issue" }));
    expect(saved()[0]?.checklist?.map((i) => i.text)).toEqual(["First", "Third", "Second"]);

    await user.click(card().getByRole("button", { name: "Edit" }));
    const edit = within(screen.getByRole("form", { name: "Edit issue" }));
    fireEvent.change(edit.getByLabelText("Checklist item 1"), { target: { value: "Renamed" } });
    await user.click(edit.getByRole("button", { name: "Remove checklist item 2" }));
    await user.click(edit.getByRole("button", { name: "Move checklist item 1 down" }));
    await user.click(edit.getByRole("button", { name: "Add checklist item" }));
    await user.type(edit.getByLabelText("Checklist item 3"), "Fourth");
    await user.click(edit.getByRole("button", { name: "Save changes" }));
    expect(saved()[0]?.checklist?.map((i) => i.text)).toEqual(["Second", "Renamed", "Fourth"]);

    await user.click(card().getByRole("button", { name: "Edit" }));
    const again = within(screen.getByRole("form", { name: "Edit issue" }));
    fireEvent.change(again.getByLabelText("Title"), { target: { value: "Fix login now" } });
    await user.click(again.getByRole("button", { name: "Save changes" }));
    expect(saved()[0]?.checklist?.map((i) => i.text)).toEqual(["Second", "Renamed", "Fourth"]);
  });

  it("validates item text and the number of items", async () => {
    const user = start();
    await user.click(screen.getAllByRole("button", { name: /New issue/ })[0]!);
    const form = within(screen.getByRole("form", { name: "New issue" }));
    await user.type(form.getByLabelText("Title"), "Fix login");
    await user.click(form.getByRole("button", { name: "Add checklist item" }));
    const input = form.getByLabelText("Checklist item 1");
    for (const value of ["   ", "x".repeat(121)]) {
      fireEvent.change(input, { target: { value } });
      await user.click(form.getByRole("button", { name: "Create issue" }));
      expect(form.getByRole("alert")).toHaveTextContent("Checklist item 1");
      expect(saved()).toEqual([]);
    }
    fireEvent.change(input, { target: { value: "x".repeat(120) } });
    await user.click(form.getByRole("button", { name: "Create issue" }));
    expect(saved()[0]?.checklist?.[0]?.text).toHaveLength(120);
    cleanup();

    const items = Array.from({ length: 31 }, (_, i) => ({
      id: String(i),
      text: "Step " + String(i),
      done: false,
    }));
    expect(() =>
      createIssue({
        title: "Too many",
        description: "",
        status: "open",
        priority: "high",
        checklist: items,
      }),
    ).toThrow();

    start([{ ...legacy, checklist: items.slice(0, 29) }]);
    await user.click(card().getByRole("button", { name: "Edit" }));
    const edit = within(screen.getByRole("form", { name: "Edit issue" }));
    fireEvent.click(edit.getByRole("button", { name: "Add checklist item" }));
    expect(edit.getByRole("button", { name: "Add checklist item" })).toBeDisabled();
    fireEvent.change(edit.getByLabelText("Checklist item 30"), { target: { value: "Last step" } });
    fireEvent.click(edit.getByRole("button", { name: "Save changes" }));
    expect(saved()[0]?.checklist).toHaveLength(30);
  });

  it("ticks items directly, updates the time, persists and leaves the issue open", async () => {
    const user = start([withList]);
    expect(card().getByText("1 of 3 done")).toBeInTheDocument();
    await user.click(card().getByText("1 of 3 done"));
    await user.click(card().getByRole("checkbox", { name: "Write a test" }));
    await user.click(card().getByRole("checkbox", { name: "Fix the bug" }));
    expect(card().getByText("3 of 3 done")).toBeInTheDocument();
    expect(saved()[0]?.updatedAt).toBe(later.toISOString());
    expect(saved()[0]?.status).toBe("open");
    cleanup();
    render(<App />);
    await user.click(card().getByText("3 of 3 done"));
    expect(card().getByRole("checkbox", { name: "Fix the bug" })).toBeChecked();
    await user.click(card().getByRole("checkbox", { name: "Fix the bug" }));
    expect(saved()[0]?.checklist?.[2]?.done).toBe(false);
  });

  it("keeps unsaved checklist edits when the issue list changes", async () => {
    const user = start([withList, other]);
    await user.click(card().getByRole("button", { name: "Edit" }));
    const edit = within(screen.getByRole("form", { name: "Edit issue" }));
    fireEvent.change(edit.getByLabelText("Checklist item 2"), {
      target: { value: "Unsaved step" },
    });
    await user.click(edit.getByRole("button", { name: "Remove checklist item 3" }));
    await user.click(
      card("Write docs").getByRole("checkbox", { name: "Draft guide", hidden: true }),
    );
    await user.click(card().getByRole("checkbox", { name: "Write a test", hidden: true }));
    await user.type(screen.getByRole("searchbox", { name: "Search issues" }), "Write");
    expect(edit.getByLabelText("Checklist item 2")).toHaveValue("Unsaved step");
    expect(edit.queryByLabelText("Checklist item 3")).toBeNull();
    await user.click(edit.getByRole("button", { name: "Save changes" }));
    expect(saved().find((i) => i.id === "a")?.checklist).toEqual([
      { id: "1", text: "Reproduce", done: true },
      { id: "2", text: "Unsaved step", done: true },
    ]);
  });

  it("loads existing issues and backups and round-trips checklists", () => {
    localStorage.setItem(KEYS.issues, JSON.stringify([legacy]));
    expect(readIssues()[0]?.checklist).toEqual([]);
    const old = parseBackup(JSON.stringify({ version: 1, exportedAt: created, issues: [legacy] }));
    expect(old.ok && old.issues[0]?.checklist).toEqual([]);

    const parsed = parseBackup(serializeBackup([withList, legacy], later));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.issues[0]?.checklist).toEqual(withList.checklist);
      expect(parsed.issues[1]?.checklist).toEqual([]);
    }
    const updated = updateIssue(withList, {
      title: "Changed",
      description: "",
      status: "open",
      priority: "high",
    });
    expect(updated.checklist).toEqual(withList.checklist);

    render(<App />);
    expect(card().queryByText(/Checklist:/)).toBeNull();
  });

  it("exports and prints completed and open checklist items", () => {
    const md = issuesToMarkdown([withList, legacy]);
    expect(md).toContain("### Fix login (1 of 3 done)");
    expect(md).toContain("- [x] Reproduce");
    expect(md).toContain("- [ ] Write a test");
    start([withList]);
    const printed = screen
      .getByRole("article", { name: "Fix login" })
      .querySelector(".checklist-print");
    expect(printed).toHaveTextContent("Reproduce: Done");
    expect(printed).toHaveTextContent("Write a test: Not done");
    const css = readFileSync(resolve(process.cwd(), "src/index.css"), "utf8");
    expect(css).toMatch(
      /@media print\s*{\s*\.checklist-screen\s*{\s*display: none !important;[\s\S]*?\.checklist-print\s*{\s*display: block;/,
    );
  });
});
