// place_cover_item's arithmetic (#313, aboard #324): a grid cell, an unlocked
// spot (x/y, % of the cover grid) or a lock back onto the grid, and the spots
// the run's breaker compares.
import type { z } from "zod";
import { aiCoverToolSchemas } from "@/lib/ai-cover-tools";
import type { Page } from "@/lib/blocks";
import type { CoverPlacement } from "@/lib/cover-elements";
import {
  clampFree,
  freeWords,
  lockInto,
  lockPlacement,
  type FreeBox,
} from "@/lib/cover-free";
import type { EditMeasurer } from "./page-report";
import { refuse } from "./refusal";

export type PlaceArgs = z.infer<typeof aiCoverToolSchemas.place_cover_item>;

/** Within this many % a free spot is the same spot to the breaker. */
const SAME_SPOT = 2;

/** Where an item sits, as the breaker compares placements. */
export const spotOf = (p: CoverPlacement) =>
  p.free
    ? `free ${p.free.x} ${p.free.y} ${p.width}`
    : `${p.row} ${p.column} ${p.width}`;

/** The same spot: a cell exactly, a free spot within a couple of percent. */
export function sameSpot(a: string, b: string): boolean {
  if (a === b) return true;
  const [ka, xa, ya, wa] = a.split(" "),
    [kb, xb, yb, wb] = b.split(" ");
  return (
    ka === "free" &&
    kb === "free" &&
    wa === wb &&
    Math.abs(Number(xa) - Number(xb)) <= SAME_SPOT &&
    Math.abs(Number(ya) - Number(yb)) <= SAME_SPOT
  );
}

/** A lock with no cell named goes to the nearest one: the item's box as laid
 *  out now, read before the edit. Anything else needs no measuring. */
export async function lockBox(
  ctx: { pages: Page[]; measure: EditMeasurer },
  name: string,
  input: unknown,
): Promise<FreeBox | undefined> {
  if (name !== "place_cover_item") return undefined;
  const a = aiCoverToolSchemas.place_cover_item.parse(input);
  if (!a.lock || a.column !== undefined || a.row !== undefined) return;
  const page = ctx.pages.find(
    (p) =>
      p.cover &&
      (p.coverElements?.some((e) => e.id === a.id) ||
        p.blocks.some((b) => b.id === a.id)),
  );
  if (!page) return undefined;
  const b = (await ctx.measure.cover(page, ctx.pages)).boxes.find(
    (x) => x.id === a.id,
  );
  return b && { x0: b.x0, x1: b.x1, y0: b.y0, y1: b.y1 };
}

/** The placement the arguments ask for, from the item's current one. */
export function placeChange(
  a: PlaceArgs,
  p: CoverPlacement,
  box?: FreeBox,
): CoverPlacement {
  const cell = a.column !== undefined || a.row !== undefined;
  const spot = a.x !== undefined || a.y !== undefined;
  if (spot && (a.x === undefined || a.y === undefined))
    refuse("give x and y together for a free spot");
  if (spot && (cell || a.lock))
    refuse(
      "give either a cell (column and row, or lock) or a free spot (x and y), not both",
    );
  const next = spot
    ? { ...p, offset: 0, free: clampFree({ x: a.x!, y: a.y! }) }
    : cell
      ? lockInto(p, { row: a.row ?? p.row, column: a.column ?? p.column })
      : a.lock
        ? lockPlacement(p, box)
        : p;
  return {
    ...next,
    ...(a.width ? { width: a.width } : {}),
    ...(a.align ? { align: a.align } : {}),
    ...(a.textSize ? { textSize: a.textSize } : {}),
    ...(a.order !== undefined ? { order: a.order } : {}),
  };
}

/** "Placed it …" in words the model reads back. */
export const placedWords = (p: CoverPlacement) =>
  `${p.free ? freeWords(p.free) : `${p.row} ${p.column}`}, ${p.width}, aligned ${p.align}`;
