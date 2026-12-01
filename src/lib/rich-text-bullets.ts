import type { BulletListAttrs } from "./bullets";
import type { RichBlock, RichDoc } from "./rich-text-doc";

// Bullets across a rewrite (content v13): markdown has no way to say which
// bullet a list wears, so the assistant's set_text would lose it. The lists of
// the new text take the bullets of the old one in reading order — the first
// list keeps the first list's bullet, and so on — and a list beyond the ones
// there were starts as a new list does: the magazine default at the top level,
// the disc when nested (as Tab nests one in the editor).
export function carryBullets(
  before: RichDoc | undefined,
  after: RichDoc,
  fallback?: BulletListAttrs,
): RichDoc {
  const old = before ? bulletAttrs(before.content) : [];
  let next = 0;
  const walk = (blocks: RichBlock[], depth: number): RichBlock[] =>
    blocks.map((block) => {
      if (block.type === "paragraph") return block;
      // Numbered before its own nested lists, as bulletAttrs reads them.
      const i = block.type === "bulletList" ? next++ : -1;
      const content = block.content.map((item) => ({
        ...item,
        content: walk(item.content, depth + 1),
      }));
      if (block.type === "orderedList") return { ...block, content };
      const attrs =
        i < old.length ? old[i] : depth === 0 ? fallback : undefined;
      return attrs
        ? { type: "bulletList", attrs, content }
        : { type: "bulletList", content };
    });
  return { ...after, content: walk(after.content, 0) };
}

/** Every bullet list's attrs, in reading order (absent for the disc). */
function bulletAttrs(blocks: RichBlock[]): (BulletListAttrs | undefined)[] {
  return blocks.flatMap((block) =>
    block.type === "paragraph"
      ? []
      : [
          ...(block.type === "bulletList" ? [block.attrs] : []),
          ...block.content.flatMap((item) => bulletAttrs(item.content)),
        ],
  );
}
