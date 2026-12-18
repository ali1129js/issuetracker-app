import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { describe, expect, it } from "vitest";
import { App } from "../App";

// jsdom has no layout, so colour contrast cannot be judged here. Every other rule of these tags
// runs, and no rule is switched off to make the test pass.
const OPTIONS: axe.RunOptions = {
  runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa"] },
  rules: { "color-contrast": { enabled: false } },
};

async function violations(): Promise<string[]> {
  const results = await axe.run(document.body, OPTIONS);
  return results.violations.map(
    (v) => v.id + " (" + v.impact + "): " + v.nodes.map((n) => n.target.join(" ")).join(" | "),
  );
}

describe("axe: the issue list, form and confirm dialog (ISS-09)", () => {
  it("finds no violations on the issue list", async () => {
    render(<App />);
    expect(screen.getByRole("heading", { name: "Issue Tracker" })).toBeInTheDocument();
    expect(screen.getAllByRole("article").length).toBeGreaterThan(0);
    expect(await violations()).toEqual([]);
  });

  it("finds no violations with the issue form open", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole("button", { name: "New issue" }));
    expect(screen.getByRole("button", { name: "Create issue" })).toBeInTheDocument();
    expect(await violations()).toEqual([]);
  });

  it("finds no violations with the issue form showing validation errors", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole("button", { name: "New issue" }));
    await user.click(screen.getByRole("button", { name: "Create issue" }));
    expect(screen.getByRole("alert")).toHaveTextContent("A title is required.");
    expect(await violations()).toEqual([]);
  });

  it("finds no violations with the edit form open", async () => {
    const user = userEvent.setup();
    render(<App />);
    const article = screen.getByRole("article", { name: "Login form accepts a blank password" });
    await user.click(within(article).getByRole("button", { name: "Edit" }));
    expect(screen.getByRole("button", { name: "Save changes" })).toBeInTheDocument();
    expect(await violations()).toEqual([]);
  });

  it("finds no violations with the confirm dialog open", async () => {
    const user = userEvent.setup();
    render(<App />);
    const article = screen.getByRole("article", { name: "CSV export drops the last row" });
    await user.click(within(article).getByRole("button", { name: "Delete" }));
    expect(screen.getByRole("dialog", { name: "Delete this issue?" })).toBeInTheDocument();
    expect(await violations()).toEqual([]);
  });

  it("reports a violation when an image without alt text is added", async () => {
    render(<App />);
    const img = document.createElement("img");
    img.src = "data:image/gif;base64,R0lGODlhAQABAAAAACw=";
    document.querySelector("main")?.appendChild(img);
    expect((await violations()).some((v) => v.startsWith("image-alt"))).toBe(true);
  });
});
