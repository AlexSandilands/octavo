import { makeBlock, type Block, type Page } from "@/lib/blocks";
import {
  AI_COVER_ITEM_TOOLS,
  aiCoverToolSchemas as schemas,
  type AiCoverToolName,
} from "@/lib/ai-cover-tools";
import type { CoverAppearance } from "@/lib/cover-appearance";
import {
  MAX_COVER_ELEMENTS,
  coverElementSchema,
  coverPlacementSchema,
  coverSources,
  makeCoverElement,
  makeCoverStory,
  type CoverElement,
  type CoverPlacement,
} from "@/lib/cover-elements";
import { coverItems, coverOverlayOf, placementOf } from "@/lib/cover-order";
import { carryLettering, hasWordColour } from "@/lib/cover-rich-text";
import { setCoverBackground } from "../cover-layout";
import { Refusal, type EditResult } from "./edit-tools";
import {
  clearSpotFor,
  coverMapText,
  coverSummary,
  moveElement,
} from "./cover-map";
import type { EditMeasurer } from "./page-report";

// The assistant's cover edits (#313), lifted from the spike's cover-tools.ts:
// a background, a masthead, stories linked to real headings, issue details and
// a logo, each placed and painted on the cover's grid, through the real cover
// schemas. The compose tools act on the cover open now, else the front cover;
// the item tools find their id and refuse one that isn't on a cover. Every
// result ends with what the cover now holds and its layout warnings in words.

const refuse = (message: string): never => {
  throw new Refusal(message);
};

export type CoverContext = {
  pages: Page[];
  /** The page open now: a cover here is the one the compose tools edit. */
  curPage: number;
  /** Photos uploaded to this issue: the only ones a background can use. */
  photos: ReadonlySet<string>;
  logos: readonly { id: string; name: string; imageId: string }[];
  measure: EditMeasurer;
  /** The run's cover, pinned by its first compose call (the page's id). */
  pin: { id?: string };
};

const isBackground = (b: Block) =>
  b.type === "image" && (b.align === "page-fill" || b.align === "page-fit");
const compact = <T extends object>(o: T) =>
  Object.fromEntries(
    Object.entries(o).filter(([, v]) => v !== undefined),
  ) as Partial<T>;

/** The cover the compose tools edit: the one open now, else the front cover,
 *  then that one for the rest of the run, wherever the author turns to. */
function targetCover(ctx: CoverContext): number {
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

type Item =
  | { kind: "element"; el: CoverElement; index: number }
  | { kind: "block"; block: Block; index: number };

/** An item by id on any cover; one on an interior page is refused. */
function findItem(pages: Page[], id: string): { pageIdx: number; item: Item } {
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

/** The order after everything already on the cover. */
const nextOrder = (page: Page) =>
  Math.max(
    0,
    ...coverItems(page).map((i) => (placementOf(i, page).order ?? 0) + 1),
  );

/** A new element, validated, after everything already on the cover. */
function addElement(page: Page, el: CoverElement): Page {
  if ((page.coverElements?.length ?? 0) >= MAX_COVER_ELEMENTS)
    refuse(`the cover already holds ${MAX_COVER_ELEMENTS} items`);
  const parsed = coverElementSchema.safeParse({
    ...el,
    placement: { ...el.placement, order: nextOrder(page) },
  });
  if (!parsed.success)
    refuse(`that item isn't valid: ${parsed.error.issues[0]?.message}`);
  return {
    ...page,
    coverElements: [...(page.coverElements ?? []), parsed.data!],
  };
}

// The cover's defaults as the editor reads them: dark type on paper, light and
// shadowed over a photo.
const overlayOf = (page: Page) => ({ ...coverOverlayOf(page) });

/** The item's placement with `change`, validated; a background can't be placed. */
function withPlacement(
  page: Page,
  item: Item,
  change: (p: CoverPlacement) => CoverPlacement,
): Page {
  if (item.kind === "block" && isBackground(item.block))
    refuse("the background fills the page; it can't be placed or styled");
  // As in the inspector: only headings, text and photos have a placement.
  if (
    item.kind === "block" &&
    !["heading", "text", "image"].includes(item.block.type)
  )
    refuse(
      `a ${item.block.type} block can't be placed or styled on a cover; only headings, text, photos and cover items can`,
    );
  const current =
    item.kind === "element" ? item.el.placement : placementOf(item.block, page);
  const placement = coverPlacementSchema.parse(change(current));
  if (item.kind === "element")
    return {
      ...page,
      coverElements: page.coverElements!.map((e, i) =>
        i === item.index ? { ...e, placement } : e,
      ),
    };
  return {
    ...page,
    blocks: page.blocks.map((b, i) =>
      i === item.index ? ({ ...b, coverPlacement: placement } as Block) : b,
    ),
  };
}

function compose(
  ctx: CoverContext,
  name: AiCoverToolName,
  input: unknown,
  page: Page,
): { page: Page; text: string; added?: string } {
  switch (name) {
    case "set_cover_background": {
      const a = schemas.set_cover_background.parse(input);
      const align = a.fit === "fill" ? "page-fill" : "page-fit";
      const placed = page.blocks.find(
        (b) => b.type === "image" && b.imageId === a.imageId,
      );
      if (!placed && !ctx.photos.has(a.imageId))
        refuse(`"${a.imageId}" isn't a photo uploaded to this issue`);
      // A former background stays on the cover as an ordinary photo.
      const block =
        placed ??
        ({
          ...makeBlock("image"),
          imageId: a.imageId,
          align,
          width: 100,
          caption: "",
          alt: a.alt ?? "",
        } as Block);
      const next = setCoverBackground(
        { ...page, blocks: placed ? page.blocks : [block, ...page.blocks] },
        block.id,
        align,
      );
      return {
        page:
          a.alt === undefined
            ? next
            : {
                ...next,
                blocks: next.blocks.map((b) =>
                  b.id === block.id ? ({ ...b, alt: a.alt } as Block) : b,
                ),
              },
        text: `Set the background to ${a.imageId} (${a.fit}).`,
      };
    }
    case "clear_cover_background": {
      schemas.clear_cover_background.parse(input);
      const bg = page.blocks.find(isBackground);
      if (!bg || bg.type !== "image")
        return refuse("the cover has no background photo");
      const elsewhere = ctx.pages.some(
        (p) =>
          p.id !== page.id &&
          p.blocks.some((b) => b.type === "image" && b.imageId === bg.imageId),
      );
      return {
        page: { ...page, blocks: page.blocks.filter((b) => !isBackground(b)) },
        text: `Removed the background${elsewhere ? "" : "; the photo is unplaced again"}.`,
      };
    }
    case "set_masthead": {
      const a = schemas.set_masthead.parse(input);
      const at = page.blocks.findIndex((b) => b.type === "heading");
      const blocks = [...page.blocks];
      if (at !== -1) {
        const old = blocks[at] as Extract<Block, { type: "heading" }>;
        const kicker = a.kicker ?? old.kicker;
        // Words that change keep the inspector's typeface; per-word paint
        // doesn't carry to new words. An unchanged line keeps all of it.
        const richText = { ...old.coverPlacement?.richText };
        for (const [field, was, now] of [
          ["title", old.title, a.title],
          ["kicker", old.kicker, kicker],
        ] as const) {
          if (was === now) continue;
          const kept = carryLettering(now, richText[field]);
          if (kept) richText[field] = kept;
          else delete richText[field];
        }
        blocks[at] = {
          ...old,
          title: a.title,
          kicker,
          coverPlacement: old.coverPlacement && {
            ...old.coverPlacement,
            richText,
          },
        };
      } else
        blocks.push({
          ...makeBlock("heading"),
          title: a.title,
          kicker: a.kicker ?? "",
          coverPlacement: {
            ...makeCoverElement("details").placement,
            column: "left",
            row: "top",
            width: "wide",
            align: "left",
            textSize: "xlarge",
            order: nextOrder(page),
          },
        } as Block);
      // The cover's own masthead replaces the automatic magazine-name line.
      return {
        page: {
          ...page,
          blocks,
          coverOverlay: { ...overlayOf(page), masthead: false },
        },
        text: `Set the masthead to "${a.title}".`,
      };
    }
    case "add_story": {
      const a = schemas.add_story.parse(input);
      const sources = coverSources(ctx.pages);
      for (const it of a.items) {
        if (!it.headingId && !it.title?.trim())
          refuse("each story needs a headingId or a title");
        if (it.headingId && !sources.some((s) => s.id === it.headingId))
          refuse(
            `"${it.headingId}" isn't an interior heading; link stories to heading ids from the list`,
          );
      }
      const el = makeCoverElement("story");
      const next = addElement(page, {
        ...el,
        type: "story",
        title: a.title ?? "",
        headlineSize: a.headlineSize ?? "list",
        showPageNumbers: a.showPageNumbers ?? a.items.some((i) => i.headingId),
        items: a.items.map((i) => ({
          ...makeCoverStory(i.headingId),
          title: i.title ?? "",
          description: i.description ?? "",
        })),
      });
      const n = a.items.length;
      return {
        page: next,
        text: `Added a story [${el.id}] with ${n} item${n > 1 ? "s" : ""}.`,
        added: el.id,
      };
    }
    case "add_details": {
      const a = schemas.add_details.parse(input);
      const el = makeCoverElement("details");
      return {
        // Top right, as the tool says: top left is the masthead's.
        page: addElement(page, {
          ...el,
          placement: { ...el.placement, column: "right", align: "right" },
          type: "details",
          text: a.text,
          showNumber: a.showNumber ?? true,
        }),
        text: `Added issue details [${el.id}].`,
        added: el.id,
      };
    }
    case "add_logo": {
      const a = schemas.add_logo.parse(input);
      const want = a.logo.trim().toLowerCase();
      const logo =
        ctx.logos.find((l) => l.name.toLowerCase() === want) ??
        refuse(
          `no logo is called "${a.logo}"; use a name from the logo library`,
        );
      const el = makeCoverElement("logo");
      return {
        page: addElement(page, {
          ...el,
          type: "logo",
          logoId: logo.id,
          imageId: logo.imageId,
          alt: logo.name,
          size: a.size ?? 100,
        }),
        text: `Added the logo "${logo.name}" [${el.id}].`,
        added: el.id,
      };
    }
    case "style_cover_page": {
      const a = schemas.style_cover_page.parse(input);
      const overlay = overlayOf(page);
      const paint: CoverAppearance = compact({
        text: a.text,
        shadow: a.shadow,
        shadowColor: a.shadowColor,
      });
      return {
        page: {
          ...page,
          coverOverlay: {
            ...overlay,
            appearance: { ...overlay.appearance, ...paint },
            ...(a.frame !== undefined ? { decoration: a.frame } : {}),
            ...(a.autoMasthead !== undefined
              ? { masthead: a.autoMasthead }
              : {}),
            ...(a.titleRule !== undefined ? { titleRule: a.titleRule } : {}),
          },
        },
        text: "Set the cover's defaults.",
      };
    }
    default:
      return refuse(`${name} isn't a cover tool`);
  }
}

/** Where an item sits, as the breaker compares placements. */
const spotOf = (p: Pick<CoverPlacement, "row" | "column" | "width">) =>
  `${p.row} ${p.column} ${p.width}`;
const current = (item: Item, page: Page) =>
  item.kind === "element" ? item.el.placement : placementOf(item.block, page);

function itemEdit(
  pages: Page[],
  name: AiCoverToolName,
  input: unknown,
): {
  pageIdx: number;
  page: Page;
  text: string;
  spot?: EditResult["spot"];
} {
  const parsed =
    name === "remove_cover_item"
      ? schemas.remove_cover_item.parse(input)
      : name === "place_cover_item"
        ? schemas.place_cover_item.parse(input)
        : schemas.style_cover_item.parse(input);
  const { pageIdx, item } = findItem(pages, parsed.id);
  const page = pages[pageIdx]!;
  if (name === "remove_cover_item")
    return {
      pageIdx,
      page:
        item.kind === "element"
          ? {
              ...page,
              coverElements: page.coverElements!.filter(
                (_, i) => i !== item.index,
              ),
            }
          : { ...page, blocks: page.blocks.filter((_, i) => i !== item.index) },
      text: "Removed it.",
    };
  if (name === "place_cover_item") {
    const a = schemas.place_cover_item.parse(input);
    return {
      pageIdx,
      page: withPlacement(page, item, (p) => ({
        ...p,
        column: a.column,
        row: a.row,
        width: a.width,
        align: a.align,
        ...compact({ textSize: a.textSize, order: a.order }),
      })),
      text: `Placed it ${a.row} ${a.column}, ${a.width}, aligned ${a.align}.`,
      spot: { id: a.id, from: spotOf(current(item, page)), to: spotOf(a) },
    };
  }
  const a = schemas.style_cover_item.parse(input);
  const paint: CoverAppearance = compact({
    text: a.text,
    panel: a.panel,
    panelShape: a.panelShape,
    background: a.background,
    shadow: a.shadow,
    shadowColor: a.shadowColor,
  });
  const placement =
    item.kind === "element" ? item.el.placement : placementOf(item.block, page);
  // Words the author coloured one by one keep their colour over the item's.
  const kept = a.text && hasWordColour(placement.richText);
  return {
    pageIdx,
    page: withPlacement(page, item, (p) => ({
      ...p,
      appearance: { ...p.appearance, ...paint },
    })),
    text: kept
      ? "Styled it, but some of its words have their own colour, set by the author, and keep it."
      : "Styled it.",
  };
}

const ITEM_TOOLS: ReadonlySet<string> = new Set(AI_COVER_ITEM_TOOLS);

export const isCoverTool = (name: string): name is AiCoverToolName =>
  Object.hasOwn(schemas, name);

/** Apply one cover tool. Arguments are parsed here; a refusal throws. */
export async function applyCoverTool(
  ctx: CoverContext,
  name: AiCoverToolName,
  input: unknown,
): Promise<EditResult> {
  const edit: {
    pageIdx: number;
    page: Page;
    text: string;
    spot?: EditResult["spot"];
    added?: string;
  } = ITEM_TOOLS.has(name)
    ? itemEdit(ctx.pages, name, input)
    : (() => {
        const pageIdx = targetCover(ctx);
        return { pageIdx, ...compose(ctx, name, input, ctx.pages[pageIdx]!) };
      })();
  let pages = ctx.pages.map((p, i) => (i === edit.pageIdx ? edit.page : p));
  let layout = await ctx.measure.cover(edit.page, pages);
  // A new item that landed on another goes to the first clear spot for its kind.
  const added = edit.added;
  const spot = added ? clearSpotFor(edit.page, added, layout) : null;
  if (added && spot) {
    edit.page = moveElement(edit.page, added, spot);
    edit.text += ` It would have overlapped another item, so it went ${spot.row} ${spot.column}, the first clear spot.`;
    pages = ctx.pages.map((p, i) => (i === edit.pageIdx ? edit.page : p));
    layout = await ctx.measure.cover(edit.page, pages);
  }
  const { warnings } = layout;
  const said = warnings.length
    ? `Layout warnings: ${warnings.map((w) => w.text).join(" ")}`
    : "No layout warnings.";
  const map = coverMapText(edit.page, layout);
  return {
    pages,
    text: `${edit.text} The cover (page ${edit.pageIdx + 1}) now has ${coverSummary(edit.page)}. ${said}${map ? ` ${map}` : ""}`,
    report: [],
    spot: edit.spot,
  };
}
