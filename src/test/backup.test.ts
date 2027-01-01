import { describe, expect, it } from "vitest";
import { BACKUP_VERSION, backupFilename, parseBackup, serializeBackup } from "../lib/backup";
import { cloneExamples } from "../lib/issues";

describe("JSON backup", () => {
  it("round-trips a list of issues with version metadata", () => {
    const issues = cloneExamples();
    const now = new Date("2026-12-21T10:30:00.000Z");
    const raw = serializeBackup(issues, now);
    const parsed = parseBackup(raw);

    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.exportedAt).toBe(now.toISOString());
    expect(parsed.issues).toEqual(issues.map((i) => ({ ...i, checklist: [] })));

    const decoded = JSON.parse(raw) as { version: number };
    expect(decoded.version).toBe(BACKUP_VERSION);
  });

  it("migrates legacy issues without updatedAt inside a v1 backup", () => {
    const first = cloneExamples()[0];
    expect(first).toBeDefined();
    if (!first) return;
    const legacy = {
      id: first.id,
      title: first.title,
      description: first.description,
      status: first.status,
      priority: first.priority,
      createdAt: first.createdAt,
      example: first.example,
    };
    const raw = JSON.stringify({
      version: 1,
      exportedAt: "2026-12-21T10:30:00.000Z",
      issues: [legacy],
    });
    const parsed = parseBackup(raw);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.issues[0]?.updatedAt).toBe(first.createdAt);
  });

  it("rejects malformed JSON", () => {
    const parsed = parseBackup("{ not json");
    expect(parsed.ok).toBe(false);
    if (parsed.ok) return;
    expect(parsed.error).toMatch(/not valid JSON/i);
  });

  it("rejects unsupported backup versions", () => {
    const raw = JSON.stringify({
      version: 2,
      exportedAt: "2026-12-21T10:30:00.000Z",
      issues: [],
    });
    const parsed = parseBackup(raw);
    expect(parsed.ok).toBe(false);
    if (parsed.ok) return;
    expect(parsed.error).toMatch(/version/i);
  });

  it("rejects corrupt issue payloads", () => {
    const raw = JSON.stringify({
      version: 1,
      exportedAt: "2026-12-21T10:30:00.000Z",
      issues: [{ id: "1", title: "", status: "broken", priority: "high" }],
    });
    const parsed = parseBackup(raw);
    expect(parsed.ok).toBe(false);
    if (parsed.ok) return;
    expect(parsed.error).toMatch(/invalid backup/i);
  });

  it("builds a dated filename", () => {
    expect(backupFilename(new Date("2026-12-21T10:30:00.000Z"))).toBe(
      "issues-backup-2026-12-21.json",
    );
  });
});
