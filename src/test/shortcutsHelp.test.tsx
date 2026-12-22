import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { App } from "../App";
import { isTypingTarget, SHORTCUTS } from "../lib/shortcuts";

describe("shortcuts catalog and ? help dialog (ISS-15)", () => {
  it("lists /, n, Esc, and ? in SHORTCUTS and detects typing targets", () => {
    expect(SHORTCUTS.map((s) => s.keys)).toEqual(expect.arrayContaining(["/", "n", "Esc", "?"]));
    const input = document.createElement("input");
    const div = document.createElement("div");
    expect(isTypingTarget(input)).toBe(true);
    expect(isTypingTarget(div)).toBe(false);
    expect(isTypingTarget(null)).toBe(false);
  });

  it("opens help dialog on button click, closes on Escape, and returns focus to trigger", async () => {
    const user = userEvent.setup();
    render(<App />);

    const trigger = screen.getByRole("button", { name: "Keyboard shortcuts (?)" });
    await user.click(trigger);

    const dialog = screen.getByRole("dialog", { name: "Keyboard shortcuts" });
    expect(dialog).toBeInTheDocument();
    expect(dialog).toHaveTextContent("Focus issue search");
    expect(dialog).toHaveTextContent("Create a new issue");

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it("opens help dialog on ? key and ignores ? when typing in an input or when confirm dialog is open", async () => {
    const user = userEvent.setup();
    render(<App />);

    fireEvent.keyDown(window, { key: "?" });
    expect(screen.getByRole("dialog", { name: "Keyboard shortcuts" })).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    // Typing ? in search input should not open help dialog
    const search = screen.getByPlaceholderText("Search title or description");
    await user.click(search);
    await user.keyboard("?");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(search).toHaveValue("?");

    // Confirm dialog blocks ?
    await user.keyboard("{Escape}");
    const deleteButtons = screen.getAllByRole("button", { name: /Delete/i });
    await user.click(deleteButtons[0]!);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "?" });
    expect(screen.queryByRole("dialog", { name: "Keyboard shortcuts" })).not.toBeInTheDocument();
  });
});
