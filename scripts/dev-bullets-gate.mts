// Dev-only: list bullets (content v13, aboard #4) in the editor, headless
// against a running dev server. The bullet and size menus write the list's
// attrs; a library entry stores its picture and size; new lists (toggle and
// "- ") take the magazine default, a list made beside another keeps that
// list's bullet, Tab nests a disc; an older list stays without attrs; the
// preview draws a preset beside the browser's disc.
//
// Mints its own scratch admin, session, draft issue and library entry (on an
// existing image row, which it leaves alone), and puts settings.default_bullet
// back as it found it. Never seeds.
// Run: npx tsx --tsconfig scripts/tsconfig.json scripts/dev-bullets-gate.mts <base-url>
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import postgres from "postgres";
import { chromium, type Page } from "playwright";
import type { IssueContent } from "../src/lib/blocks";
import { hashSessionToken } from "../src/lib/session-token.ts";

const base = process.argv[2] ?? "http://localhost:3404";
assert(["localhost", "127.0.0.1"].includes(new URL(base).hostname));
for (const file of [".env", ".env.local"])
  if (existsSync(file)) process.loadEnvFile(file);

const sql = postgres(process.env.DATABASE_URL!);
const userId = crypto.randomUUID();
const issueId = crypto.randomUUID();
const bulletId = crypto.randomUUID();
const token = crypto.randomUUID();
const email = `scratch-4-${userId.slice(0, 8)}@example.invalid`;

const ok = (cond: unknown, msg: string) => {
  assert(cond, `FAIL: ${msg}`);
  console.log(`  ok — ${msg}`);
};
const heading = (name: string) => console.log(`\n── ${name} `.padEnd(74, "─"));

const p = (text: string) => ({
  type: "paragraph",
  content: [{ type: "text", text }],
});
const li = (...content: unknown[]) => ({ type: "listItem", content });
const content = {
  version: 12,
  pages: [
    {
      id: "p-cover",
      cover: true,
      blocks: [{ id: "cv", type: "heading", kicker: "", title: "Scratch 4" }],
    },
    {
      id: "p2",
      blocks: [
        {
          id: "old",
          type: "text",
          text: {
            type: "doc",
            content: [
              {
                type: "bulletList",
                content: [li(p("Older one")), li(p("Older two"))],
              },
            ],
          },
        },
        {
          id: "work",
          type: "text",
          text: {
            type: "doc",
            content: [
              p("Intro"),
              {
                type: "bulletList",
                content: [li(p("First")), li(p("Second"))],
              },
              p("Beside the list"),
              p("Gap"),
              p("Make me a list"),
            ],
          },
        },
      ],
    },
  ],
} as unknown as IssueContent;

type List = {
  attrs?: {
    bullet?: {
      kind: string;
      preset?: string;
      imageId?: string;
      scale?: number;
    };
    size?: string;
  };
  content: { content: unknown[] }[];
};
const lists = async (blockId: string): Promise<List[]> => {
  const [row] = await sql<
    { content: IssueContent }[]
  >`select content from issues where id = ${issueId}`;
  const block = row!.content.pages[1]!.blocks.find((b) => b.id === blockId) as {
    text: { content: { type: string }[] };
  };
  return block.text.content.filter(
    (n) => n.type === "bulletList",
  ) as unknown as List[];
};
const settled = (page: Page) =>
  page
    .waitForFunction(() => !document.body.innerText.includes("Saving"), null, {
      timeout: 15_000,
    })
    .then(() => page.waitForTimeout(400));

const [image] = await sql<{ id: string }[]>`select id from images limit 1`;
assert(image, "needs at least one image row to stand in for a bullet picture");
const [original] = await sql<
  { default_bullet: string | null }[]
>`select default_bullet from settings where id = 1`;
const hadRow = Boolean(original);
const browser = await chromium.launch();
try {
  await sql`insert into users (id, email, is_admin, subscribed, email_verified)
            values (${userId}, ${email}, true, false, now())`;
  await sql`insert into sessions (session_token, user_id, expires)
            values (${hashSessionToken(token)}, ${userId}, now() + interval '1 day')`;
  await sql`insert into issues (id, title, theme, status, content, footer_mark_size, footer_text_size)
            values (${issueId}, 'Scratch 4 bullets', 'classic', 'draft', ${sql.json(content as never)}, 18, 9)`;
  await sql`insert into bullets (id, name, image_id, scale) values (${bulletId}, 'Scratch boule', ${image.id}, 90)`;
  if (hadRow)
    await sql`update settings set default_bullet = 'star' where id = 1`;
  else await sql`insert into settings (id, default_bullet) values (1, 'star')`;

  const ctx = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
  });
  await ctx.addCookies([
    { name: "authjs.session-token", value: token, url: base },
  ]);
  const page = await ctx.newPage();
  await page.goto(`${base}/admin/issues/${issueId}/edit`);
  await page.getByRole("button", { name: "Page 2", exact: true }).click();
  const body = page.locator('[data-block-id="work"] [data-text-body]');
  await body.click({ position: { x: 4, y: 4 } });

  heading("the bullet and size menus");
  await body.getByText("First").click();
  await page.getByRole("button", { name: /^List bullet:/ }).click();
  await page.getByRole("menuitemradio", { name: "Diamond" }).click();
  await settled(page);
  ok(
    (await lists("work"))[0]?.attrs?.bullet?.preset === "diamond",
    "Diamond is stored on the list",
  );
  ok(
    await page.evaluate(() =>
      document.activeElement?.classList.contains("ProseMirror"),
    ),
    "focus is back in the words after a pick",
  );
  await page.getByRole("button", { name: /^Bullet size:/ }).click();
  await page.getByRole("menuitemradio", { name: "Large" }).click();
  await settled(page);
  ok(
    (await lists("work"))[0]?.attrs?.size === "l",
    "Large is stored as size l",
  );
  await page.getByRole("button", { name: /^List bullet:/ }).click();
  await page.getByRole("menuitemradio", { name: "Scratch boule" }).click();
  await settled(page);
  const pictured = (await lists("work"))[0]?.attrs?.bullet;
  ok(
    pictured?.kind === "image" &&
      pictured.imageId === image.id &&
      pictured.scale === 90,
    "a library entry stores its picture and its size",
  );
  await page.getByRole("button", { name: /^List bullet:/ }).click();
  await page.getByRole("menuitemradio", { name: "Diamond" }).click();
  await page.getByRole("button", { name: /^Bullet size:/ }).click();
  await page.getByRole("menuitemradio", { name: "Medium" }).click();
  await settled(page);
  ok(
    JSON.stringify((await lists("work"))[0]?.attrs) ===
      '{"bullet":{"kind":"preset","preset":"diamond"}}',
    "back to a medium diamond, with no size stored",
  );

  heading("new lists");
  await body.getByText("Make me a list").click();
  await page.getByRole("button", { name: "Bullet list", exact: true }).click();
  await settled(page);
  let all = await lists("work");
  ok(
    all.length === 2 && all[1]?.attrs?.bullet?.preset === "star",
    "the toggle starts a list with the magazine default",
  );
  await body.getByText("Beside the list").click();
  await page.getByRole("button", { name: "Bullet list", exact: true }).click();
  await settled(page);
  all = await lists("work");
  ok(
    all[0]?.content.length === 3 && all[0]?.attrs?.bullet?.preset === "diamond",
    "a list made beside another joins it and keeps its bullet",
  );
  await body.getByText("Gap").click();
  await page.waitForTimeout(200);
  await page.keyboard.press("Home");
  await page.keyboard.type("- ");
  await settled(page);
  all = await lists("work");
  ok(
    all[0]?.content.length === 4 && all[0]?.attrs?.bullet?.preset === "diamond",
    '"- " beside a list joins it, keeping its bullet',
  );
  await body.getByText("Make me a list").click();
  // ProseMirror takes a click's selection on selectionchange; let it land.
  await page.waitForTimeout(200);
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  await page.keyboard.type("Nested");
  await settled(page);
  all = await lists("work");
  const star = all.find((l) => l.attrs?.bullet?.preset === "star");
  ok(
    star &&
      JSON.stringify(star.content).includes("Nested") &&
      !JSON.stringify(star.content).includes('"attrs"'),
    "Tab nests a list that starts as the disc",
  );

  heading("older lists and the readers");
  // Deselect first: the selected block's bar sits over the one above it.
  await page.keyboard.press("Escape");
  await page.waitForTimeout(200);
  await page
    .locator('[data-block-id="old"]')
    .click({ position: { x: 4, y: 4 } });
  await page.locator('[data-block-id="old"] li').first().click();
  await settled(page);
  ok(
    !(await lists("old")).some((l) => "attrs" in l),
    "an older list stays without attrs",
  );
  await page.goto(`${base}/admin/issues/${issueId}/preview`);
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.waitForTimeout(1500);
  ok(
    (await page.locator('ul[data-bullet="mask"]').count()) >= 1,
    "the preview draws a preset",
  );
  ok(
    (await page.locator("ul:not([data-bullet])").count()) >= 1,
    "and the older list keeps the browser's disc",
  );
  console.log("\nall passed");
} finally {
  await browser.close();
  await sql`delete from issues where id = ${issueId}`;
  await sql`delete from bullets where id = ${bulletId}`;
  await sql`delete from sessions where user_id = ${userId}`;
  await sql`delete from users where id = ${userId}`;
  if (hadRow)
    await sql`update settings set default_bullet = ${original!.default_bullet} where id = 1`;
  else await sql`delete from settings where id = 1`;
  console.log("scratch rows removed");
  await sql.end();
}
