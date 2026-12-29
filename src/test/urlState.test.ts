import { describe, expect, it } from "vitest";
import { parseFiltersFromSearch, serializeFiltersToSearch } from "../lib/urlState";
import { EMPTY_FILTERS } from "../lib/types";

describe("urlState (ISS-14)", () => {
  it("returns EMPTY_FILTERS for empty search", () => {
    expect(parseFiltersFromSearch("")).toEqual(EMPTY_FILTERS);
  });

  it("parses valid q, status, and priority params", () => {
    expect(parseFiltersFromSearch("?q=login&status=in-progress&priority=high")).toEqual({
      ...EMPTY_FILTERS,
      query: "login",
      status: "in-progress",
      priority: "high",
    });
  });

  it("ignores invalid status and priority values", () => {
    expect(parseFiltersFromSearch("?q=bug&status=bogus&priority=urgent")).toEqual({
      ...EMPTY_FILTERS,
      query: "bug",
      status: "all",
      priority: "all",
    });
  });

  it("serializes only non-default filters and omits empty defaults", () => {
    expect(serializeFiltersToSearch(EMPTY_FILTERS)).toBe("");
    expect(
      serializeFiltersToSearch({
        ...EMPTY_FILTERS,
        query: "auth",
        status: "open",
        priority: "low",
      }),
    ).toBe("?q=auth&status=open&priority=low");
  });
});

describe("due date filter in URL (ISS-30)", () => {
  it.each(["overdue", "due-this-week"] as const)("parses and serializes due=%s", (due) => {
    const filters = { ...EMPTY_FILTERS, due };
    expect(parseFiltersFromSearch(`?due=${due}`)).toEqual(filters);
    expect(serializeFiltersToSearch(filters)).toBe(`?due=${due}`);
  });

  it("keeps the due filter together with every other filter", () => {
    const filters = {
      ...EMPTY_FILTERS,
      query: "report",
      status: "open" as const,
      priority: "high" as const,
      assignee: { kind: "person" as const, name: "Sam" },
      due: "overdue" as const,
    };
    const search = serializeFiltersToSearch(filters);
    expect(search).toBe("?q=report&status=open&priority=high&assignee=Sam&due=overdue");
    expect(parseFiltersFromSearch(search)).toEqual(filters);

    const unassigned = { ...filters, assignee: { kind: "unassigned" as const } };
    expect(parseFiltersFromSearch(serializeFiltersToSearch(unassigned))).toEqual(unassigned);
  });

  it.each(["", "all", "tomorrow", "OVERDUE", "due_this_week"])(
    "ignores the default or unknown value due=%s",
    (value) => {
      const parsed = parseFiltersFromSearch(`?status=done&due=${value}`);
      expect(parsed).toEqual({ ...EMPTY_FILTERS, status: "done" });
      expect(serializeFiltersToSearch(parsed)).toBe("?status=done");
    },
  );

  it("omits the default and still reads links without a due parameter", () => {
    expect(serializeFiltersToSearch({ ...EMPTY_FILTERS, due: "all" })).toBe("");
    expect(serializeFiltersToSearch({ query: "", status: "all", priority: "all" })).toBe("");
    expect(parseFiltersFromSearch("?status=open")).toEqual({
      ...EMPTY_FILTERS,
      status: "open",
      due: "all",
    });
  });
});
