// Dev-only: the phone reader never slides sideways (aboard #542). A temporary
// issue of long unbroken text — form blanks, dates, addresses, a long heading,
// caption and sponsor name — is read at 320 and 390px, at the default and the
// largest text: nothing passes the phone's width, and each body-text blank keeps to
// one line without loosening the lines around it. The flipbook and the print page
// still get plain underscores.
//
// Measures text rectangles against the width the phone was given: the reader
// clips, so scrollWidth hides an overflow, and innerWidth grows with the page
// on an emulated phone. Mints its own admin, session and issue and removes them.
// The discussion sheet is checked only where discussion is switched on.
// Run: npx tsx --tsconfig scripts/tsconfig.json scripts/dev-mobile-overflow-gate.mts <base-url> [shots-dir]
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import postgres from "postgres";
import { chromium, type Page } from "playwright";
import type { IssueContent } from "../src/lib/blocks";
import { hashSessionToken } from "../src/lib/session-token.ts";

const base = process.argv[2] ?? "http://localhost:3000";
assert(["localhost", "127.0.0.1"].includes(new URL(base).hostname));
const shots = process.argv[3];
if (shots) mkdirSync(shots, { recursive: true });
for (const file of [".env", ".env.local"])
  if (existsSync(file)) process.loadEnvFile(file);

const sql = postgres(process.env.DATABASE_URL!);
const printToken = createHash("sha256")
  .update(`${process.env.AUTH_SECRET}:pdf-print`)
  .digest("hex");
const userId = crypto.randomUUID();
const issueId = crypto.randomUUID();
const token = crypto.randomUUID();

const ok = (cond: unknown, msg: string) => {
  assert(cond, `FAIL: ${msg}`);
  console.log(`  ok — ${msg}`);
};
const heading = (name: string) => console.log(`\n── ${name} `.padEnd(74, "─"));

const t = (text: string, ...marks: string[]) => ({
  type: "text",
  text,
  ...(marks.length && { marks: marks.map((type) => ({ type })) }),
});
const p = (...content: unknown[]) => ({ type: "paragraph", content });
const li = (...content: unknown[]) => ({ type: "listItem", content });
const text = (id: string, ...content: unknown[]) => ({
  id,
  type: "text",
  text: { type: "doc", content },
});
const LONG = "_".repeat(51);
const BLANKS = 7;
const WORD = "Supercalifragilisticexpialidocious";

const [image] = await sql<{ id: string }[]>`select id from images limit 1`;
assert(image, "needs at least one image row");

const content = {
  version: 14,
  pages: [
    {
      id: "p-cover",
      cover: true,
      blocks: [
        {
          id: "cv",
          type: "heading",
          kicker: "Scratch",
          title: `${WORD} Cover`,
        },
        { id: "cv-text", type: "text", text: `Sign here ${LONG}` },
      ],
    },
    {
      id: "p-form",
      blocks: [
        { id: "form", type: "heading", kicker: "", title: "Entry form" },
        text(
          "fields",
          p(t("An ordinary line")),
          p(t("Full name: "), t(LONG)),
          p(t("Phone: ______________")),
          p(t(LONG)),
          p(t("Date of birth: __/__/____")),
          p(t("Signed "), t("_".repeat(40), "bold"), t(" Date __/__/__")),
        ),
        text("list", {
          type: "bulletList",
          content: [
            li(p(t(`Club: ${LONG}`))),
            li(p(t("First "), t("________"), t(" last "), t(LONG))),
          ],
        }),
      ],
    },
    {
      id: "p-long",
      blocks: [
        { id: "h1", type: "heading", kicker: WORD.repeat(2), title: WORD },
        {
          id: "h2",
          type: "heading",
          level: "section",
          kicker: "",
          title: `Pseudo${WORD}`,
        },
        {
          id: "h3",
          type: "heading",
          level: "paragraph",
          kicker: "",
          title: WORD.repeat(2),
        },
        text(
          "links",
          p(
            t(
              "Enter at https://www.example.org/competitions/regional-championships/entry-form",
            ),
          ),
          p(
            t(
              "Write to competitions.secretary@a-very-long-club-name.example.org",
            ),
          ),
        ),
        {
          id: "pic",
          type: "image",
          imageId: image.id,
          alt: "",
          caption: `Photo: ${WORD.repeat(3)}`,
        },
        { id: "sp", type: "sponsor", name: WORD.repeat(2), href: "" },
      ],
    },
    {
      id: "p-photo",
      blocks: [
        {
          id: "full",
          type: "image",
          imageId: image.id,
          alt: "",
          caption: "",
          align: "page-fill",
          width: 100,
        },
      ],
    },
  ],
} as unknown as IssueContent;

/** Text whose rectangle passes the phone's sides, under `root`. The hidden end
 *  of a trimmed blank still reports its full width, so its box stands for it. */
const spills = (page: Page, width: number, root = "body") =>
  page.evaluate(
    ([w, sel]) => {
      const out: string[] = [];
      const walker = document.createTreeWalker(
        document.querySelector(sel as string)!,
        NodeFilter.SHOW_TEXT,
      );
      while (walker.nextNode()) {
        const node = walker.currentNode;
        const el = node.parentElement!;
        if (!node.textContent?.trim() || !el.checkVisibility()) continue;
        if (el.closest("script, style, nextjs-portal")) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        const blank = el.closest(".form-blank");
        const rects = blank
          ? [blank.getBoundingClientRect()]
          : range.getClientRects();
        for (const r of rects)
          if (r.width > 0 && (r.right > (w as number) + 0.5 || r.left < -0.5)) {
            out.push(
              `${node.textContent.slice(0, 30)} → ${Math.round(r.right)}`,
            );
            break;
          }
      }
      return out;
    },
    [width, root] as const,
  );

const browser = await chromium.launch();
try {
  await sql`insert into users (id, email, is_admin, subscribed, email_verified)
            values (${userId}, ${`scratch-542-${userId.slice(0, 8)}@example.invalid`}, true, false, now())`;
  await sql`insert into sessions (session_token, user_id, expires)
            values (${hashSessionToken(token)}, ${userId}, now() + interval '1 hour')`;
  const [issue] = await sql<{ number: number }[]>`
    insert into issues (id, number, title, theme, status, content, published_at)
    values (${issueId}, (select coalesce(max(number), 0) + 1 from issues),
            'Scratch 542', 'classic', 'published', ${sql.json(content as never)}, now())
    returning number`;
  const url = `${base}/read/${issue!.number}`;
  const cookies = [{ name: "authjs.session-token", value: token, url: base }];

  for (const width of [320, 390]) {
    const ctx = await browser.newContext({
      viewport: { width, height: 760 },
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
      reducedMotion: "reduce",
    });
    await ctx.addCookies(cookies);
    const page = await ctx.newPage();
    await page.goto(url);
    await page.locator("#heading-form").waitFor();
    for (const size of ["default", "largest"]) {
      if (size === "largest")
        for (let i = 0; i < 4; i++)
          await page.getByRole("button", { name: "Larger text" }).click();
      const shot = async (name: string, selector?: string) => {
        if (!shots) return;
        if (selector)
          await page.locator(selector).evaluate((el) => el.scrollIntoView());
        await page.waitForTimeout(300);
        await page.screenshot({
          path: path.join(shots, `${width}-${size}-${name}.jpg`),
          type: "jpeg",
          quality: 80,
        });
      };
      heading(`${width}px, ${size} text`);

      const over = await spills(page, width);
      ok(!over.length, `no text passes the phone's width ${over.join(" | ")}`);
      // An emulated phone widens innerWidth to fit what sticks out, so put
      // something too wide on the page and see that the clip holds it.
      const held = await page.evaluate(async () => {
        const wide = document.createElement("div");
        wide.style.cssText = "width: 900px; height: 1px";
        document.querySelector("article")!.append(wide);
        await new Promise((r) => setTimeout(r, 200));
        const { innerWidth } = window;
        wide.remove();
        return innerWidth;
      });
      ok(held === width, `the page stays ${held}px wide around a wide item`);

      const blanks = await page.locator(".form-blank").evaluateAll((els) =>
        els.map((el) => {
          const box = el.getBoundingClientRect();
          const column = el.closest("p")!.getBoundingClientRect();
          const line = parseFloat(getComputedStyle(el).lineHeight);
          return {
            rows: el.getClientRects().length,
            lines: box.height / line,
            inside: box.right <= column.right + 0.5,
            // Whole lines: a gap under a blank would leave a remainder.
            paragraph: column.height / line,
          };
        }),
      );
      ok(blanks.length === BLANKS, `${blanks.length} blanks are trimmed`);
      ok(
        blanks.every(
          (b) => b.rows === 1 && Math.abs(b.lines - 1) < 0.05 && b.inside,
        ),
        `each blank is one line inside the column (${blanks.map((b) => `${b.rows}×${b.lines.toFixed(2)}`).join(", ")})`,
      );
      ok(
        blanks.every(
          (b) => Math.abs(b.paragraph - Math.round(b.paragraph)) < 0.05,
        ),
        `lines with a blank are spaced like the rest (${blanks.map((b) => b.paragraph.toFixed(2)).join(", ")})`,
      );
      const photo = await page
        .locator('[data-reader-page="p-photo"] img')
        .boundingBox();
      ok(
        photo && Math.abs(photo.x) < 1 && Math.abs(photo.width - width) < 1,
        "a full-page photo still runs the full width",
      );
      await shot("cover", "[data-reader-page=p-cover]");
      await shot("form", "[data-reader-page=p-form]");
      await shot("form-list", '[data-reader-page="p-form"] ul');
      await shot("long-words", "[data-reader-page=p-long]");
      await shot("sponsor", '[data-reader-page="p-long"] figure');

      await page.evaluate(() => window.scrollTo(0, 0));
      await page.getByRole("button", { name: "Contents" }).click();
      const drawer = page.getByRole("dialog", { name: "In this issue" });
      await drawer.waitFor();
      ok(
        !(await spills(page, 250, '[role="dialog"]')).length,
        "the contents drawer holds a long heading",
      );
      await shot("contents");
      await drawer.getByRole("button", { name: "Entry form" }).click();
      await page.waitForTimeout(300);
      const top = await page
        .locator("#heading-form")
        .evaluate((el) => el.getBoundingClientRect().top);
      ok(top >= 0 && top < 40, "a contents jump lands on its heading");

      const talk = page.getByRole("button", { name: /discussion/i });
      if (await talk.count()) {
        const box = await talk.first().boundingBox();
        ok(
          box && box.x + box.width <= width && box.y + box.height <= 760,
          "the discussion button floats on screen",
        );
        await talk.first().click();
        await page.locator("#discussion-composer").waitFor();
        ok(
          !(await spills(page, width, '[role="dialog"]')).length,
          "the discussion sheet fits",
        );
        await shot("discussion");
        await page.keyboard.press("Escape");
        await page.locator('[role="dialog"]').waitFor({ state: "detached" });
      }
    }
    await ctx.close();
  }

  heading("the flipbook and the print page");
  const ctx = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
  });
  await ctx.addCookies(cookies);
  const page = await ctx.newPage();
  await page.goto(url);
  await page.getByRole("button", { name: "Next", exact: true }).click();
  const plain = async (surface: string) => {
    const field = page.locator(`p:text-is("Full name: ${LONG}")`).first();
    await field.waitFor();
    ok(
      (await field.locator("span").count()) === 0 &&
        (await page.locator(".form-blank").count()) === 0,
      `${surface} draws plain underscores`,
    );
  };
  await plain("the flipbook");
  await page.goto(`${url}/print?token=${printToken}`);
  await plain("the print page");
  console.log("\nall passed");
} finally {
  await browser.close();
  await sql`delete from issues where id = ${issueId}`;
  await sql`delete from sessions where user_id = ${userId}`;
  await sql`delete from users where id = ${userId}`;
  console.log("scratch rows removed");
  await sql.end();
}
