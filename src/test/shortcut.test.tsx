import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { App } from "../App";

afterEach(() => {
  localStorage.clear();
});

describe("new issue keyboard shortcut (ISS-05)", () => {
  it("opens the new issue form and focuses the title field on N, with a screen-reader hint", async () => {
    const user = userEvent.setup();
    render(<App />);

    const newBtn = screen.getByRole("button", { name: "New issue" });
    expect(newBtn).toHaveAttribute("aria-keyshortcuts", "n");
    expect(newBtn).toHaveAccessibleDescription("Press N to start a new issue");

    await user.keyboard("n");

    const titleInput = screen.getByLabelText("Title");
    expect(titleInput).toBeInTheDocument();
    expect(titleInput).toHaveFocus();
  });

  it("does not fire while typing inside an input or with modifier keys", async () => {
    const user = userEvent.setup();
    render(<App />);

    const search = screen.getByPlaceholderText("Search title or description");
    await user.click(search);
    await user.keyboard("n");

    expect(search).toHaveValue("n");
    expect(screen.queryByLabelText("Title")).not.toBeInTheDocument();

    // Blur search and test modifier key
    (document.activeElement as HTMLElement | null)?.blur();
    await user.keyboard("{Control>}n{/Control}");
    expect(screen.queryByLabelText("Title")).not.toBeInTheDocument();
  });

  it("does not fire while the delete confirm dialog is open", async () => {
    const user = userEvent.setup();
    render(<App />);

    const deleteButtons = screen.getAllByRole("button", { name: /Delete/i });
    await user.click(deleteButtons[0]!);
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    await user.keyboard("n");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.queryByLabelText("Title")).not.toBeInTheDocument();
  });
});
