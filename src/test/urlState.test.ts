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
