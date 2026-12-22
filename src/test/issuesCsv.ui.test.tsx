import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "../App";

describe("Export CSV UI", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it("exports only currently filtered issues when clicking Export CSV", async () => {
    const user = userEvent.setup();
    const capturedParts: BlobPart[][] = [];
    const RealBlob = globalThis.Blob;
    vi.spyOn(globalThis, "Blob").mockImplementation(function (
      parts?: BlobPart[],
      options?: BlobPropertyBag,
    ) {
      if (parts) capturedParts.push(parts);
      return new RealBlob(parts, options);
    } as unknown as typeof Blob);
    const createObjectURL = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:issues-csv");
    const revokeObjectURL = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    render(<App />);
    const statusSelect = screen.getByLabelText("Status");
    await user.selectOptions(statusSelect, "done");

    const exportBtn = screen.getByRole("button", { name: "Export CSV" });
    await user.click(exportBtn);

    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:issues-csv");
    expect(capturedParts).toHaveLength(1);
    const text = String(capturedParts[0]?.[0] ?? "");
    expect(text.startsWith("\uFEFFID,Title,Status")).toBe(true);
    expect(text).toContain(",Done,");
    expect(text).not.toContain(",Open,");
  });
});
