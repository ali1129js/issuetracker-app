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

describe("search keyboard shortcuts (ISS-11)", () => {
  it("focuses the search input on / and clears then blurs on Escape", async () => {
    const user = userEvent.setup();
    render(<App />);

    const search = screen.getByPlaceholderText("Search title or description");
    expect(search).toHaveAttribute("aria-keyshortcuts", "/");
    expect(search).not.toHaveFocus();

    await user.keyboard("/");
    expect(search).toHaveFocus();

    await user.keyboard("login");
    expect(search).toHaveValue("login");

    await user.keyboard("{Escape}");
    expect(search).toHaveValue("");
    expect(search).not.toHaveFocus();

    // Pressing Escape when already empty also blurs
    await user.keyboard("/");
    expect(search).toHaveFocus();
    await user.keyboard("{Escape}");
    expect(search).not.toHaveFocus();
  });

  it("ignores / while typing in an input or when modifier keys are held", async () => {
    const user = userEvent.setup();
    render(<App />);

    const search = screen.getByPlaceholderText("Search title or description");
    await user.click(screen.getByRole("button", { name: "New issue" }));
    const titleInput = screen.getByLabelText("Title");
    await user.click(titleInput);
    await user.keyboard("a/b");

    expect(titleInput).toHaveValue("a/b");
    expect(titleInput).toHaveFocus();
    expect(search).not.toHaveFocus();

    await user.click(screen.getByRole("button", { name: "Cancel" }));
    (document.activeElement as HTMLElement | null)?.blur();
    await user.keyboard("{Control>}/{/Control}");
    await user.keyboard("{Meta>}/{/Meta}");
    await user.keyboard("{Alt>}/{/Alt}");
    expect(search).not.toHaveFocus();
  });

  it("ignores / while a confirm dialog is open", async () => {
    const user = userEvent.setup();
    render(<App />);

    const search = screen.getByPlaceholderText("Search title or description");
    const deleteButtons = screen.getAllByRole("button", { name: /Delete/i });
    await user.click(deleteButtons[0]!);
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    await user.keyboard("/");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(search).not.toHaveFocus();
  });
});
