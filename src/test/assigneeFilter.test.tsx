import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../App";
import {
  countActiveFilters,
  listAssignees,
  matchesAssignee,
  resolveAssigneeFilter,
} from "../lib/filterState";
import { filterIssues } from "../lib/issues";
import { downloadIssuesCsv } from "../lib/issuesCsv";
import { downloadIssuesMarkdown } from "../lib/issuesMarkdown";
import { KEYS } from "../lib/storage";
import { EMPTY_FILTERS, type Issue } from "../lib/types";
import { parseFiltersFromSearch, serializeFiltersToSearch } from "../lib/urlState";

vi.mock("../lib/issuesCsv", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/issuesCsv")>()),
  downloadIssuesCsv: vi.fn(),
}));
vi.mock("../lib/issuesMarkdown", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/issuesMarkdown")>()),
  downloadIssuesMarkdown: vi.fn(),
}));

const NOW = new Date("2026-04-10T12:00:00.000Z");

function issue(id: string, title: string, extra: Partial<Issue> = {}): Issue {
  return {
    id,
    title,
    description: "",
    status: "open",
    priority: "high",
    createdAt: "2026-01-01T10:00:00.000Z",
    updatedAt: "2026-01-01T10:00:00.000Z",
    example: false,
    ...extra,
  };
}

const issues: Issue[] = [
  issue("1", "Fix login", { assignee: "Zoe", dueOn: "2026-04-01" }),
  issue("2", "Fix signup", { assignee: "Ada", status: "done" }),
  issue("3", "Fix billing", { assignee: "Zoe", priority: "low" }),
  issue("4", "Write docs", { description: "Ask Zoe" }),
  issue("5", "Legacy issue", { assignee: "  " }),
];

const ids = (list: readonly Issue[]) => list.map((i) => i.id);
const zoe = { kind: "person", name: "Zoe" } as const;

describe("assignee filter helpers (ISS-26)", () => {
  it("lists distinct assignees A to Z and ignores unassigned issues", () => {
    expect(listAssignees(issues)).toEqual(["Ada", "Zoe"]);
    expect(listAssignees([])).toEqual([]);
  });

  it("matches named people, unassigned issues and all issues", () => {
    expect(ids(filterIssues(issues, { ...EMPTY_FILTERS, assignee: zoe }, NOW))).toEqual(["1", "3"]);
    expect(
      ids(filterIssues(issues, { ...EMPTY_FILTERS, assignee: { kind: "unassigned" } }, NOW)),
    ).toEqual(["4", "5"]);
    expect(ids(filterIssues(issues, EMPTY_FILTERS, NOW))).toEqual(["1", "2", "3", "4", "5"]);
    expect(matchesAssignee(issues[1]!, { kind: "person", name: "ada" })).toBe(false);
  });

  it("combines with search, status, priority and due filters", () => {
    const base = { ...EMPTY_FILTERS, assignee: zoe };
    expect(ids(filterIssues(issues, { ...base, query: "Fix" }, NOW))).toEqual(["1", "3"]);
    expect(ids(filterIssues(issues, { ...base, priority: "low" }, NOW))).toEqual(["3"]);
    expect(ids(filterIssues(issues, { ...base, status: "done" }, NOW))).toEqual([]);
    const combined = {
      ...base,
      query: "login",
      status: "open" as const,
      priority: "high" as const,
      due: "overdue" as const,
    };
    expect(ids(filterIssues(issues, combined, NOW))).toEqual(["1"]);
    expect(countActiveFilters(combined)).toBe(5);
  });

  it("falls back to All when the chosen assignee no longer exists", () => {
    const filters = { ...EMPTY_FILTERS, status: "open" as const, assignee: zoe };
    const remaining = issues.filter((i) => i.assignee !== "Zoe");
    const resolved = resolveAssigneeFilter(filters, remaining);
    expect(resolved).toEqual({ ...EMPTY_FILTERS, status: "open" });
    expect(resolveAssigneeFilter(filters, issues)).toBe(filters);
    expect(ids(filterIssues(remaining, filters, NOW))).toEqual(["4", "5"]);
  });

  it("round-trips through the URL, including names like the fixed options", () => {
    for (const name of ["Zoe", "all", "unassigned", "Ana & Bo"]) {
      const filters = {
        ...EMPTY_FILTERS,
        assignee: { kind: "person" as const, name },
      };
      expect(parseFiltersFromSearch(serializeFiltersToSearch(filters))).toEqual(filters);
    }
    const unassigned = { ...EMPTY_FILTERS, assignee: { kind: "unassigned" } as const };
    expect(parseFiltersFromSearch(serializeFiltersToSearch(unassigned))).toEqual(unassigned);
    expect(serializeFiltersToSearch(EMPTY_FILTERS)).toBe("");
  });
});

describe("assignee filter in App (ISS-26)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.setItem(KEYS.issues, JSON.stringify(issues));
  });

  const select = () => screen.getByRole("combobox", { name: "Assignee" });
  const shown = () =>
    screen
      .queryAllByRole("article")
      .map((a) => a.querySelector(".issue-title")?.textContent)
      .sort();

  it("filters, saves to the URL, exports the filtered list and clears", async () => {
    const user = userEvent.setup();
    const first = render(<App now={() => NOW} />);
    expect(
      within(select())
        .getAllByRole("option")
        .map((o) => o.textContent),
    ).toEqual(["All", "Unassigned", "Ada", "Zoe"]);

    await user.selectOptions(select(), within(select()).getByRole("option", { name: "Zoe" }));
    expect(shown()).toEqual(["Fix billing", "Fix login"]);
    expect(new URLSearchParams(window.location.search).get("assignee")).toBe("Zoe");
    const clear = screen.getByRole("button", { name: /Clear filters/ });
    expect(within(clear).getByLabelText("1 active")).toHaveTextContent("1");
    expect(document.querySelector(".print-heading")).toHaveTextContent("Zoe");

    await user.click(screen.getByRole("button", { name: /CSV/ }));
    await user.click(screen.getByRole("button", { name: /Download.*md|Download.*Markdown/i }));
    expect(ids(vi.mocked(downloadIssuesCsv).mock.calls[0]![0]).sort()).toEqual(["1", "3"]);
    expect(ids(vi.mocked(downloadIssuesMarkdown).mock.calls[0]![0]).sort()).toEqual(["1", "3"]);

    first.unmount();
    render(<App now={() => NOW} />);
    expect(select()).toHaveValue("person:Zoe");
    expect(shown()).toEqual(["Fix billing", "Fix login"]);

    await user.selectOptions(select(), "unassigned");
    expect(shown()).toEqual(["Legacy issue", "Write docs"]);
    expect(window.location.search).toBe("?unassigned=1");

    await user.click(screen.getByRole("button", { name: /Clear filters/ }));
    expect(select()).toHaveValue("all");
    expect(shown()).toHaveLength(5);
    expect(window.location.search).toBe("");
    expect(JSON.parse(localStorage.getItem(KEYS.issues) ?? "null")).toEqual(issues);
  });

  it("falls back to All after deleting the last issue of the chosen assignee", async () => {
    const user = userEvent.setup();
    window.history.replaceState(null, "", "/?assignee=Ada");
    render(<App now={() => NOW} />);
    expect(shown()).toEqual(["Fix signup"]);
    await user.click(
      within(screen.getByRole("article", { name: "Fix signup" })).getByRole("button", {
        name: /Delete/,
      }),
    );
    await user.click(within(screen.getByRole("dialog")).getAllByRole("button")[1]!);
    await waitFor(() => expect(select()).toHaveValue("all"));
    expect(shown()).toHaveLength(4);
    expect(window.location.search).toBe("");
    expect(screen.queryByRole("button", { name: /Clear filters/ })).not.toBeInTheDocument();
  });

  it("falls back to All for an unknown assignee in the URL", () => {
    window.history.replaceState(null, "", "/?assignee=Nobody&status=done");
    render(<App now={() => NOW} />);
    expect(select()).toHaveValue("all");
    expect(shown()).toEqual(["Fix signup"]);
    expect(window.location.search).toBe("?status=done");
  });
});
