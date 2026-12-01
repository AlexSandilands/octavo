import { mergeAttributes, wrappingInputRule } from "@tiptap/core";
import BulletList, {
  inputRegex,
  type BulletListOptions,
} from "@tiptap/extension-bullet-list";
import type { Node as PMNode } from "@tiptap/pm/model";
import { Plugin, type Selection, type Transaction } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import type { CSSProperties } from "react";
import {
  bulletListProps,
  cleanBulletAttrs,
  type BulletListAttrs,
  type BulletSize,
  type ListBullet,
} from "@/lib/bullets";
import { colorCss } from "@/lib/cover-appearance";
import { cleanPaint } from "@/lib/text-paint";
import type { ResolvedImage } from "@/lib/images";

// The body-text bullet list with its own bullet and size (content v13). The
// attrs are the stored shape (`bullet` object, `size`); null is the default —
// the disc at medium — so a list from before v13 parses to exactly that. New
// lists (the toolbar's toggle, "- " at a line start) start with the
// magazine's default; nested lists made by Tab start as the disc. Drawn by the
// same props and CSS as the readers (bullets.ts, globals.css).

type Options = {
  /** The attrs a new list starts with: the magazine default. */
  newAttrs: () => BulletListAttrs | undefined;
  /** Resolves an image bullet's picture. */
  resolve: (imageId: string) => ResolvedImage | undefined;
};

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    listBullet: {
      /** Set the bullet of the list under the caret (making one if needed). */
      setListBullet: (bullet: ListBullet | undefined) => ReturnType;
      /** Set the size of the list under the caret's bullet. */
      setListBulletSize: (size: BulletSize) => ReturnType;
    };
  }
}

export const StyledBulletList = BulletList.extend<BulletListOptions & Options>({
  addOptions() {
    return {
      // Unset while Tiptap first builds the node; it calls this again after.
      ...(this.parent?.() ?? BulletList.options),
      newAttrs: () => undefined,
      resolve: () => undefined,
    };
  },

  addAttributes() {
    // Drawn by renderHTML below from both together; parsed from a copied list.
    const fromCopy = (el: HTMLElement) =>
      cleanBulletAttrs(safeJson(el.getAttribute("data-bullet-attrs")));
    return {
      bullet: {
        default: null,
        parseHTML: (el) => fromCopy(el)?.bullet ?? null,
        renderHTML: () => ({}),
      },
      size: {
        default: null,
        parseHTML: (el) => fromCopy(el)?.size ?? null,
        renderHTML: () => ({}),
      },
    };
  },

  renderHTML({ node, HTMLAttributes }) {
    const attrs = cleanBulletAttrs(node.attrs);
    const props = bulletListProps(attrs, this.options.resolve);
    return [
      "ul",
      mergeAttributes(this.options.HTMLAttributes, HTMLAttributes, {
        "data-bullet": props["data-bullet"],
        "data-bullet-attrs": attrs ? JSON.stringify(attrs) : undefined,
        style: cssText(props.style),
      }),
      0,
    ];
  },

  addCommands() {
    return {
      toggleBulletList:
        () =>
        ({ tr, commands, dispatch }) => {
          const fresh = !innermostIn(tr.selection);
          // A new list beside a bullet list merges into it; keep that list's
          // bullet rather than the default's.
          const beside = fresh ? neighbourList(tr.selection) : undefined;
          if (!commands.toggleList(this.name, this.options.itemTypeName))
            return false;
          const attrs = beside ?? this.options.newAttrs();
          if (fresh && attrs && dispatch) patchInnermost(tr, attrs);
          return true;
        },
      setListBullet:
        (bullet) =>
        ({ tr, commands, dispatch }) => {
          if (!innermostIn(tr.selection))
            commands.toggleList(this.name, this.options.itemTypeName);
          if (!innermostIn(tr.selection)) return false;
          if (dispatch) patchInnermost(tr, { bullet: bullet ?? null });
          return true;
        },
      setListBulletSize:
        (size) =>
        ({ tr, dispatch }) => {
          if (!innermostIn(tr.selection)) return false;
          if (dispatch)
            patchInnermost(tr, { size: size === "m" ? null : size });
          return true;
        },
    };
  },

  addInputRules() {
    return [
      wrappingInputRule({
        find: inputRegex,
        type: this.type,
        getAttributes: () => this.options.newAttrs() ?? {},
      }),
    ];
  },

  addProseMirrorPlugins() {
    return [leadColorPlugin()];
  },
});

/** The bullet list nearest the caret, and where it starts — none when the
 *  caret is in a numbered list, even one inside a bullet list. */
export function innermostIn(
  selection: Selection,
): { node: PMNode; pos: number } | null {
  const { $from } = selection;
  for (let d = $from.depth; d > 0; d--) {
    const node = $from.node(d);
    if (node.type.name === "bulletList") return { node, pos: $from.before(d) };
    if (node.type.name === "orderedList") return null;
  }
  return null;
}

/** The attrs of a bullet list right beside what toggling would turn into a
 *  list (the block under the caret, or the numbered list it sits in) — the
 *  list Tiptap then joins it to. Before wins, as the join keeps the first. */
function neighbourList(
  selection: Selection,
): { bullet: ListBullet | null; size: BulletSize | null } | undefined {
  const { $from, $to } = selection;
  let parent = $from.blockRange($to)?.parent;
  let start = $from.blockRange($to)?.startIndex ?? 0;
  let end = $from.blockRange($to)?.endIndex ?? 0;
  for (let d = $from.depth; d > 0; d--) {
    if ($from.node(d).type.name !== "orderedList") continue;
    parent = $from.node(d - 1);
    start = $from.index(d - 1);
    end = start + 1;
    break;
  }
  if (!parent) return undefined;
  const before = start > 0 ? parent.child(start - 1) : null;
  const after = end < parent.childCount ? parent.child(end) : null;
  const list = [before, after].find((n) => n?.type.name === "bulletList");
  if (!list) return undefined;
  const attrs = cleanBulletAttrs(list.attrs);
  return { bullet: attrs?.bullet ?? null, size: attrs?.size ?? null };
}

function patchInnermost(
  tr: Transaction,
  patch: { bullet?: ListBullet | null; size?: BulletSize | null },
) {
  const list = innermostIn(tr.selection);
  if (list)
    tr.setNodeMarkup(list.pos, undefined, { ...list.node.attrs, ...patch });
}

// An item opening in painted words draws its bullet in their colour, as the
// readers do (rich-text.tsx). A decoration, so nothing extra is stored.
function leadColorPlugin() {
  return new Plugin({
    props: {
      decorations(state) {
        const found: Decoration[] = [];
        state.doc.descendants((node, pos) => {
          if (node.type.name !== "listItem") return true;
          const run = node.firstChild?.firstChild;
          const paint = run?.marks.find((m) => m.type.name === "paint");
          const color = paint && cleanPaint(paint.attrs)?.color;
          if (color)
            found.push(
              Decoration.node(pos, pos + node.nodeSize, {
                style: `--bullet-color: ${colorCss(color)}`,
              }),
            );
          return true;
        });
        return DecorationSet.create(state.doc, found);
      },
    },
  });
}

function cssText(style?: CSSProperties): string | undefined {
  if (!style) return undefined;
  return Object.entries(style)
    .map(([key, value]) => `${key}: ${String(value)}`)
    .join("; ");
}

function safeJson(text: string | null): unknown {
  if (!text) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
