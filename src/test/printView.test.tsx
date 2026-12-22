import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { App } from "../App";
import { buildPrintTitle } from "../lib/printTitle";

describe("buildPrintTitle", () => {
  it("returns default title when no filters are active", () => {
    expect(buildPrintTitle({ query: "", status: "all", priority: "all", due: "all" })).toBe(
      "Issue Tracker",
    );
  });

  it("includes active status, priority, due filter, and query", () => {
    expect(
      buildPrintTitle({
        query: " login ",
        status: "open",
        priority: "high",
        due: "overdue",
      }),
    ).toBe('Issue Tracker — Open · High · Overdue · "login"');
  });
});

describe("Print view and button", () => {
  it("calls window.print() when Print is clicked and updates print heading with filters", () => {
    const printSpy = vi.spyOn(window, "print").mockImplementation(() => {});

    render(<App />);
    const printBtn = screen.getByRole("button", { name: "Print" });
    fireEvent.click(printBtn);
    expect(printSpy).toHaveBeenCalledTimes(1);

    const statusSelect = screen.getByLabelText("Status");
    fireEvent.change(statusSelect, { target: { value: "open" } });
    expect(document.querySelector(".print-heading")?.textContent).toBe("Issue Tracker — Open");

    printSpy.mockRestore();
  });

  it("includes @media print rules hiding toolbar and form", () => {
    const css = readFileSync(resolve(process.cwd(), "src/index.css"), "utf8");
    expect(css).toContain("@media print");
    expect(css).toContain(".toolbar");
    expect(css).toContain(".issue-form");
  });
});
