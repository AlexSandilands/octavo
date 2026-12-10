import type { Block, Page } from "@/lib/blocks";
import type { CoverElement } from "@/lib/cover-elements";
import type { CoverContext } from "./cover-tools";
import { Refusal } from "./refusal";

// Which cover a cover tool acts on, and which item an item tool names (#313).

const refuse = (message: string): never => {
  throw new Refusal(message);
};

/** The cover the compose tools edit: the one open now, else the front cover,
 *  then that one for the rest of the run, wherever the author turns to. */
export function targetCover(
  ctx: Pick<CoverContext, "pages" | "curPage" | "pin">,
): number {
  const pinned = ctx.pages.findIndex((p) => p.id === ctx.pin.id && p.cover);
  const at =
    pinned !== -1
      ? pinned
      : ctx.pages[ctx.curPage]?.cover
        ? ctx.curPage
        : ctx.pages[0]?.cover
          ? 0
          : refuse(
              "neither the page open now nor page 1 is a cover, and only the author can make one",
            );
  ctx.pin.id = ctx.pages[at]!.id;
  return at;
}

export type Item =
  | { kind: "element"; el: CoverElement; index: number }
  | { kind: "block"; block: Block; index: number };

/** An item by id on any cover; one on an interior page is refused. */
export function findItem(
  pages: Page[],
  id: string,
): { pageIdx: number; item: Item } {
  for (const [pageIdx, page] of pages.entries()) {
    const el = (page.coverElements ?? []).findIndex((e) => e.id === id);
    const b = page.blocks.findIndex((x) => x.id === id);
    if (el === -1 && b === -1) continue;
    if (!page.cover)
      refuse(
        `[${id}] is on page ${pageIdx + 1}, which isn't a cover; cover tools only edit covers, so use the page tools for it`,
      );
    return {
      pageIdx,
      item:
        el !== -1
          ? { kind: "element", el: page.coverElements![el]!, index: el }
          : { kind: "block", block: page.blocks[b]!, index: b },
    };
  }
  return refuse(
    `no cover item has id "${id}"; use an id from the projection's cover section`,
  );
}
