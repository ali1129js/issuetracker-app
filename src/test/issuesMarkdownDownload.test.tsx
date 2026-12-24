import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "../App";
import {
  downloadIssuesMarkdown,
  issuesMarkdownFilename,
  issuesToMarkdown,
} from "../lib/issuesMarkdown";
import type { Issue } from "../lib/types";

const sample: Issue[] = [
  {
    id: "a1",
    title: "Fix login | bug",
    description: "",
    status: "open",
    priority: "high",
    createdAt: "2026-12-01T10:00:00.000Z",
    updatedAt: "2026-12-01T10:00:00.000Z",
    example: false,
  },
];

describe("Markdown download helper (ISS-21)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it("names the file issues-<date>.md", () => {
    expect(issuesMarkdownFilename(new Date("2026-12-24T12:00:00.000Z"))).toBe(
      "issues-2026-12-24.md",
    );
  });

  it("downloads the same Markdown as Copy as Markdown", () => {
    const captured: BlobPart[][] = [];
    const RealBlob = globalThis.Blob;
    vi.spyOn(globalThis, "Blob").mockImplementation(function (
      parts?: BlobPart[],
      options?: BlobPropertyBag,
    ) {
      if (parts) captured.push(parts);
      return new RealBlob(parts, options);
    } as unknown as typeof Blob);
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:issues-md");
    const revoke = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    let downloadName = "";
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      downloadName = this.download;
    });

    const name = downloadIssuesMarkdown(sample, new Date("2026-12-24T12:00:00.000Z"));

    expect(name).toBe("issues-2026-12-24.md");
    expect(downloadName).toBe("issues-2026-12-24.md");
    expect(String(captured[0]?.[0])).toBe(issuesToMarkdown(sample));
    expect(revoke).toHaveBeenCalledWith("blob:issues-md");
  });
});

describe("Download .md button (ISS-21)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it("sits next to Copy as Markdown and downloads only the filtered issues", async () => {
    const user = userEvent.setup();
    const captured: BlobPart[][] = [];
    const RealBlob = globalThis.Blob;
    vi.spyOn(globalThis, "Blob").mockImplementation(function (
      parts?: BlobPart[],
      options?: BlobPropertyBag,
    ) {
      if (parts) captured.push(parts);
      return new RealBlob(parts, options);
    } as unknown as typeof Blob);
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:issues-md");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    render(<App />);
    const button = screen.getByRole("button", { name: "Download .md" });
    const copy = screen.getByRole("button", { name: "Copy as Markdown" });
    expect(copy.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    await user.selectOptions(screen.getByLabelText("Status"), "done");
    const doneTitles = screen
      .queryAllByRole("heading", { level: 3 })
      .map((h) => h.textContent ?? "");
    await user.click(button);

    expect(click).toHaveBeenCalledTimes(1);
    const text = String(captured[0]?.[0] ?? "");
    expect(text.startsWith("# Issues (")).toBe(true);
    expect(text).not.toContain("| Open |");
    for (const title of doneTitles) {
      if (title) expect(text).toContain(title);
    }
  });
});
