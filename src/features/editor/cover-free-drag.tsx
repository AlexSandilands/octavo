"use client";
// Unlocked cover items (aboard #324): measuring an item where it sits, and the
// hook that drags or nudges one to a free spot with snap guides. The drag moves
// the item's frame directly and commits once on release: one undo step.
import {
  useRef,
  useState,
  type DragEvent,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import type { CoverFree, CoverPlacement } from "@/lib/cover-elements";
import {
  clampFree,
  lockPlacement,
  readingSpot,
  unlockPlacement,
  type FreeBox,
} from "@/lib/cover-free";

/** The editor's frame for a cover item: the canvas only, never a thumbnail. */
function entryNode(id: string): HTMLElement | null {
  const key = CSS.escape(id);
  return (
    document
      .querySelector(
        `[data-editor-block][data-cover-element="${key}"], [data-editor-block][data-block-id="${key}"]`,
      )
      ?.closest<HTMLElement>("[data-cover-entry]") ?? null
  );
}

function boxIn(grid: DOMRect, r: DOMRect): FreeBox {
  return {
    x0: (r.left - grid.left) / grid.width,
    x1: (r.right - grid.left) / grid.width,
    y0: (r.top - grid.top) / grid.height,
    y1: (r.bottom - grid.top) / grid.height,
  };
}

/** An item's box on the editor canvas, as fractions of the cover grid. */
export function measureCoverBox(id: string): FreeBox | null {
  const node = entryNode(id);
  const grid = node?.closest<HTMLElement>(".cover-grid");
  if (!node || !grid) return null;
  const g = grid.getBoundingClientRect();
  if (!g.width || !g.height) return null;
  return boxIn(g, node.getBoundingClientRect());
}

/** Unlock where the item sits now, so it doesn't jump. */
export function unlockAtRest(id: string, p: CoverPlacement): CoverPlacement {
  const box = measureCoverBox(id);
  return unlockPlacement(
    p,
    box ? { x: box.x0 * 100, y: box.y0 * 100 } : readingSpot(p),
  );
}

/** Lock into the cell nearest where the item sits now. */
export const lockAtRest = (id: string, p: CoverPlacement) =>
  lockPlacement(p, measureCoverBox(id) ?? undefined);

/** The handle's name once an item is unlocked: it drags, and arrows nudge. */
export const FREE_HANDLE = "Move (drag, or use the arrow keys)";

type Guide = { axis: "x" | "y"; at: number };
type Drag = {
  pointer: number;
  node: HTMLElement;
  grid: HTMLElement;
  rect: DOMRect;
  start: { x: number; y: number };
  from: CoverFree;
  size: { w: number; h: number };
  lines: { x: number[]; y: number[] };
  moved: boolean;
  at: CoverFree;
};

const CONTROLS =
  "button, input, textarea, select, [contenteditable='true'], [data-block-bar]";

/** After Lock/Unlock the item moves between the grid's stacks and remounts:
 *  hand focus to its handle, so the arrow keys carry on from there. */
export function focusHandleSoon(id: string) {
  requestAnimationFrame(() =>
    requestAnimationFrame(() =>
      entryNode(id)
        ?.querySelector<HTMLElement>(
          `button[aria-label="${FREE_HANDLE}"], button[aria-label="Drag to reorder"]`,
        )
        ?.focus(),
    ),
  );
}

/** Screen px within which an edge snaps to a guide. */
const SNAP_PX = 6;
/** A press that moves less than this is a click, not a drag. */
const CLICK_PX = 3;

/** The nearest line within reach for any of the item's three edges. */
function snapAxis(
  start: number,
  size: number,
  lines: number[],
  reach: number,
): { value: number; at?: number } {
  let best: { d: number; value: number; at: number } | null = null;
  for (const edge of [0, size / 2, size])
    for (const line of lines) {
      const d = Math.abs(start + edge - line);
      if (d <= reach && (!best || d < best.d))
        best = { d, value: line - edge, at: line };
    }
  return best ? { value: best.value, at: best.at } : { value: start };
}

/**
 * Drag (pointer) and nudge (arrow keys, Shift for bigger steps) an unlocked
 * item. Alt held while dragging turns snapping off. `guides` draws the lines
 * the item snapped to, over the cover grid.
 */
export function useCoverFreeDrag(
  id: string,
  placement: CoverPlacement,
  onPlace: (next: CoverPlacement) => void,
) {
  const drag = useRef<Drag | null>(null);
  const [guides, setGuides] = useState<{ grid: HTMLElement; lines: Guide[] }>();
  const free = placement.free;

  const onPointerDown = (e: PointerEvent<HTMLElement>) => {
    if (!free || e.button !== 0) return;
    // A photo's or logo's face drags it; the controls inside it still click.
    const control = (e.target as Element).closest(CONTROLS);
    if (control && control !== e.currentTarget) return;
    const node = entryNode(id);
    const grid = node?.closest<HTMLElement>(".cover-grid");
    if (!node || !grid) return;
    e.stopPropagation();
    const g = grid.getBoundingClientRect();
    const self = boxIn(g, node.getBoundingClientRect());
    const others = [...grid.querySelectorAll<HTMLElement>("[data-cover-entry]")]
      .filter((el) => el !== node)
      .map((el) => boxIn(g, el.getBoundingClientRect()));
    const pct = (b: FreeBox) => ({
      x: [b.x0, (b.x0 + b.x1) / 2, b.x1].map((n) => n * 100),
      y: [b.y0, (b.y0 + b.y1) / 2, b.y1].map((n) => n * 100),
    });
    drag.current = {
      pointer: e.pointerId,
      node,
      grid,
      rect: g,
      start: { x: e.clientX, y: e.clientY },
      from: free,
      size: { w: (self.x1 - self.x0) * 100, h: (self.y1 - self.y0) * 100 },
      lines: {
        x: [0, 50, 100, ...others.flatMap((b) => pct(b).x)],
        y: [0, 50, 100, ...others.flatMap((b) => pct(b).y)],
      },
      moved: false,
      at: free,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: PointerEvent<HTMLElement>) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.pointer) return;
    const dx = e.clientX - d.start.x,
      dy = e.clientY - d.start.y;
    if (!d.moved && Math.hypot(dx, dy) < CLICK_PX) return;
    d.moved = true;
    e.preventDefault();
    const raw = {
      x: d.from.x + (dx / d.rect.width) * 100,
      y: d.from.y + (dy / d.rect.height) * 100,
    };
    const sx = e.altKey
      ? { value: raw.x }
      : snapAxis(raw.x, d.size.w, d.lines.x, (SNAP_PX / d.rect.width) * 100);
    const sy = e.altKey
      ? { value: raw.y }
      : snapAxis(raw.y, d.size.h, d.lines.y, (SNAP_PX / d.rect.height) * 100);
    d.at = clampFree({ x: sx.value, y: sy.value });
    d.node.style.setProperty("--cover-x", `${d.at.x}%`);
    d.node.style.setProperty("--cover-y", `${d.at.y}%`);
    // Every line the snapped item now meets: a margin and a neighbour's edge
    // can coincide, and both are worth seeing.
    const lines: Guide[] = [];
    for (const [axis, snapped, start, size] of [
      ["x", sx.at !== undefined, d.at.x, d.size.w],
      ["y", sy.at !== undefined, d.at.y, d.size.h],
    ] as const) {
      if (!snapped) continue;
      const edges = [start, start + size / 2, start + size];
      for (const line of new Set(d.lines[axis]))
        if (edges.some((e) => Math.abs(e - line) < 0.15))
          lines.push({ axis, at: line });
    }
    setGuides({ grid: d.grid, lines });
  };

  const end = (e: PointerEvent<HTMLElement>, commit: boolean) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.pointer) return;
    drag.current = null;
    setGuides(undefined);
    if (!d.moved) return;
    if (commit) onPlace({ ...placement, free: d.at });
    else {
      d.node.style.setProperty("--cover-x", `${d.from.x}%`);
      d.node.style.setProperty("--cover-y", `${d.from.y}%`);
    }
  };

  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (!free) return;
    const step = e.shiftKey ? 5 : 0.5;
    const delta = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    }[e.key];
    if (!delta) return;
    e.preventDefault();
    e.stopPropagation();
    onPlace({
      ...placement,
      free: clampFree({ x: free.x + delta[0]!, y: free.y + delta[1]! }),
    });
  };

  // `pointer` alone suits a surface with no keys of its own (a logo's face).
  const pointer = free
    ? {
        onPointerDown,
        onPointerMove,
        onPointerUp: (e: PointerEvent<HTMLElement>) => end(e, true),
        onPointerCancel: (e: PointerEvent<HTMLElement>) => end(e, false),
        // The browser's own image drag would cancel the pointer mid-move.
        onDragStart: (e: DragEvent<HTMLElement>) => e.preventDefault(),
      }
    : {};
  const handlers = free ? { ...pointer, onKeyDown } : {};
  const overlay: ReactNode = guides
    ? createPortal(
        guides.lines.map((g) => (
          <div
            key={`${g.axis}-${g.at}`}
            aria-hidden
            data-cover-guide={g.axis}
            className="cover-snap-guide"
            style={g.axis === "x" ? { left: `${g.at}%` } : { top: `${g.at}%` }}
          />
        )),
        guides.grid,
      )
    : null;
  return { handlers, pointer, overlay, dragging: Boolean(guides) };
}
