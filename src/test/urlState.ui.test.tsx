import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { App } from "../App";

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
