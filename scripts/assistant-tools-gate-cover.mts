// The cover half of dev-assistant-tools-gate.mts (#313): a copy of the Regatta
// seed issue with its cover emptied, composed by a scripted fake-provider run
// from the cover's Compose preset's place in the panel — background, masthead,
// a story linking three real headings, details, the club's logo, two items
// placed and styled. The run is one step (the panel's Undo empties the cover,
// Ctrl+Y puts it back), Ask ends a cover item's bar (a logo's bar of its own),
// a sponsor's Ask on the Regatta cover is on top at every width (#369,
// assistant-tools-gate-cover-sponsor.mts), and once published the composed
// cover renders in both readers, the print route and the library thumbnail.
// Its own admin, session, tab and chat watch; its own scratch issues, all
// deleted after.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import type { Page } from "playwright";
import { askSeamChecks } from "./fixtures/assistant/seam-checks.mts";
import type postgres from "postgres";
import { watchChat, until } from "./fixtures/assistant/tools-gate-kit.mts";
import { checkCoverSponsorAsk } from "./assistant-tools-gate-cover-sponsor.mts";
import { makeBlock } from "../src/lib/blocks";
import { openSurface } from "./editor-panel-gate-support.mts";
import { hashSessionToken } from "../src/lib/session-token";

type Doc = {
  pages: {
    id: string;
    cover?: boolean;
    blocks: { id: string; type: string; title?: string; imageId?: string }[];
    coverElements?: {
      id: string;
      type: string;
      placement: { free?: { x: number; y: number } };
    }[];
  }[];
};
const RUN = "[data-assistant-run]";
const LOGO = "Regatta · sailing club burgee";

export async function checkCover(d: {
  page: Page;
  sql: postgres.Sql;
  base: string;
  tag: string;
  ok: (cond: unknown, msg: string) => void;
  heading: (name: string) => void;
  /** An optional folder for screenshots of the cover's Ask. */
  shots?: string;
}) {
  const { sql, base, ok, heading } = d;
  const [seed] = await sql<{ content: Doc; theme: string }[]>`
    select content, theme from issues
    where content::text like '%seed-regatta-logo%' and status = 'published'
    order by number limit 1`;
  assert(seed, "the Regatta seed issue is in the database");
  const id = crypto.randomUUID();
  const sponsorIssue = crypto.randomUUID();
  const coverId = crypto.randomUUID();
  // A sponsor on the cover: the cover tools refuse to place it (it has no
  // placement to store), then remove it.
  const sponsor = { ...makeBlock("sponsor"), name: "Chandlery" };
  const pages = [
    { id: coverId, cover: true, blocks: [sponsor] },
    ...seed.content.pages.slice(1),
  ];
  const heads = pages
    .slice(1)
    .flatMap((p) => p.blocks)
    .filter((b) => b.type === "heading" && b.title?.trim())
    .slice(0, 3);
  const shot = pages
    .slice(1)
    .flatMap((p) => p.blocks)
    .find((b) => b.type === "image" && b.imageId)?.imageId;
  assert(heads.length === 3 && shot, "three headings and a photo to use");
  await sql`insert into issues (id, title, theme, status, content) values
    (${id}, ${`${d.tag}-cover`}, ${seed.theme}, 'draft',
     ${sql.json({ ...seed.content, pages } as never)})`;
  const saved = async () =>
    (
      await sql<{ content: Doc }[]>`select content from issues where id = ${id}`
    )[0]!.content;
  // Its own admin, so its runs don't count against the rest of the gate's
  // (the route allows 20 runs an admin in ten minutes).
  const adminId = crypto.randomUUID();
  const session = crypto.randomUUID();
  const ctx = await d.page
    .context()
    .browser()!
    .newContext({ viewport: { width: 1440, height: 900 } });
  try {
    await sql`insert into users (id, email, is_admin, subscribed, email_verified)
      values (${adminId}, ${`${d.tag}-cover@example.invalid`}, true, false, now())`;
    await sql`insert into sessions (session_token, user_id, expires)
      values (${hashSessionToken(session)}, ${adminId}, now() + interval '1 hour')`;
    await ctx.addCookies([
      {
        name: "authjs.session-token",
        value: session,
        url: base,
        httpOnly: true,
        sameSite: "Lax",
      },
    ]);
    const tab = await ctx.newPage();
    heading("cover: composed by a run, one step");
    const chat = watchChat(tab);
    await tab.goto(`${base}/admin/issues/${id}/edit`);
    await openSurface(tab, "Assistant");
    await tab.waitForSelector("#assistant-input");
    ok(
      (await tab.$('button:text-is("Compose cover")')) !== null &&
        (await tab.$('button:text-is("Tidy this page")')) === null,
      "on a cover the panel offers Compose cover, not the page presets",
    );
    await tab.click('button:text-is("Compose cover")');
    for (const busy of ["true", "false"])
      await tab.waitForFunction(
        (v) =>
          document.querySelector('[role="log"]')?.getAttribute("aria-busy") ===
          v,
        busy,
        { timeout: 60_000 },
      );
    ok(
      chat.asked.at(-1)?.startsWith("Compose the cover on page 1."),
      `the Compose cover preset sends its message for this cover (${chat.asked.at(-1)?.slice(0, 32)}…)`,
    );
    const other = await chat.runScript([
      {
        toolName: "place_cover_item",
        input: {
          id: sponsor.id,
          column: "left",
          row: "top",
          width: "wide",
          align: "left",
        },
      },
      { toolName: "remove_cover_item", input: { id: sponsor.id } },
    ]);
    ok(
      other.outputs[0]?.includes("a sponsor block can't be placed") &&
        other.outputs[1]?.startsWith("Removed it."),
      `a sponsor on the cover is refused a placement, then removed (${other.outputs[0]?.split(".")[0]})`,
    );
    await until("autosave of the removal", async () =>
      Boolean((await saved()).pages[0]!.blocks.length === 0),
    );
    const run = await chat.runScript(
      [
        {
          toolName: "set_cover_background",
          input: { imageId: shot, fit: "fill" },
        },
        {
          toolName: "set_masthead",
          input: { title: "Regatta", kicker: "The season review" },
        },
        {
          toolName: "add_story",
          input: {
            items: heads.map((h, i) =>
              i
                ? { headingId: h.id }
                : { headingId: h.id, title: "Racing at dusk" },
            ),
            headlineSize: "large",
          },
        },
        { toolName: "add_details", input: { text: "Autumn 2026" } },
        { toolName: "add_logo", input: { logo: LOGO, size: 90 } },
        {
          toolName: "style_cover_page",
          input: { text: "paper", shadow: "soft" },
        },
      ],
      "Compose the cover",
    );
    ok(
      run.outputs.length === 6 &&
        run.outputs.every((o) => !o.startsWith("Error")),
      `all six calls applied (${run.outputs.map((o) => o.split(".")[0]).join("; ")})`,
    );
    ok(
      run.outputs
        .at(-1)
        ?.includes(
          "The cover (page 1) now has a background photo, a masthead, 1 story, issue details, 1 logo.",
        ),
      "the results end with what the cover holds",
    );
    await until("autosave of the cover", async () =>
      Boolean((await saved()).pages[0]!.coverElements?.length === 3),
    );
    const composed = (await saved()).pages[0]!;
    const [story, details, logo] = composed.coverElements!;
    const place = await chat.runScript([
      {
        toolName: "place_cover_item",
        input: {
          id: story!.id,
          column: "left",
          row: "bottom",
          width: "medium",
          align: "left",
        },
      },
      {
        toolName: "style_cover_item",
        input: { id: story!.id, panel: true, background: "ink" },
      },
      {
        toolName: "place_cover_item",
        input: {
          id: details!.id,
          column: "right",
          row: "top",
          width: "narrow",
          align: "right",
        },
      },
      {
        toolName: "style_cover_item",
        input: { id: details!.id, shadow: "strong" },
      },
      // Unlocked to a spot of its own (aboard #324), in the same run.
      { toolName: "place_cover_item", input: { id: logo!.id, x: 70, y: 82 } },
    ]);
    ok(
      place.outputs.every((o) => !o.startsWith("Error")),
      "two items placed and styled, the logo unlocked",
    );
    await until("autosave of the unlocked logo", async () => {
      const free = (await saved()).pages[0]!.coverElements!.find(
        (e) => e.id === logo!.id,
      )?.placement.free;
      return free?.x === 70 && free.y === 82;
    });
    ok(
      (await tab
        .locator(
          `[data-cover-entry="${logo!.id}"][data-free="true"]:has([data-editor-block])`,
        )
        .count()) === 1,
      "the canvas sets the unlocked logo at its spot",
    );
    const line = (await tab.textContent(RUN))?.trim();
    ok(
      /^Changed \d+ blocks? on page 1\s*Undo$/.test(line ?? ""),
      `the run's line (${line})`,
    );
    const masthead = composed.blocks.find((b) => b.type === "heading")!;
    await checkCoverAsk(tab, story!.id, logo!.id, masthead.id, ok, d.shots);
    const item = `[data-cover-element="${story!.id}"]`;
    await askSeamChecks(tab, {
      label: "cover Ask",
      select: () => tab.click(`${item} [role="button"]`),
      ask: `${item} [data-block-bar] [data-ask] > button`,
      dialog: `${item} [role="dialog"]`,
      preset: "Compose cover",
      ok,
      heading,
    });

    await checkCoverSponsorAsk({
      ...d,
      ctx,
      id: sponsorIssue,
      title: `${d.tag}-cover-sponsor`,
      seed,
    });

    heading("cover: one Undo, and back");
    // The placing run is its own step: Undo it, then the compose run.
    await tab.click(`${RUN} button:text-is("Undo")`);
    await tab.keyboard.press("Escape");
    await tab.evaluate(() =>
      (document.activeElement as HTMLElement | null)?.blur(),
    );
    await tab.keyboard.press("Control+z");
    await until("autosave of the undo", async () => {
      const c = (await saved()).pages[0]!;
      return !c.coverElements?.length && c.blocks.length === 0;
    });
    ok(true, "Undo emptied the cover again, a run a step");
    await tab.keyboard.press("Control+y");
    await tab.keyboard.press("Control+y");
    await until("autosave of the redo", async () => {
      const c = (await saved()).pages[0]!;
      return c.coverElements?.length === 3 && c.blocks.length === 2;
    });
    ok(true, "Ctrl+Y put both runs back");

    heading("cover: both readers, print and the thumbnail");
    await tab.goto(`${base}/admin`); // unmount autosave before publishing
    const [{ n } = { n: 0 }] = await sql<{ n: number }[]>`
      select coalesce(max(number), 0) + 1000 as n from issues`;
    await sql`update issues set status = 'published', number = ${n},
      published_at = now() where id = ${id}`;
    const words = ["Regatta", "Racing at dusk", "Autumn 2026"];
    const shows = async (frame: ReturnType<Page["locator"]>, what: string) => {
      await frame.locator("[data-cover-entry]").first().waitFor();
      const text = (await frame.innerText()).toLowerCase();
      const entries = await frame.locator("[data-cover-entry]").count();
      const logos = await frame.locator(".cover-logo img").count();
      const missing = words.filter((w) => !text.includes(w.toLowerCase()));
      ok(
        entries === 4 && !missing.length && logos === 1,
        `${what}: masthead, story, details and logo (${entries} items, ${logos} logo${missing.length ? `, missing ${missing.join(", ")}` : ""})`,
      );
    };
    await tab.setViewportSize({ width: 1440, height: 1000 });
    await tab.goto(`${base}/read/${n}`);
    await shows(
      tab.locator("[data-page-frame]:visible").first(),
      "the desktop reader",
    );
    await tab.setViewportSize({ width: 390, height: 844 });
    await tab.goto(`${base}/read/${n}`);
    await shows(
      tab.locator("section.cover-composition").first(),
      "the phone reader",
    );
    const token = createHash("sha256")
      .update(`${process.env.AUTH_SECRET}:pdf-print`)
      .digest("hex");
    await tab.setViewportSize({ width: 1440, height: 1000 });
    await tab.goto(`${base}/read/${n}/print?token=${token}`, {
      waitUntil: "networkidle",
    });
    await shows(tab.locator("[data-page-frame]").first(), "the print route");
    await tab.goto(base);
    await shows(
      tab
        .locator(`a[href="/read/${n}"]`)
        .filter({ has: tab.locator("[data-page-frame]") })
        .first(),
      "the library thumbnail",
    );
  } finally {
    await ctx.close();
    await sql`delete from ai_usage where issue_id = ${id} or user_id = ${adminId}`;
    await sql`delete from issues where id in (${id}, ${sponsorIssue})`;
    await sql`delete from sessions where user_id = ${adminId}`;
    await sql`delete from users where id = ${adminId}`;
  }
}

/** Ask ends a story's and the masthead's format bars; a logo's bar is just Ask. */
async function checkCoverAsk(
  tab: Page,
  storyId: string,
  logoId: string,
  mastheadId: string,
  ok: (cond: unknown, msg: string) => void,
  shots?: string,
) {
  const shoot = (name: string) =>
    shots ? tab.screenshot({ path: `${shots}/${name}.png` }) : null;
  const item = (id: string) => `[data-cover-element="${id}"]`;
  await tab.click(`${item(storyId)} [role="button"]`);
  // Bar > row > [scrolling formats | Assistant group > Ask].
  const IN_BAR =
    '[data-block-bar] > div > [aria-label="Assistant"] > [data-ask]';
  const inBar = `${item(storyId)} ${IN_BAR}`;
  ok(
    await tab.waitForSelector(inBar, { timeout: 5000 }).catch(() => null),
    "a selected story has Ask at the end of its format bar, outside the scrolling row",
  );
  await tab.click(`${inBar} button[aria-label="Ask"]`);
  const box = await tab
    .locator(`${item(storyId)} [role="dialog"]`)
    .boundingBox();
  const width = tab.viewportSize()!.width;
  ok(
    box && box.x >= 0 && box.x + box.width <= width,
    `its box opens inside the window (${Math.round(box?.x ?? -1)}–${Math.round((box?.x ?? 0) + (box?.width ?? 0))} of ${width})`,
  );
  await shoot("cover-ask-story");
  await tab.keyboard.press("Escape");
  await tab.click(`${item(logoId)} [role="button"]`);
  const bar = tab.locator(`${item(logoId)} [data-block-bar]`);
  ok(
    (await bar.count()) === 1 &&
      (await bar.locator("[data-ask]").count()) === 1 &&
      (await bar.locator("button").count()) === 1,
    "a selected logo has a bar of its own holding just Ask",
  );
  await shoot("cover-ask-logo");
  const head = `[data-block-id="${mastheadId}"]`;
  await tab.click(head);
  ok(
    await tab
      .waitForSelector(`${head} ${IN_BAR}`, { timeout: 5000 })
      .catch(() => null),
    "the selected masthead has Ask at the end of its format bar",
  );
  // Narrower canvases, the panel open: Ask and its box stay on the canvas.
  const was = tab.viewportSize()!;
  for (const width of [900, 768]) {
    await tab.setViewportSize({ width, height: 900 });
    await tab.click(`${item(storyId)} [role="button"]`);
    await tab.click(`${inBar} button[aria-label="Ask"]`);
    await tab.waitForTimeout(300);
    const stage = await tab.locator("[data-editor-canvas-stage]").boundingBox();
    const inside = async (sel: string) => {
      const r = await tab.locator(sel).boundingBox();
      return Boolean(
        r &&
        stage &&
        r.x >= stage.x - 1 &&
        r.x + r.width <= stage.x + stage.width + 1,
      );
    };
    const pill = tab.locator(
      '[data-bar-placement="left"], [data-bar-placement="right"]',
    );
    // At 768 with the panel out the tools stand on end (#350's case).
    const tools = (await pill.count())
      ? await pill.first().boundingBox()
      : null;
    if (width === 768) ok(tools, "at 768 the canvas's tools stand at its edge");
    const bar = await tab
      .locator(`${item(storyId)} [data-block-bar]`)
      .boundingBox();
    ok(
      (await inside(`${inBar} button[aria-label="Ask"]`)) &&
        (await inside(`${item(storyId)} [role="dialog"]`)) &&
        (!tools ||
          !bar ||
          bar.x >= tools.x + tools.width ||
          bar.x + bar.width <= tools.x),
      `at ${width}, the story's bar, Ask and its box are on the canvas, clear of its tools`,
    );
    await shoot(`cover-ask-story-${width}`);
    await tab.keyboard.press("Escape");
  }
  await tab.setViewportSize(was);
}
