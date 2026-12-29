import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { App } from "../App";
import { createIssue } from "../lib/issues";
import { writeIssues } from "../lib/storage";
import type { IssueDraft } from "../lib/types";

describe("URL filter sync in App (ISS-14)", () => {
  afterEach(() => {
    window.history.replaceState(null, "", "/");
  });

  it("initializes filters from URL query params and ignores invalid values", () => {
    window.history.replaceState(null, "", "/?q=login&status=open&priority=nope");
    render(<App />);
    expect(screen.getByRole("searchbox", { name: /search/i })).toHaveValue("login");
    expect(screen.getByLabelText(/status/i)).toHaveValue("open");
    expect(screen.getByLabelText(/priority/i)).toHaveValue("all");
  });

  it("syncs filter changes to window.location.search via replaceState", async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.type(screen.getByRole("searchbox", { name: /search/i }), "api");
    await user.selectOptions(screen.getByLabelText(/status/i), "done");
    await user.selectOptions(screen.getByLabelText(/priority/i), "high");

    const params = new URLSearchParams(window.location.search);
    expect(params.get("q")).toBe("api");
    expect(params.get("status")).toBe("done");
    expect(params.get("priority")).toBe("high");
  });
});

describe("due date filter URL sync in App (ISS-30)", () => {
  const now = () => new Date(2026, 3, 10, 12);

  function seed() {
    const issue = (id: string, title: string, extra: Partial<IssueDraft> = {}) =>
      createIssue(
        {
          title,
          description: "",
          status: "open",
          priority: "high",
          assignee: "Sam",
          dueOn: "2026-04-09",
          ...extra,
        },
        { now: now(), id },
      );
    writeIssues(
      [
        issue("1", "Report late"),
        issue("2", "Report soon", { dueOn: "2026-04-12" }),
        issue("3", "Report other person", { assignee: "Nora" }),
        issue("4", "Report low", { priority: "low" }),
        issue("5", "Report started", { status: "in-progress" }),
        issue("6", "Unrelated late"),
        issue("7", "Undated"),
      ].map((item) => (item.id === "7" ? { ...item, dueOn: "" } : item)),
    );
  }

  function titles() {
    return screen
      .queryAllByRole("article")
      .map((article) => article.querySelector(".issue-title")?.textContent);
  }

  it("restores a combined filter after a reload", () => {
    seed();
    const search = "?q=report&status=open&priority=high&assignee=Sam&due=overdue";
    window.history.replaceState(null, "", "/" + search);
    const first = render(<App now={now} />);
    expect(screen.getByLabelText("Due")).toHaveValue("overdue");
    expect(titles()).toEqual(["Report late"]);

    first.unmount();
    render(<App now={now} />);
    expect(window.location.search).toBe(search);
    expect(screen.getByLabelText("Due")).toHaveValue("overdue");
    expect(titles()).toEqual(["Report late"]);
  });

  it("writes due filter changes to the URL and removes the default", async () => {
    seed();
    const user = userEvent.setup();
    window.history.replaceState(null, "", "/?q=report&assignee=Sam&priority=high&status=open");
    const view = render(<App now={now} />);
    expect(screen.getByLabelText("Due")).toHaveValue("all");
    expect(titles().sort()).toEqual(["Report late", "Report soon"]);

    await user.selectOptions(screen.getByLabelText("Due"), "due-this-week");
    expect(new URLSearchParams(window.location.search).get("due")).toBe("due-this-week");
    expect(titles()).toEqual(["Report soon"]);

    view.unmount();
    render(<App now={now} />);
    expect(screen.getByLabelText("Due")).toHaveValue("due-this-week");
    expect(titles()).toEqual(["Report soon"]);

    await user.selectOptions(screen.getByLabelText("Due"), "all");
    expect(window.location.search).toBe("?q=report&status=open&priority=high&assignee=Sam");
  });

  it("clears the due filter from the URL with the other filters", async () => {
    seed();
    const user = userEvent.setup();
    window.history.replaceState(null, "", "/?status=open&due=overdue");
    render(<App now={now} />);
    expect(screen.getByLabelText("Due")).toHaveValue("overdue");

    await user.click(screen.getByRole("button", { name: /Clear filters/ }));
    expect(screen.getByLabelText("Due")).toHaveValue("all");
    expect(window.location.search).toBe("");
    expect(titles()).toHaveLength(7);
  });

  it("clears the URL when the due filter is the only active filter", async () => {
    seed();
    const user = userEvent.setup();
    window.history.replaceState(null, "", "/?due=due-this-week");
    render(<App now={now} />);

    await user.click(screen.getByRole("button", { name: /Clear filters/ }));
    expect(window.location.search).toBe("");
  });

  it("treats an unknown due value as any due date", () => {
    seed();
    window.history.replaceState(null, "", "/?due=someday");
    render(<App now={now} />);
    expect(screen.getByLabelText("Due")).toHaveValue("all");
    expect(window.location.search).toBe("");
    expect(titles()).toHaveLength(7);
  });
});
