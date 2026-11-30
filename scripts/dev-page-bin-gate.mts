// The page bin (aboard #5) in Chromium against a running dev server: delete
// page 5 from the rail (the "moved to the Bin" toast), keep editing, restore it
// from the Bin tab — in place, exact, one undo step, saved — the preview page,
// the empty Bin, a published issue, a stale tab's conflict and the phone width.
//
//   npx tsx --tsconfig scripts/tsconfig.json scripts/dev-page-bin-gate.mts <base-url> [shots-dir]
//
// SAFETY: writes the local database only. Its admin, session and issues are
// its own, tracked by id and removed in the finally.
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { desc, eq, inArray } from "drizzle-orm";
import { chromium, type Page as Tab } from "playwright";
import { db } from "../src/db";
import { issues, sessions, users } from "../src/db/schema";
import { deletedPages } from "../src/db/schema-versions";
import type { Page } from "../src/lib/blocks";
import { createId } from "../src/lib/id";
import { hashSessionToken } from "../src/lib/session-token";
import { createIssue, deleteIssues, getIssue } from "../src/server/issues";

process.loadEnvFile?.(".env.local");

const BASE = process.argv[2]?.replace(/\/$/, "");
const SHOTS = process.argv[3];
if (!BASE) throw new Error("usage: dev-page-bin-gate.mts <base-url> [shots]");

const ok = (cond: unknown, msg: string) => {
  if (!cond) throw new Error(`FAIL: ${msg}`);
  console.log(`ok — ${msg}`);
};

const made = { issues: [] as string[], user: createId() };

async function until<T>(fn: () => Promise<T | null | false>, what: string) {
  for (let i = 0; i < 60; i++) {
    const value = await fn();
    if (value) return value;
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`timed out waiting for ${what}`);
}

const pageIds = async (id: string) =>
  (await getIssue(id))!.content.pages.map((p) => p.id);

try {
  await db.insert(users).values({
    id: made.user,
    email: `gate-bin-${made.user}@example.test`,
    isAdmin: true,
    subscribed: false,
    emailVerified: new Date(),
  });
  const token = `gate-bin-${createId()}`;
  await db.insert(sessions).values({
    sessionToken: hashSessionToken(token),
    userId: made.user,
    expires: new Date(Date.now() + 86_400_000),
  });

  // A real issue's pages, so the shots look like a magazine.
  const [source] = await db
    .select({ content: issues.content })
    .from(issues)
    .where(eq(issues.status, "published"))
    .orderBy(desc(issues.number))
    .limit(1);
  if (!source || source.content.pages.length < 6)
    throw new Error("needs a published issue of six pages or more");
  const issue = await createIssue({ footerMarkSize: 27, footerTextSize: 10 });
  made.issues.push(issue.id);
  await db
    .update(issues)
    .set({ content: source.content, title: "Page bin gate" })
    .where(eq(issues.id, issue.id));
  const original = source.content.pages;
  const five = original[4]!;

  if (SHOTS) await mkdir(SHOTS, { recursive: true });
  const shot = async (tab: Tab, name: string) => {
    if (!SHOTS) return;
    await tab.screenshot({
      path: path.join(SHOTS, `${name}.jpg`),
      type: "jpeg",
      quality: 80,
    });
  };

  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    await context.addCookies([
      { name: "authjs.session-token", value: token, url: BASE },
    ]);
    const tab = await context.newPage();
    const editor = `${BASE}/admin/issues/${issue.id}/edit`;
    const openBin = async (t: Tab) => {
      await t.getByRole("button", { name: "Panel", exact: true }).click();
      const choice = t.locator("[data-surface-choice]");
      if (await choice.count())
        await choice.getByRole("button", { name: "Bin" }).click();
      else await t.getByRole("tab", { name: "Bin" }).click();
      await t.waitForTimeout(500);
    };

    // An empty Bin says what it is for.
    await tab.goto(editor);
    await openBin(tab);
    await tab.waitForSelector("[data-bin-empty]");
    ok(true, "a fresh issue's Bin shows the empty state");
    await shot(tab, "bin-empty");
    // Opening saves once (normalising the copied pages); let it land first.
    await tab.waitForTimeout(2000);
    await tab.reload();

    // Delete page 5 from the rail.
    await tab.getByRole("button", { name: "Delete page 5" }).click();
    const toast = tab.getByRole("status").filter({ hasText: "Page 5" });
    ok(
      (await toast.textContent())?.includes("Page 5 moved to the Bin"),
      "the toast says the page went to the Bin",
    );
    await shot(tab, "toast-moved-to-bin");
    await until(
      async () => !(await pageIds(issue.id)).includes(five.id),
      "the deletion to save",
    );
    const binned = await until(
      async () =>
        (
          await db
            .select()
            .from(deletedPages)
            .where(eq(deletedPages.issueId, issue.id))
        )[0] ?? null,
      "the bin row",
    );
    ok(
      isDeepStrictEqual(binned.page, five) && binned.pageNumber === 5,
      "the save binned page 5 exactly",
    );

    // Keep editing: add a page at the end.
    await tab.getByRole("button", { name: "Add", exact: true }).click();
    await tab.getByRole("button", { name: /^Blank page/ }).click();
    const afterEdit = await until(async () => {
      const ids = await pageIds(issue.id);
      return ids.length === original.length ? ids : null;
    }, "the later edit to save");

    // Restore it from the Bin.
    await openBin(tab);
    const row = tab.locator(`[data-bin-entry="${binned.id}"]`);
    await row.waitFor();
    await tab.waitForTimeout(400);
    await shot(tab, "bin-entries");
    const preview = await row
      .getByRole("link", { name: /^Preview/ })
      .getAttribute("href");
    // The preview page, before the restore clears the entry.
    const view = await context.newPage();
    await view.goto(BASE + preview!);
    await view.getByText("Deleted page").waitFor();
    await view.waitForTimeout(800);
    ok(true, "the preview page shows the deleted page");
    await shot(view, "preview-desktop");
    await view.close();

    await row.getByRole("button", { name: /^Restore/ }).click();
    await tab.getByText("Page restored as page 5.").waitFor();
    ok((await row.count()) === 0, "the restored entry leaves the list");
    await shot(tab, "after-restore");
    const restored = await until(async () => {
      const now = (await getIssue(issue.id))!.content.pages;
      return now.length === original.length + 1 ? now : null;
    }, "the restore to save");
    ok(isDeepStrictEqual(restored[4], five), "page 5 is back exactly in place");
    ok(
      isDeepStrictEqual(
        restored.filter((p: Page) => p.id !== five.id).map((p) => p.id),
        afterEdit,
      ),
      "the later edits are intact",
    );
    await tab.waitForSelector("[data-bin-empty]");
    ok(true, "the Bin is empty again");

    // One undo step: Ctrl+Z takes it out, and the Bin offers it again.
    await tab.locator("body").click({ position: { x: 5, y: 5 } });
    await tab.keyboard.press("Control+z");
    // Offered again at once; its save re-bins it under a new entry.
    const again = tab
      .locator("[data-bin-entry]")
      .filter({ hasText: /Was page 5 ·/ });
    await again.waitFor();
    ok(true, "undo removes the page and the Bin offers it again");
    await until(
      async () => !(await pageIds(issue.id)).includes(five.id),
      "the undo to save",
    );
    await tab.waitForTimeout(1000);
    ok((await again.count()) === 1, "after its save it is listed once");
    await tab.keyboard.press("Control+Shift+z");
    await again.waitFor({ state: "detached" });
    await until(
      async () => (await pageIds(issue.id)).includes(five.id),
      "the redo to save",
    );

    // A stale tab: B was opened before A's next save, so its restore conflicts.
    await tab.getByRole("button", { name: "Delete page 3" }).click();
    await until(
      async () => !(await pageIds(issue.id)).includes(original[2]!.id),
      "page 3's deletion to save",
    );
    const stale = await context.newPage();
    await stale.goto(editor);
    await tab.getByRole("button", { name: "Delete page 2" }).click();
    await until(
      async () => !(await pageIds(issue.id)).includes(original[1]!.id),
      "page 2's deletion to save",
    );
    await openBin(stale);
    await stale.locator("[data-bin-entry]").first().waitFor();
    await stale
      .locator("[data-bin-entry]")
      .first()
      .getByRole("button", { name: /^Restore/ })
      .click();
    await stale.getByText("Changed somewhere else").waitFor();
    ok(true, "a stale tab's restore gets the usual conflict");
    await stale.close();

    // A published issue bins the same way.
    await db
      .update(issues)
      .set({
        status: "published",
        number: 900_000 + Math.floor(Math.random() * 1000),
      })
      .where(eq(issues.id, issue.id));
    await tab.goto(editor);
    const before = await pageIds(issue.id);
    await tab.getByRole("button", { name: "Delete page 4" }).click();
    await until(
      async () => !(await pageIds(issue.id)).includes(before[3]!),
      "the published deletion to save",
    );
    await openBin(tab);
    await tab.locator("[data-bin-entry]").first().waitFor();
    await tab
      .locator("[data-bin-entry]")
      .first()
      .getByRole("button", { name: /^Restore/ })
      .click();
    await until(
      async () => isDeepStrictEqual(await pageIds(issue.id), before),
      "the published restore to save",
    );
    ok(true, "a published issue's page is binned and restored");

    // With the Bin open, a page deleted from the rail shows once its save
    // lands; the cover, put back, goes in front and takes the cover back.
    const coverId = before[0]!;
    await tab.locator("[data-bin-entry], [data-bin-empty]").first().waitFor();
    await tab.waitForTimeout(500);
    const listed = await tab.locator("[data-bin-entry]").count();
    await tab.getByRole("button", { name: "Delete page 1" }).click();
    await tab.locator("[data-bin-entry]").nth(listed).waitFor();
    ok(true, "an open Bin shows a page deleted after it loaded");
    await tab
      .locator("[data-bin-entry]")
      .filter({ hasText: /Was page 1 ·/ })
      .getByRole("button", { name: /^Restore/ })
      .click();
    const front = await until(async () => {
      const pages = (await getIssue(issue.id))!.content.pages;
      return pages[0]?.id === coverId ? pages : null;
    }, "the cover's restore to save");
    ok(
      front[0]!.cover === true && !front.slice(1).some((p: Page) => p.cover),
      "a restored cover goes back in front and is the only cover",
    );

    // A phone has no editor (it says so), so its Bin is the preview's width.
    const listedHref = await tab
      .locator("[data-bin-entry]")
      .first()
      .getByRole("link", { name: /^Preview/ })
      .getAttribute("href");
    await tab.setViewportSize({ width: 390, height: 844 });
    await tab.goto(BASE + listedHref!);
    await tab.getByText("Deleted page").waitFor();
    await tab.waitForTimeout(800);
    await shot(tab, "preview-phone");
    ok(true, "the preview reads at a phone's width");
  } finally {
    await browser.close();
  }
  console.log("\nall passed");
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await deleteIssues(made.issues);
  await db.delete(users).where(inArray(users.id, [made.user]));
  process.exit();
}
