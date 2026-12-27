import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../App";
import { serializeBackup } from "../lib/backup";
import { KEYS, writeIssues, writeStored } from "../lib/storage";
import type { Issue } from "../lib/types";

const sample: Issue[] = [
  {
    id: "a",
    title: "Fix login",
    description: "Some text",
    status: "open",
    priority: "high",
    createdAt: "2026-01-01T10:00:00.000Z",
    updatedAt: "2026-01-01T10:00:00.000Z",
    example: false,
  },
];
const message = "Your changes could not be saved in this browser. Export a backup to keep them.";

let failing = new Set<string>();

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem(KEYS.issues, JSON.stringify(sample));
  failing = new Set();
  const original = Storage.prototype.setItem;
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (
    this: Storage,
    key: string,
    value: string,
  ) {
    if (failing.has(key)) throw new Error("Quota exceeded");
    original.call(this, key, value);
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

const saved = (): Issue[] => JSON.parse(localStorage.getItem(KEYS.issues) ?? "[]") as Issue[];
const card = (title: string) => screen.getByRole("article", { name: title });

function create(title: string) {
  fireEvent.click(screen.getAllByRole("button", { name: "New issue" })[0]!);
  fireEvent.change(screen.getByLabelText("Title"), { target: { value: title } });
  fireEvent.click(screen.getByRole("button", { name: "Create issue" }));
}

describe("writeIssues return value (ISS-28)", () => {
  it("returns true on success and false when storage throws", () => {
    expect(writeIssues(sample)).toBe(true);
    expect(saved()).toEqual(sample);
    failing.add(KEYS.issues);
    expect(writeIssues([])).toBe(false);
    expect(saved()).toEqual(sample);
  });

  it("returns false when localStorage itself is blocked", () => {
    const spy = vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(writeIssues(sample)).toBe(false);
    spy.mockRestore();
  });
});

describe("Unsaved issue changes (ISS-28)", () => {
  it("shows no alert after a successful save", () => {
    render(<App />);
    create("Saved issue");
    expect(screen.queryByText(message)).toBeNull();
    expect(saved().map((i) => i.title)).toEqual(["Fix login", "Saved issue"]);
  });

  it("keeps a new issue in memory and shows one alert after repeated failed creates", () => {
    render(<App />);
    failing.add(KEYS.issues);
    create("Unsaved one");
    create("Unsaved two");
    expect(card("Unsaved one")).toBeInTheDocument();
    expect(card("Unsaved two")).toBeInTheDocument();
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent(message);
    expect(
      alert.compareDocumentPosition(card("Fix login")) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(saved()).toEqual(sample);
  });

  it("warns about a failed edit, delete, status change and import", async () => {
    render(<App />);
    failing.add(KEYS.issues);
    fireEvent.click(within(card("Fix login")).getByRole("button", { name: "Edit" }));
    fireEvent.change(screen.getByLabelText("Title"), { target: { value: "Edited login" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(card("Edited login")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(message);

    failing.clear();
    fireEvent.click(screen.getByRole("button", { name: "Mark done: Edited login" }));
    expect(screen.queryByText(message)).toBeNull();

    failing.add(KEYS.issues);
    fireEvent.click(screen.getByRole("button", { name: "Reopen: Edited login" }));
    expect(screen.getByRole("alert")).toHaveTextContent(message);

    failing.clear();
    fireEvent.click(screen.getByRole("button", { name: "Mark done: Edited login" }));
    failing.add(KEYS.issues);
    fireEvent.click(within(card("Edited login")).getByRole("button", { name: "Delete" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete issue" }));
    expect(screen.queryByRole("article", { name: "Edited login" })).toBeNull();
    expect(screen.getByRole("alert")).toHaveTextContent(message);

    failing.clear();
    create("Another issue");
    expect(screen.queryByText(message)).toBeNull();

    failing.add(KEYS.issues);
    const imported = [{ ...sample[0]!, id: "imported", title: "Imported issue" }];
    fireEvent.change(screen.getByLabelText("Import backup JSON file"), {
      target: {
        files: [new File([serializeBackup(imported)], "backup.json", { type: "application/json" })],
      },
    });
    fireEvent.click(await screen.findByRole("button", { name: "Replace issues" }));
    expect(card("Imported issue")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(message);
  });

  it("exports the current in-memory issues and removes the alert after a later save", async () => {
    let blob: Blob | undefined;
    Object.defineProperty(URL, "createObjectURL", {
      configurable: true,
      writable: true,
      value: (b: Blob) => {
        blob = b;
        return "blob:issues";
      },
    });
    Object.defineProperty(URL, "revokeObjectURL", {
      configurable: true,
      writable: true,
      value: () => {},
    });
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    render(<App />);
    failing.add(KEYS.issues);
    create("Unsaved issue");
    fireEvent.click(within(screen.getByRole("alert")).getByRole("button", { name: "Export JSON" }));
    expect(blob).toBeDefined();
    const text = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.readAsText(blob!);
    });
    const backup = JSON.parse(text) as { version: number; issues: Issue[] };
    expect(backup.version).toBe(1);
    expect(backup.issues.map((i) => i.title)).toEqual(["Fix login", "Unsaved issue"]);
    expect(screen.getByRole("alert")).toHaveTextContent(message);

    failing.clear();
    fireEvent.click(screen.getByRole("button", { name: "Mark done: Fix login" }));
    await waitFor(() => expect(screen.queryByText(message)).toBeNull());
    expect(saved().map((i) => i.title)).toEqual(["Fix login", "Unsaved issue"]);
    expect(saved()[0]?.status).toBe("done");
  });

  it("does not warn when only a preference fails to save", () => {
    render(<App />);
    failing = new Set([KEYS.theme, KEYS.motion, KEYS.sort]);
    fireEvent.change(screen.getByLabelText("Sort by"), { target: { value: "newest" } });
    writeStored(KEYS.theme, "graphite");
    expect(screen.queryByText(message)).toBeNull();
  });
});
