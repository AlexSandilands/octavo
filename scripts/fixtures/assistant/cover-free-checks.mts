// Unlocked cover items in the assistant's hands (aboard #324), in memory:
// place_cover_item's x/y and lock, its refusals, three stories spaced evenly
// in one run and one undo step, the cover view's words, the breaker's
// tolerance for a free spot, and the pure lock/order arithmetic beneath.
import { issueContentSchema } from "../../../src/lib/blocks";
import {
  DEFAULT_COVER_PLACEMENT,
  coverPlacementSchema,
} from "../../../src/lib/cover-elements";
import {
  freeColumn,
  lockPlacement,
  readingSpot,
} from "../../../src/lib/cover-free";
import { aiToolSchemas } from "../../../src/lib/ai-tools";
import {
  placeChange,
  sameSpot,
  spotOf,
} from "../../../src/features/editor/assistant/cover-place";
import { coverView } from "../../../src/features/editor/assistant/cover-view";
import * as h from "./tools-harness.mts";

const { ok, heading, harness, headingBlock, cover, page } = h;

export async function coverFreeChecks() {
  heading("unlocked cover items: the schema");
  const place = aiToolSchemas.place_cover_item;
  ok(place.safeParse({ id: "a", x: 0, y: 40 }).success, "x/y alone parse");
  ok(place.safeParse({ id: "a", lock: true }).success, "lock alone parses");
  ok(!place.safeParse({ id: "a", x: 150, y: 0 }).success, "x past 100 refused");
  ok(
    !place.safeParse({ id: "a", x: 0, y: -20 }).success,
    "y under -10 refused",
  );
  ok(
    coverPlacementSchema.safeParse({
      ...DEFAULT_COVER_PLACEMENT,
      free: { x: -10, y: 100 },
    }).success &&
      !coverPlacementSchema.safeParse({
        ...DEFAULT_COVER_PLACEMENT,
        free: { x: 101, y: 0 },
      }).success,
    "the stored placement holds -10…100 and no more",
  );

  heading("unlocked cover items: three stories spaced evenly, one step");
  const lead = headingBlock("The twilight league");
  const x = harness([{ ...cover, blocks: [] }, page(lead)]);
  const start = JSON.stringify(x.pages);
  x.executor.beginRun();
  for (const title of ["One", "Two", "Three"])
    await x.run("add_story", { items: [{ title }] });
  const ids = x.pages[0]!.coverElements!.map((e) => e.id);
  const outs: string[] = [];
  for (const [i, id] of ids.entries())
    outs.push(
      (await x.run("place_cover_item", { id, x: 0, y: 55 + i * 15 })).text,
    );
  const frees = x.pages[0]!.coverElements!.map((e) => e.placement.free);
  ok(
    outs.every((o) => o.startsWith("Placed it unlocked at 0% across")) &&
      frees.every((f, i) => f?.x === 0 && f.y === 55 + i * 15),
    `each lands at its spot (${outs[0]!.split(".")[0]})`,
  );
  ok(
    issueContentSchema.safeParse({ version: 14, pages: x.pages }).success,
    "the issue validates",
  );
  ok(
    x.history.length === 1 && JSON.stringify(x.history[0]!.pages) === start,
    "the run is one undo step back to the empty cover",
  );
  ok(x.executor.breaker() === null, "spacing three items trips nothing");
  const view = coverView(
    { pages: x.pages, images: {}, logos: [], coverTools: "style" } as never,
    1,
    x.pages[0]!,
  );
  ok(
    view.includes("unlocked at 0% across, 70% down") &&
      view.includes("Or unlocked at x/y"),
    "the cover view names each unlocked spot and the style tier offers it",
  );

  heading("unlocked cover items: refusals change nothing");
  const before = JSON.stringify(x.pages);
  for (const [input, want] of [
    [{ id: ids[0], x: 10 }, "x and y together"],
    [{ id: ids[0], x: 10, y: 10, column: "left" }, "not both"],
    [{ id: ids[0], x: 10, y: 10, lock: true }, "not both"],
  ] as const) {
    const out = await x.run("place_cover_item", input);
    ok(out.text.startsWith("Error:") && out.text.includes(want), out.text);
  }
  ok(JSON.stringify(x.pages) === before, "and nothing changed");

  heading("unlocked cover items: back onto the grid");
  await x.run("place_cover_item", { id: ids[0], column: "left", row: "top" });
  await x.run("place_cover_item", { id: ids[1], lock: true });
  const [a, b] = x.pages[0]!.coverElements!.map((e) => e.placement);
  ok(
    !a!.free && a!.row === "top" && a!.column === "left",
    "a cell locks it there",
  );
  ok(
    !b!.free && b!.row === "bottom" && b!.column === "left",
    "lock alone takes the cell it would move least to reach (70% down: bottom)",
  );
  const p = { ...DEFAULT_COVER_PLACEMENT, free: { x: 53, y: 80 } };
  ok(
    (() => {
      const l = lockPlacement(p, { x0: 0.53, x1: 1, y0: 0.8, y1: 0.95 });
      return l.row === "bottom" && l.column === "right" && !l.free;
    })(),
    "a measured box near the bottom right locks bottom right",
  );
  ok(
    lockPlacement(
      { ...p, width: "wide", column: "left" },
      {
        x0: 0,
        x1: 1,
        y0: 0,
        y1: 0.1,
      },
    ).column === "left",
    "a full-width item keeps its column",
  );
  ok(
    placeChange({ id: "a", width: "narrow" }, p).free === p.free,
    "a width alone leaves an unlocked item where it is",
  );

  heading("unlocked cover items: the breaker's tolerance");
  const free = (fx: number, fy: number) =>
    spotOf({ ...DEFAULT_COVER_PLACEMENT, free: { x: fx, y: fy } });
  ok(sameSpot(free(10, 40), free(11.5, 41)), "within 2% is the same spot");
  ok(!sameSpot(free(10, 40), free(13, 40)), "3% away is a move");
  ok(
    !sameSpot(free(0, 0), spotOf(DEFAULT_COVER_PLACEMENT)),
    "a free spot is never a cell",
  );
  {
    const y = harness([{ ...cover, blocks: [] }, page(lead)]);
    y.executor.beginRun();
    await y.run("add_details", { text: "Spring" });
    const id = y.pages[0]!.coverElements![0]!.id;
    await y.run("place_cover_item", { id, x: 10, y: 10 });
    await y.run("place_cover_item", { id, x: 40, y: 10 });
    const fine = y.executor.breaker();
    await y.run("place_cover_item", { id, x: 11, y: 11 });
    ok(
      fine === null && y.executor.tripped() === "moves",
      "back within 2% of a spot it had trips it",
    );
  }

  heading("unlocked cover items: phone reading order");
  const spot = (o: object) => readingSpot({ ...DEFAULT_COVER_PLACEMENT, ...o });
  ok(
    spot({ row: "center", column: "left" }).y >
      spot({ free: { x: 90, y: 10 } }).y,
    "a free item high on the page reads before the centre row",
  );
  ok(
    spot({ row: "center", column: "left" }).y >
      spot({ free: { x: 0, y: 40 } }).y,
    "a free item at 40% reads before a locked centre item",
  );
  ok(
    [50, 65, 80].every(
      (y) =>
        spot({ free: { x: 0, y } }).y <
        spot({ row: "bottom", column: "left" }).y,
    ),
    "stories unlocked down the lower half read before details locked at the foot",
  );
  ok(
    freeColumn({
      ...DEFAULT_COVER_PLACEMENT,
      width: "narrow",
      free: { x: 0, y: 30 },
    }) === "left" &&
      freeColumn({
        ...DEFAULT_COVER_PLACEMENT,
        width: "narrow",
        free: { x: 69, y: 30 },
      }) === "right",
    "an unlocked item keeps to its side on the phone",
  );
  ok(
    freeColumn(
      { ...DEFAULT_COVER_PLACEMENT, free: { x: 41, y: 30 } },
      (100 / 560) * 100,
    ) === "center",
    "a 100px logo dragged to the middle stays centred, whatever its band",
  );
}
