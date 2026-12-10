// Unlocked cover items (content v14, aboard #324): a free spot as % of the
// cover grid, and the way back onto the 3×3 grid. Pure, so the editor, the
// readers and the assistant share one arithmetic.
import {
  COVER_FREE_MAX,
  COVER_FREE_MIN,
  type CoverFree,
  type CoverPlacement,
} from "./cover-elements";

const ROWS = ["top", "center", "bottom"] as const;
const COLUMNS = ["left", "center", "right"] as const;

/** A box as fractions (0–1) of the cover grid, as the canvas measures it. */
export type FreeBox = { x0: number; x1: number; y0: number; y1: number };

/** The share of the grid each width band takes (cover-elements.css). */
export const WIDTH_SHARE: Record<CoverPlacement["width"], number> = {
  narrow: 0.31,
  medium: 0.47,
  wide: 1,
};

const clampAxis = (n: number) =>
  Math.round(Math.min(COVER_FREE_MAX, Math.max(COVER_FREE_MIN, n)) * 10) / 10;

/** Held to the schema's range, to a tenth of a percent. */
export function clampFree(free: CoverFree): CoverFree {
  return { x: clampAxis(free.x), y: clampAxis(free.y) };
}

/**
 * The anchor on one axis an item would move least to reach: a cell sets it
 * flush to the start, centred, or flush to the end of the room it has. An item
 * as big as the grid has no room to move, so it keeps the one it had.
 */
function nearestAnchor<T extends string>(
  start: number,
  size: number,
  anchors: readonly [T, T, T],
  keep: T,
): T {
  const room = 100 - size;
  if (room < 1) return keep;
  const share = start / room;
  return anchors[share < 0.25 ? 0 : share > 0.75 ? 2 : 1];
}

/** The cell an item at `box` (in % of the grid) would move least to sit in. */
export function nearestCell(
  box: { x: number; y: number; w: number; h: number },
  keep: Pick<CoverPlacement, "row" | "column">,
): Pick<CoverPlacement, "row" | "column"> {
  return {
    column: nearestAnchor(box.x, box.w, COLUMNS, keep.column),
    row: nearestAnchor(box.y, box.h, ROWS, keep.row),
  };
}

/** The placement without its free spot: back to its row/column cell. */
function withoutFree(p: CoverPlacement): CoverPlacement {
  const next = { ...p };
  delete next.free;
  return next;
}

/** Unlock at a spot (the item's measured top-left, so nothing jumps). */
export function unlockPlacement(
  p: CoverPlacement,
  at: CoverFree,
): CoverPlacement {
  return { ...p, offset: 0, free: clampFree(at) };
}

/** Lock into the cell it would move least to reach: measured when there's a
 *  box, else estimated from its free spot and width band (a short item). */
export function lockPlacement(
  p: CoverPlacement,
  box?: FreeBox,
): CoverPlacement {
  if (!p.free) return p;
  const at = box
    ? {
        x: box.x0 * 100,
        y: box.y0 * 100,
        w: (box.x1 - box.x0) * 100,
        h: (box.y1 - box.y0) * 100,
      }
    : { ...p.free, w: WIDTH_SHARE[p.width] * 100, h: 8 };
  return { ...withoutFree(p), ...nearestCell(at, p), offset: 0 };
}

/** Lock into a chosen cell. */
export function lockInto(
  p: CoverPlacement,
  cell: Pick<CoverPlacement, "row" | "column">,
): CoverPlacement {
  return { ...withoutFree(p), ...cell, offset: p.free ? 0 : p.offset };
}

/** Phone reading order: top to bottom, then left to right. A locked item reads
 *  from where its cell anchors it (a bottom-row item sits flush to the foot),
 *  so an all-grid cover keeps today's order. */
export function readingSpot(p: CoverPlacement): { x: number; y: number } {
  return (
    p.free ?? {
      x: COLUMNS.indexOf(p.column) * 50,
      y: ROWS.indexOf(p.row) * 50,
    }
  );
}

/** The side an unlocked item leans to, for the phone's one column. */
export const freeColumn = (
  p: CoverPlacement,
  /** Its real width in % of the grid (a logo's or photo's), else its band's. */
  width = WIDTH_SHARE[p.width] * 100,
): CoverPlacement["column"] =>
  p.free ? nearestCell({ ...p.free, w: width, h: 0 }, p).column : p.column;

/** "unlocked at 12% across, 60% down", as the assistant reads it. */
export const freeWords = (free: CoverFree) =>
  `unlocked at ${Math.round(free.x)}% across, ${Math.round(free.y)}% down`;
