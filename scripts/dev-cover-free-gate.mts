// Unlocked cover items (content v14, aboard #324) in a real browser: unlock
// without a jump, drag with snap guides (and Alt to place freely), one undo
// step per drag, arrow-key nudges, the inspector's Across/Down and Lock, and
// the spot read back identically by the desktop reader, the print route (the
// PDF's renderer), the library thumbnail and, in reading order, the phone.
// Usage: npx tsx --tsconfig scripts/tsconfig.json scripts/dev-cover-free-gate.mts <base-url> [shots-dir]
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import type { Locator, Page as PwPage } from "playwright";
import type { IssueContent } from "../src/lib/blocks";
import type { CoverElement, CoverPlacement } from "../src/lib/cover-elements";
import { withCoverFixture } from "./cover-elements-fixture.mts";

const base = process.argv[2] ?? "http://localhost:3000";
const shots = process.argv[3];

const at = (o: Partial<CoverPlacement>): CoverPlacement => ({
  column: "left",
  row: "center",
  width: "medium",
  align: "left",
  offset: 0,
  ...o,
});
const story = (id: string, title: string, p: Partial<CoverPlacement>) =>
  ({
    id,
    type: "story",
    title: "",
    headlineSize: "list",
    showPageNumbers: false,
    items: [{ id: `${id}-1`, title, description: "" }],
    placement: at(p),
  }) satisfies CoverElement;

const content: IssueContent = {
  version: 14,
  pages: [
    {
      id: "cover",
      cover: true,
      coverOverlay: { style: "dark", position: "center", masthead: false },
      blocks: [
        {
          id: "masthead",
          type: "heading",
          title: "Field Notes",
          kicker: "The Members’ Magazine",
          coverPlacement: at({ row: "top", width: "wide", order: 0 }),
        },
      ],
      coverElements: [
        story("one", "The first story", { row: "center", order: 1 }),
        story("two", "The second story", { row: "bottom", order: 2 }),
        story("three", "The third story", {
          row: "center",
          column: "right",
          align: "right",
          order: 3,
        }),
      ],
    },
    {
      id: "page-two",
      blocks: [{ id: "h", type: "heading", title: "Inside", kicker: "" }],
    },
  ],
};

/** Each entry's box as % of its cover grid, by id. */
const boxes = (scope: Locator) =>
  scope
    .locator(".cover-grid")
    .first()
    .evaluate((grid) => {
      const g = grid.getBoundingClientRect();
      return Object.fromEntries(
        [...grid.querySelectorAll<HTMLElement>("[data-cover-entry]")].map(
          (el) => {
            const r = el.getBoundingClientRect();
            return [
              el.dataset.coverEntry!,
              {
                x: ((r.left - g.left) / g.width) * 100,
                y: ((r.top - g.top) / g.height) * 100,
                w: (r.width / g.width) * 100,
              },
            ];
          },
        ),
      ) as Record<string, { x: number; y: number; w: number }>;
    });
const near = (a: number, b: number, tol: number, what: string) =>
  assert(Math.abs(a - b) <= tol, `${what}: ${a} vs ${b}`);

await withCoverFixture(base, async (f) => {
  const { page, sql, id, number, stored, waitSaved, errors } = f;
  // A narrow photo too, locked bottom right: its face drags once unlocked.
  const [photo] = await sql<
    { id: string }[]
  >`select id from images where key like 'seed/%' order by key limit 1`;
  assert(photo, "local seed image required");
  const withPhoto = structuredClone(content);
  withPhoto.pages[0]!.blocks.push({
    id: "pic",
    type: "image",
    imageId: photo.id,
    align: "full",
    width: 33,
    caption: "",
    alt: "A photo",
    coverPlacement: at({
      row: "bottom",
      column: "right",
      align: "right",
      width: "narrow",
      order: 4,
    }),
  });
  await sql`update issues set content=${sql.json(withPhoto)} where id=${id}`;
  await page.goto(f.edit);
  const canvas = page.locator("[data-page-frame]").first();
  await canvas.locator(".cover-grid").waitFor();
  const placementOf = async (elId: string) =>
    (await stored()).pages[0]!.coverElements!.find((e) => e.id === elId)!
      .placement;
  const item = (elId: string) =>
    canvas.locator(`[data-cover-element="${elId}"]`);
  const shot = async (name: string, target: PwPage | Locator = page) => {
    if (shots)
      await target.screenshot({ path: `${shots}/${name}.jpg`, quality: 85 });
  };

  // Unlock: the item keeps its place to the pixel and saves a free spot.
  const before = (await boxes(canvas)).one!;
  await item("one")
    .getByRole("button", { name: /^Edit Story/ })
    .click();
  await item("one")
    .getByRole("button", { name: "Unlock to move freely", exact: true })
    .click();
  await waitSaved((c) =>
    Boolean(c.pages[0]!.coverElements![0]!.placement.free),
  );
  const unlocked = (await boxes(canvas)).one!;
  near(unlocked.x, before.x, 0.2, "unlock keeps x");
  near(unlocked.y, before.y, 0.2, "unlock keeps y");
  assert.equal(
    await canvas.locator('[data-cover-entry="one"][data-free="true"]').count(),
    1,
  );
  const panel = page.getByRole("complementary", {
    name: "Cover element settings",
  });
  await panel.getByRole("button", { name: "Lock to grid" }).waitFor();
  await panel.getByRole("spinbutton", { name: "Across" }).waitFor();
  await shot("free-unlocked-inspector");

  // Drag with Alt (no snapping) by a known distance: one undo step.
  const handle = item("one").getByRole("button", {
    name: "Move (drag, or use the arrow keys)",
    exact: true,
  });
  const grid = await canvas.locator(".cover-grid").boundingBox();
  assert(grid);
  const h = await handle.boundingBox();
  assert(h);
  const start = await placementOf("one");
  await page.keyboard.down("Alt");
  await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2);
  await page.mouse.down();
  await page.mouse.move(
    h.x + h.width / 2 + grid.width * 0.1,
    h.y + h.height / 2 + grid.height * 0.2,
    { steps: 12 },
  );
  assert.equal(await canvas.locator("[data-cover-guide]").count(), 0);
  await page.mouse.up();
  await page.keyboard.up("Alt");
  await waitSaved(
    (c) =>
      Math.abs(
        c.pages[0]!.coverElements![0]!.placement.free!.y - (start.free!.y + 20),
      ) < 0.6,
  );
  const dragged = await placementOf("one");
  near(dragged.free!.x, start.free!.x + 10, 0.6, "alt drag x");
  assert.equal(await canvas.locator("[data-cover-guide]").count(), 0);

  // Undo puts it back in one step; redo returns it.
  await page.keyboard.press("Escape");
  await canvas.click({ position: { x: 5, y: 5 } });
  await page.keyboard.press("Control+z");
  await waitSaved(
    (c) =>
      Math.abs(
        c.pages[0]!.coverElements![0]!.placement.free!.y - start.free!.y,
      ) < 0.01,
  );
  await page.keyboard.press("Control+Shift+z");
  await waitSaved(
    (c) =>
      Math.abs(
        c.pages[0]!.coverElements![0]!.placement.free!.y - dragged.free!.y,
      ) < 0.01,
  );

  // A snapping drag towards the left margin lands on it, guide showing.
  await item("one")
    .getByRole("button", { name: /^Edit Story/ })
    .click();
  const h2 = await handle.boundingBox();
  assert(h2);
  const one = (await boxes(canvas)).one!;
  await page.mouse.move(h2.x + h2.width / 2, h2.y + h2.height / 2);
  await page.mouse.down();
  const toMargin = -((one.x + 0.4) / 100) * grid.width;
  await page.mouse.move(
    h2.x + h2.width / 2 + toMargin,
    h2.y + h2.height / 2 + 2,
    { steps: 10 },
  );
  await canvas.locator('[data-cover-guide="x"]').first().waitFor();
  await shot("free-snap-guide");
  await page.mouse.up();
  await waitSaved(
    (c) => c.pages[0]!.coverElements![0]!.placement.free!.x === 0,
  );

  // Arrow keys nudge from the handle: 0.5%, Shift 5%.
  const keyed = await placementOf("one");
  await handle.focus();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Shift+ArrowRight");
  await waitSaved(
    (c) =>
      c.pages[0]!.coverElements![0]!.placement.free!.x === 5 &&
      Math.abs(
        c.pages[0]!.coverElements![0]!.placement.free!.y -
          (keyed.free!.y + 0.5),
      ) < 0.01,
  );

  // Three stories evenly spaced down the left through Across/Down.
  for (const [elId, y] of [
    ["one", 40],
    ["two", 60],
    ["three", 80],
  ] as const) {
    await item(elId)
      .getByRole("button", { name: /^Edit Story/ })
      .click();
    const unlock = item(elId).getByRole("button", {
      name: "Unlock to move freely",
      exact: true,
    });
    if (await unlock.count()) await unlock.click();
    await panel.getByRole("spinbutton", { name: "Across" }).fill("0");
    await panel.getByRole("spinbutton", { name: "Down" }).fill(String(y));
  }
  await waitSaved((c) =>
    ["one", "two", "three"].every((elId, i) => {
      const free = c.pages[0]!.coverElements!.find((e) => e.id === elId)!
        .placement.free;
      return free?.x === 0 && free.y === 40 + i * 20;
    }),
  );
  const spaced = await boxes(canvas);
  near(
    spaced.two!.y - spaced.one!.y,
    spaced.three!.y - spaced.two!.y,
    0.2,
    "equal gaps",
  );
  await canvas.click({ position: { x: 5, y: 5 } });
  await shot("free-three-spaced", canvas);

  // Pushing one past the margin is flagged.
  await item("three")
    .getByRole("button", { name: /^Edit Story/ })
    .click();
  await panel.getByRole("spinbutton", { name: "Down" }).fill("99");
  const warning = panel
    .getByText("runs past the page margin.", { exact: false })
    .first();
  await warning.waitFor();
  await warning.scrollIntoViewIfNeeded();
  await shot("free-margin-warning");
  await panel.getByRole("spinbutton", { name: "Down" }).fill("80");
  await waitSaved(
    (c) => c.pages[0]!.coverElements![2]!.placement.free?.y === 80,
  );

  // Lock: back into the nearest cell, no free spot left.
  await item("one")
    .getByRole("button", { name: /^Edit Story/ })
    .click();
  await item("one")
    .getByRole("button", { name: "Lock to the grid", exact: true })
    .click();
  await waitSaved((c) => !c.pages[0]!.coverElements![0]!.placement.free);
  const locked = await placementOf("one");
  assert.deepEqual([locked.row, locked.column], ["center", "left"]);
  await item("one")
    .getByRole("button", { name: /^Edit Story/ })
    .click();
  await item("one")
    .getByRole("button", { name: "Unlock to move freely", exact: true })
    .click();
  await panel.getByRole("spinbutton", { name: "Across" }).fill("0");
  await panel.getByRole("spinbutton", { name: "Down" }).fill("40");
  await waitSaved(
    (c) =>
      c.pages[0]!.coverElements![0]!.placement.free?.y === 40 &&
      c.pages[0]!.coverElements![0]!.placement.free?.x === 0,
  );
  // An unlocked photo drags by its face, and its own side tools still click;
  // each Lock/Unlock hands focus to the item's handle.
  const pic = canvas.locator('[data-block-id="pic"]');
  const picAt = (c: IssueContent) => {
    const b = c.pages[0]!.blocks.find((x) => x.id === "pic");
    return b?.type === "image" ? b.coverPlacement : undefined;
  };
  const focused = (label: string) =>
    page.waitForFunction(
      (l) => document.activeElement?.getAttribute("aria-label") === l,
      label,
    );
  await pic.click();
  await pic
    .getByRole("button", { name: "Unlock to move freely", exact: true })
    .click();
  await waitSaved((c) => Boolean(picAt(c)?.free));
  await focused("Move (drag, or use the arrow keys)");
  const p0 = picAt(await stored())!.free!;
  const pb = await pic.boundingBox();
  assert(pb);
  await page.keyboard.down("Alt");
  await page.mouse.move(pb.x + pb.width / 2, pb.y + pb.height / 2);
  await page.mouse.down();
  await page.mouse.move(
    pb.x + pb.width / 2 - grid.width * 0.1,
    pb.y + pb.height / 2 - grid.height * 0.1,
    { steps: 10 },
  );
  await page.mouse.up();
  await page.keyboard.up("Alt");
  await waitSaved((c) => Math.abs(picAt(c)!.free!.y - (p0.y - 10)) < 0.6);
  await pic.getByRole("button", { name: "Bring forward", exact: true }).click();
  await waitSaved((c) => picAt(c)?.layer === 1);
  await pic
    .getByRole("button", { name: "Lock to the grid", exact: true })
    .click();
  await waitSaved((c) => !picAt(c)?.free);
  await focused("Drag to reorder");
  assert.deepEqual(
    [picAt(await stored())!.row, picAt(await stored())!.column],
    ["bottom", "right"],
  );

  // A cover heading (a block, not an element) unlocks, nudges and locks too.
  const masthead = canvas.locator('[data-block-id="masthead"]');
  const mastAt = (c: IssueContent) => {
    const b = c.pages[0]!.blocks.find((x) => x.id === "masthead");
    return b?.type === "heading" ? b.coverPlacement : undefined;
  };
  await masthead.click({ position: { x: 4, y: 4 } });
  await masthead
    .getByRole("button", { name: "Unlock to move freely", exact: true })
    .click();
  await waitSaved((c) => Boolean(mastAt(c)?.free));
  const m0 = mastAt(await stored())!.free!;
  await masthead
    .getByRole("button", {
      name: "Move (drag, or use the arrow keys)",
      exact: true,
    })
    .focus();
  await page.keyboard.press("Shift+ArrowDown");
  await waitSaved(
    (c) => mastAt(c)?.free?.y === Math.round((m0.y + 5) * 10) / 10,
  );
  await masthead
    .getByRole("button", { name: "Lock to the grid", exact: true })
    .click();
  await waitSaved((c) => !mastAt(c)?.free);
  const m1 = mastAt(await stored())!;
  assert.deepEqual([m1.row, m1.column], ["top", "left"]);
  await canvas.click({ position: { x: 5, y: 5 } });
  const editor = await boxes(canvas);
  assert.deepEqual(errors, []);

  // Readers: desktop, print (the PDF's renderer), thumbnail; then the phone.
  await page.goto(`${base}/admin`);
  await sql`update issues set status='published', published_at=now() where id=${id}`;
  const same = (
    got: Record<string, { x: number; y: number }>,
    where: string,
  ) => {
    for (const elId of ["one", "two", "three"]) {
      near(got[elId]!.x, editor[elId]!.x, 0.3, `${where} ${elId} x`);
      near(got[elId]!.y, editor[elId]!.y, 0.3, `${where} ${elId} y`);
    }
  };
  await page.goto(`${base}/read/${number}`);
  const desk = page.locator("[data-page-frame]:visible").first();
  await desk.locator(".cover-grid").waitFor();
  same(await boxes(desk), "reader");
  await shot("free-desktop-reader");
  const token = createHash("sha256")
    .update(`${process.env.AUTH_SECRET}:pdf-print`)
    .digest("hex");
  await page.goto(`${base}/read/${number}/print?token=${token}&theme=classic`, {
    waitUntil: "networkidle",
  });
  const print = page.locator("[data-page-frame]").first();
  same(await boxes(print), "print");
  if (shots)
    await page.pdf({
      path: `${shots}/free-cover.pdf`,
      printBackground: true,
      preferCSSPageSize: true,
    });
  await page.goto(base);
  const thumb = page
    .locator(`a[href="/read/${number}"]`)
    .filter({ has: page.locator("[data-page-frame]") })
    .first();
  await thumb.waitFor();
  same(await boxes(thumb), "thumbnail");
  await shot("free-thumbnail", thumb);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${base}/read/${number}`);
  const phone = page.locator("section.cover-composition").first();
  await phone.locator(".cover-grid-mobile").waitFor();
  const order = await phone
    .locator("[data-cover-entry]")
    .evaluateAll((els) => els.map((e) => e.getAttribute("data-cover-entry")));
  assert.deepEqual(order, ["masthead", "one", "two", "three", "pic"]);
  assert.equal(await phone.locator('[data-free="true"]').count(), 0);
  await shot("free-phone-reader");
  console.log(
    "PASS: unlock in place, Alt drag, undo/redo, snap guide, arrow nudges, Across/Down spacing, margin warning, lock to nearest cell, an unlocked photo's face drag and side tools, focus after Lock/Unlock; desktop, print and thumbnail agree; phone reads y then x",
  );
});
