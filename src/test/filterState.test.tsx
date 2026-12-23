import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { App } from "../App";
import { countActiveFilters, defaultFilters } from "../lib/filterState";

beforeEach(() => {
  localStorage.clear();
  window.history.replaceState(null, "", "/");
});

describe("filterState (ISS-18)", () => {
  it("returns default filters and counts active filters accurately", () => {
    const base = defaultFilters();
    expect(base).toEqual({ query: "", status: "all", priority: "all", due: "all" });
    expect(countActiveFilters(base)).toBe(0);
    expect(countActiveFilters({ ...base, query: "   " })).toBe(0);
    expect(countActiveFilters({ ...base, query: "bug" })).toBe(1);
    expect(countActiveFilters({ ...base, status: "open", priority: "high" })).toBe(2);
    expect(
      countActiveFilters({ query: "api", status: "done", priority: "low", due: "overdue" }),
    ).toBe(4);
  });

  it("shows active-filter count badge and Clear filters button in Toolbar and resets URL state", async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(screen.queryByRole("button", { name: /Clear filters/ })).toBeNull();

    await user.type(screen.getByPlaceholderText(/search title or description/i), "login");
    await user.selectOptions(screen.getByLabelText("Status"), "open");
    await user.selectOptions(screen.getByLabelText("Priority"), "high");

    expect(window.location.search).toBe("?q=login&status=open&priority=high");

    const toolbarClear = screen.getByRole("button", { name: /Clear filters 3/ });
    expect(toolbarClear).toBeTruthy();

    await user.click(toolbarClear);

    expect(window.location.search).toBe("");
    expect(
      (screen.getByPlaceholderText(/search title or description/i) as HTMLInputElement).value,
    ).toBe("");
    expect((screen.getByLabelText("Status") as HTMLSelectElement).value).toBe("all");
    expect((screen.getByLabelText("Priority") as HTMLSelectElement).value).toBe("all");
    expect(screen.queryByRole("button", { name: /Clear filters/ })).toBeNull();
  });

  it("resets filters and URL state via EmptyState Clear filters when filtered list is empty", async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.type(screen.getByPlaceholderText(/search title or description/i), "zzznomatch999");
    expect(window.location.search).toBe("?q=zzznomatch999");

    await user.click(screen.getByRole("button", { name: "Clear filters" }));

    expect(window.location.search).toBe("");
    expect(screen.queryByText("No matching issues")).toBeNull();
  });
});
