// ISS-31: browser tests with playwright-core and the runner's Chrome.
// Run `npm run build` first. Starts vite preview, then checks real browser storage, downloads and reloads.
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { chromium } from "playwright-core";

const PORT = 4187;
const BASE = `http://127.0.0.1:${PORT}/`;
const KEY = "issuetracker.v1.issues";
const results = [];

const server = spawn(
  "npx",
  ["vite", "preview", "--host", "127.0.0.1", "--port", String(PORT), "--strictPort"],
  { stdio: "ignore" },
);

async function waitForServer() {
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch(BASE);
      if (res.ok) return;
    } catch {
      // not ready yet
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`vite preview did not start on ${BASE}. Run npm run build first.`);
}

function check(name, ok, detail = "") {
  results.push({ name, ok });
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok || !detail ? "" : ": " + detail}`);
}

const stored = (page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? "[]"), KEY);

async function freshPage(browser, { theme = "khaki", width = 1280 } = {}) {
  const context = await browser.newContext({
    viewport: { width, height: 900 },
    acceptDownloads: true,
    reducedMotion: "reduce",
  });
  await context.addInitScript((t) => {
    if (!sessionStorage.getItem("e2e-started")) {
      localStorage.clear();
      localStorage.setItem("issuetracker.v1.theme", JSON.stringify(t));
      sessionStorage.setItem("e2e-started", "1");
    }
  }, theme);
  const page = await context.newPage();
  await page.goto(BASE, { waitUntil: "networkidle" });
  return { context, page };
}

async function createIssue(page, title, assignee, due) {
  await page.getByRole("button", { name: "New issue", exact: true }).click();
  await page.getByRole("textbox", { name: "Title" }).fill(title);
  if (assignee) await page.getByRole("textbox", { name: "Assignee" }).fill(assignee);
  if (due) await page.locator("input[name=dueOn]").fill(due);
  await page.getByRole("button", { name: "Create issue" }).click();
  await page.getByRole("heading", { name: title }).waitFor();
}

async function runFlows(browser, theme) {
  const label = theme === "khaki" ? "light" : "dark";

  // create with assignee and due date, edit, mark done and reopen
  {
    const { context, page } = await freshPage(browser, { theme });
    await createIssue(page, "E2E created issue", "Alex", "2027-01-15");
    let issues = await stored(page);
    const created = issues.find((i) => i.title === "E2E created issue");
    check(
      `${label}: create an issue with assignee and due date`,
      created?.assignee === "Alex" && created?.dueOn === "2027-01-15",
      JSON.stringify(created),
    );

    const card = page.locator("article.issue", { hasText: "E2E created issue" });
    await card.getByRole("button", { name: "Edit" }).click();
    await page.getByRole("textbox", { name: "Title" }).fill("E2E edited issue");
    await page.getByRole("button", { name: "Save changes" }).click();
    await page.getByRole("heading", { name: "E2E edited issue" }).waitFor();
    issues = await stored(page);
    check(
      `${label}: edit the issue`,
      issues.some((i) => i.title === "E2E edited issue") &&
        !issues.some((i) => i.title === "E2E created issue"),
    );

    await page.getByRole("button", { name: "Mark done: E2E edited issue" }).click();
    issues = await stored(page);
    const done = issues.find((i) => i.title === "E2E edited issue")?.status === "done";
    await page.getByRole("button", { name: "Reopen: E2E edited issue" }).click();
    issues = await stored(page);
    const reopened = issues.find((i) => i.title === "E2E edited issue")?.status !== "done";
    check(`${label}: mark done and reopen`, done && reopened);
    await context.close();
  }

  // filters survive a reload
  {
    const { context, page } = await freshPage(browser, { theme });
    await page.locator('select[name="status"]').selectOption("done");
    await page.locator('select[name="due"]').selectOption("overdue");
    await page.reload({ waitUntil: "networkidle" });
    const status = await page.locator('select[name="status"]').inputValue();
    const due = await page.locator('select[name="due"]').inputValue();
    check(
      `${label}: status and due filters survive a reload`,
      status === "done" && due === "overdue",
      `${status}/${due} ${page.url()}`,
    );
    await context.close();
  }

  // delete after confirmation
  {
    const { context, page } = await freshPage(browser, { theme });
    await createIssue(page, "E2E delete me", "", "");
    const card = page.locator("article.issue", { hasText: "E2E delete me" });
    await card.getByRole("button", { name: "Delete", exact: true }).click();
    const stillThere = (await stored(page)).some((i) => i.title === "E2E delete me");
    await page.getByRole("dialog").getByRole("button", { name: "Delete issue" }).click();
    await card.waitFor({ state: "detached" });
    const gone = !(await stored(page)).some((i) => i.title === "E2E delete me");
    check(`${label}: delete an issue only after confirmation`, stillThere && gone);
    await context.close();
  }

  // backup download and restore into an empty browser
  {
    const { context, page } = await freshPage(browser, { theme });
    await createIssue(page, "E2E backup issue", "Sam", "");
    const before = await stored(page);
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: "Export JSON" }).click(),
    ]);
    const path = await download.path();
    const backup = readFileSync(path, "utf8");
    await context.close();

    const empty = await browser.newContext({
      viewport: { width: 1280, height: 900 },
      acceptDownloads: true,
    });
    await empty.addInitScript((key) => {
      if (!sessionStorage.getItem("e2e-started")) {
        localStorage.clear();
        localStorage.setItem(key, JSON.stringify([]));
        sessionStorage.setItem("e2e-started", "1");
      }
    }, KEY);
    const page2 = await empty.newPage();
    await page2.goto(BASE, { waitUntil: "networkidle" });
    const emptyCount = (await stored(page2)).length;
    await page2.locator('input[aria-label="Import backup JSON file"]').setInputFiles({
      name: download.suggestedFilename(),
      mimeType: "application/json",
      buffer: Buffer.from(backup),
    });
    const replace = page2.getByRole("button", { name: "Replace issues" });
    await replace.waitFor({ timeout: 5000 }).catch(() => undefined);
    if (await replace.count()) await replace.click();
    await page2
      .getByRole("heading", { name: "E2E backup issue" })
      .waitFor({ timeout: 5000 })
      .catch(() => undefined);
    const after = await stored(page2);
    check(
      `${label}: download a JSON backup and restore it into an empty browser`,
      emptyCount === 0 &&
        after.length === before.length &&
        after.some((i) => i.title === "E2E backup issue"),
      `empty ${emptyCount}, before ${before.length}, after ${after.length}`,
    );
    await empty.close();
  }

  // remove all example issues
  {
    const { context, page } = await freshPage(browser, { theme });
    await createIssue(page, "E2E own issue", "", "");
    const examplesBefore = (await stored(page)).filter((i) => i.example === true).length;
    await page.getByRole("button", { name: /Remove example issues/ }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Remove examples" }).click();
    const after = await stored(page);
    check(
      `${label}: remove all example issues and keep own issues`,
      examplesBefore > 0 &&
        after.every((i) => i.example !== true) &&
        after.some((i) => i.title === "E2E own issue"),
    );
    await context.close();
  }
}

async function runOverflow(browser, theme) {
  const { context, page } = await freshPage(browser, { theme, width: 390 });
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  check(`${theme} at 390 px: no horizontal overflow`, overflow <= 0, `${overflow}px`);
  await context.close();
}

let browser;
try {
  await waitForServer();
  browser = await chromium.launch({
    executablePath: process.env.CHROME || "/usr/bin/google-chrome",
    args: ["--no-sandbox"],
  });
  await runFlows(browser, "khaki");
  await runFlows(browser, "graphite");
  await runOverflow(browser, "khaki");
  await runOverflow(browser, "graphite");
} catch (error) {
  check("browser tests ran", false, error instanceof Error ? error.message : String(error));
} finally {
  await browser?.close();
  server.kill();
}

const failed = results.filter((r) => !r.ok).length;
console.log(`${results.length - failed} passed, ${failed} failed`);
process.exit(failed > 0 || results.length === 0 ? 1 : 0);
