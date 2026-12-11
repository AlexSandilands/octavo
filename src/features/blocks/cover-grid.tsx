import { appearanceVars, type CoverAppearance } from "@/lib/cover-appearance";
import type { CSSProperties, ReactNode } from "react";
import { coverTextScale, type CoverPlacement } from "@/lib/cover-elements";
import { freeColumn, readingSpot } from "@/lib/cover-free";
import { PAGE_H, PAGE_PAD, PAGE_W } from "./page-frame";

export type CoverEntry = {
  id: string;
  placement: CoverPlacement;
  /** Resolved by `itemAppearance`: the item's overrides over the cover's defaults. */
  paint: Required<CoverAppearance>;
  content: ReactNode;
  logoSize?: number;
  /** Percent of the column for a photo; the entry takes it instead of a width band. */
  imageWidth?: number;
};
type Group = {
  row: string;
  column: string;
  free?: true;
  entries: CoverEntry[];
};

/** Groups stack within an anchor; unlocked items (v14) sit at their own spot
 *  over the grid. Mobile reads everything top to bottom, then left to right. */
export function CoverGrid({
  entries,
  mobile = false,
}: {
  entries: CoverEntry[];
  mobile?: boolean;
}) {
  const locked = entries.filter((e) => !e.placement.free);
  const groups: Group[] = mobile
    ? readingGroups(entries)
    : ["top", "center", "bottom"]
        .flatMap((row) =>
          ["left", "center", "right"].map((column) => ({
            row,
            column,
            entries: locked.filter(
              (e) => e.placement.row === row && e.placement.column === column,
            ),
          })),
        )
        .filter((g) => g.entries.length);
  const free = mobile ? [] : entries.filter((e) => e.placement.free);
  return (
    <div
      className={mobile ? "cover-grid cover-grid-mobile" : "cover-grid"}
      style={mobile ? undefined : { height: PAGE_H - 2 * PAGE_PAD }}
    >
      {groups.map((group) => (
        <div
          key={
            group.free
              ? `free-${group.entries[0]!.id}`
              : `${group.row}-${group.column}`
          }
          className="cover-placement-group"
          data-row={group.free ? undefined : group.row}
          data-column={group.column}
        >
          {group.entries.map((entry) => (
            <Entry key={entry.id} entry={entry} mobile={mobile} />
          ))}
        </div>
      ))}
      {free.map((entry) => (
        <Entry key={entry.id} entry={entry} mobile={false} />
      ))}
    </div>
  );
}

/** Phone order: by each item's spot (a locked item reads from its cell's
 *  corner), a run of locked items in one cell staying one stack. */
function readingGroups(entries: CoverEntry[]): Group[] {
  const sorted = entries
    .map((entry, i) => ({ entry, i, at: readingSpot(entry.placement) }))
    .sort((a, b) => a.at.y - b.at.y || a.at.x - b.at.x || a.i - b.i)
    .map(({ entry }) => entry);
  const groups: Group[] = [];
  for (const entry of sorted) {
    const { row, column, free } = entry.placement;
    const last = groups.at(-1);
    if (
      !free &&
      last &&
      !last.free &&
      last.row === row &&
      last.column === column
    )
      last.entries.push(entry);
    else
      groups.push({
        row,
        // An unlocked logo keeps to its side of the phone's one column.
        column: freeColumn(entry.placement, widthOf(entry)),
        free: free ? true : undefined,
        entries: [entry],
      });
  }
  return groups;
}

/** A logo's or photo's own width in % of the grid; undefined takes the band. */
const widthOf = (e: CoverEntry) =>
  e.logoSize ? (e.logoSize / (PAGE_W - 2 * PAGE_PAD)) * 100 : e.imageWidth;

function Entry({ entry, mobile }: { entry: CoverEntry; mobile: boolean }) {
  const free = !mobile ? entry.placement.free : undefined;
  return (
    <div
      data-cover-entry={entry.id}
      data-logo={entry.logoSize ? "true" : undefined}
      data-kind={entry.imageWidth !== undefined ? "image" : undefined}
      data-width={entry.placement.width}
      data-align={entry.placement.align}
      data-free={free ? "true" : undefined}
      data-cover-panel={entry.paint.panel}
      data-cover-panel-shape={entry.paint.panelShape}
      className="cover-positioned cover-treatment"
      style={
        {
          ...appearanceVars(entry.paint),
          "--cover-logo-size": entry.logoSize
            ? `${entry.logoSize}px`
            : undefined,
          "--cover-layer": entry.placement.layer,
          width:
            entry.imageWidth !== undefined && !mobile
              ? `${entry.imageWidth}%`
              : undefined,
          textAlign: entry.placement.align,
          "--cover-offset": `${entry.placement.offset}px`,
          "--cover-text-scale": coverTextScale(entry.placement),
          ...(free
            ? { "--cover-x": `${free.x}%`, "--cover-y": `${free.y}%` }
            : {}),
        } as CSSProperties
      }
    >
      {entry.content}
    </div>
  );
}
