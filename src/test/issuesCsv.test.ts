import { describe, expect, it } from "vitest";
import { escapeCsvCell, exportFilteredIssuesToCsv, issuesToCsv } from "../lib/issuesCsv";
import type { Issue } from "../lib/types";

const SAMPLE: Issue[] = [
  {
    id: "iss-1",
    title: 'Fix "login", urgently',
    description: "Line 1\nLine 2",
    status: "open",
    priority: "high",
    assignee: "Ali",
    dueOn: "2026-12-30",
    createdAt: "2026-12-01T10:00:00.000Z",
    updatedAt: "2026-12-02T10:00:00.000Z",
    example: false,
  },
  {
    id: "iss-2",
    title: '=HYPERLINK("https://evil.example","click")',
    description: "+SUM(A1:A2)",
    status: "done",
    priority: "low",
    assignee: "@admin",
    dueOn: "",
    createdAt: "2026-12-03T10:00:00.000Z",
    updatedAt: "2026-12-03T10:00:00.000Z",
    example: false,
  },
];

describe("escapeCsvCell", () => {
  it("quotes commas, quotes, and newlines per RFC-4180", () => {
    expect(escapeCsvCell('Fix "login", urgently')).toBe('"Fix ""login"", urgently"');
    expect(escapeCsvCell("a\nb")).toBe('"a\nb"');
  });

  it("neutralizes spreadsheet formulas while preserving plain negative numbers", () => {
    expect(escapeCsvCell("=SUM(A1:A2)")).toBe("'=SUM(A1:A2)");
    expect(escapeCsvCell("+1+1")).toBe("'+1+1");
    expect(escapeCsvCell("@cmd")).toBe("'@cmd");
    expect(escapeCsvCell("-cmd")).toBe("'-cmd");
    expect(escapeCsvCell("-42.5")).toBe("-42.5");
  });
});

describe("issuesToCsv & exportFilteredIssuesToCsv", () => {
  it("starts with UTF-8 BOM and uses CRLF line endings", () => {
    const csv = issuesToCsv(SAMPLE);
    expect(
      csv.startsWith("\uFEFFID,Title,Status,Priority,Assignee,Due,Created,Updated,Description\r\n"),
    ).toBe(true);
    expect(csv).toContain('"Fix ""login"", urgently"');
    expect(csv).toContain('"' + "'=HYPERLINK(" + '""https://evil.example"",""click"")' + '"');
  });

  it("exports only issues matching active filters and sort", () => {
    const csv = exportFilteredIssuesToCsv(
      SAMPLE,
      { query: "", status: "open", priority: "all", due: "all" },
      "newest",
      new Date("2026-12-22T12:00:00.000Z"),
    );
    expect(csv).toContain("iss-1");
    expect(csv).not.toContain("iss-2");
  });
});
