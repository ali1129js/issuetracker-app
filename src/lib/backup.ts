import { z } from "zod";
import { issuesSchema } from "./storage";
import type { Issue } from "./types";

export const BACKUP_VERSION = 1 as const;

const isoDate = z.string().refine((value) => !Number.isNaN(Date.parse(value)), "invalid date");

export const backupSchema = z.object({
  version: z.literal(BACKUP_VERSION),
  exportedAt: isoDate,
  issues: issuesSchema,
});

export interface IssueBackup {
  version: typeof BACKUP_VERSION;
  exportedAt: string;
  issues: Issue[];
}

export type ParseBackupResult =
  { ok: true; issues: Issue[]; exportedAt: string } | { ok: false; error: string };

export function serializeBackup(issues: Issue[], now: Date = new Date()): string {
  const payload: IssueBackup = {
    version: BACKUP_VERSION,
    exportedAt: now.toISOString(),
    issues: issues.map((issue) => ({
      ...issue,
      checklist: (issue.checklist ?? []).map((item) => ({ ...item })),
    })),
  };
  return JSON.stringify(payload, null, 2);
}

export function parseBackup(raw: string): ParseBackupResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, error: "Could not read backup: file is not valid JSON." };
  }

  const result = backupSchema.safeParse(parsed);
  if (!result.success) {
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      "version" in parsed &&
      (parsed as { version: unknown }).version !== BACKUP_VERSION
    ) {
      return {
        ok: false,
        error: `Unsupported backup version. Expected version ${BACKUP_VERSION}.`,
      };
    }
    return {
      ok: false,
      error: "Invalid backup file: expected a version 1 Issue Tracker backup.",
    };
  }

  return {
    ok: true,
    issues: result.data.issues,
    exportedAt: result.data.exportedAt,
  };
}

export function backupFilename(now: Date = new Date()): string {
  const date = now.toISOString().slice(0, 10);
  return `issues-backup-${date}.json`;
}

export function downloadBackup(issues: Issue[], now: Date = new Date()): string {
  const filename = backupFilename(now);
  const blob = new Blob([serializeBackup(issues, now)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  return filename;
}

export function readFileText(file: File): Promise<string> {
  if (typeof file.text === "function") {
    return file.text();
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : "");
    reader.onerror = () => reject(reader.error ?? new Error("Failed to read file"));
    reader.readAsText(file);
  });
}
