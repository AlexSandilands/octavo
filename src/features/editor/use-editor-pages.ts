import { coverItems, placementOf, reorderCover } from "@/lib/cover-order";
import { blockEditHistoryGroup } from "./block-edit-history";
import { useState } from "react";
import {
  makeCoverElement,
  DEFAULT_COVER_PLACEMENT,
  MAX_COVER_ELEMENTS,
  type CoverElement,
  type CoverElementType,
} from "@/lib/cover-elements";
import {
  ensureCoverFirst,
  makeBlock,
  type TextSize,
  makePage,
  mergeBlock,
  type BlockPatch,
  type BlockType,
  type CoverOverlay,
  type IssueContent,
  type Page,
  type PageAlign,
  type PageTemplate,
} from "@/lib/blocks";
import { arrayMove } from "@dnd-kit/sortable";
import type { DragEndEvent } from "@dnd-kit/core";
import { pageFillsCanvas } from "@/features/blocks/layout";
import { setCoverBackground, withCoverStyle } from "./cover-layout";
import { dragBlocks, moveBlockAcrossPages, stepBlock } from "./move-block";
import { flowTextBlock, moveBlockToNextPage, type FlowPlan } from "./text-flow";
import {
  changedBlockIds,
  useEditorHistory,
  useUndoShortcuts,
  type EditorSnapshot,
} from "./use-editor-history";

// The editor's page/block model + all the operations that mutate it — extracted
// from editor.tsx (issue #36) so the component stays under the size limit and
// the page/block ops read as one cohesive unit. Owns the pages, the current-page
// index, the selected-block id and the add-page menu; the editor wires the
// returned handlers to the header, rail, toolbar and canvas, and reads `pages`
// for autosave. The cover-first invariant is enforced on every structural edit.
//
// Every operation takes an undo step first (issue #222) — `commit()`, or
// `commit("<stream>")` for one that repeats under the author's hand and should
// undo as a run. A no-op resolves before it commits, so no step is ever empty.
export function useEditorPages(
  content: IssueContent,
  defaultTextSize: TextSize = "m",
) {
  const initialPages = ensureCoverFirst(
    content.pages.length > 0 ? content.pages : [makePage("cover-classic")],
  );

  const [pages, setPages] = useState<Page[]>(initialPages);
  const [curPage, setCurPage] = useState(0);
  const [sel, setSel] = useState<string | null>(
    initialPages[0]?.blocks[0]?.id ?? null,
  );
  const [addMenu, setAddMenu] = useState(false);
  // A text block's Tiptap editor is uncontrolled once seeded, so a change we
  // make to its body behind its back (the flow split, an undo) has to remount
  // it. Bumping the block's counter here changes its React key — see the canvas
  // in editor.tsx.
  const [reseed, setReseed] = useState<Record<string, number>>({});

  const page = pages[curPage] ?? pages[0];

  const history = useEditorHistory();
  // Snapshots this render's state, so two operations in one event would push the
  // same pre-state twice — every op here is its own user event.
  const commit = (stream?: string) =>
    history.record({ pages, curPage, sel }, stream);

  const restore = (next: EditorSnapshot | null) => {
    if (!next) return;
    const stale = changedBlockIds(pages, next.pages);
    setPages(next.pages);
    setCurPage(Math.min(next.curPage, next.pages.length - 1));
    setSel(next.sel);
    if (stale.length > 0) {
      setReseed((r) => {
        const out = { ...r };
        for (const id of stale) out[id] = (out[id] ?? 0) + 1;
        return out;
      });
    }
  };

  const undo = () => restore(history.undo({ pages, curPage, sel }));
  const redo = () => restore(history.redo({ pages, curPage, sel }));
  useUndoShortcuts({ undo, redo });

  const editPage = (fn: (p: Page) => Page) =>
    setPages((ps) => ps.map((p, i) => (i === curPage ? fn(p) : p)));

  // Switch to a page and drop the selection (the block picked on the old page
  // isn't on the new one). Not an undo step: it edits nothing.
  const selectPage = (i: number) => {
    setCurPage(i);
    setSel(null);
  };

  // The first page is always the cover, so it can't be toggled off.
  const toggleCover = () => {
    if (curPage === 0) return;
    commit();
    editPage((p) => withCoverStyle(p, !p.cover));
  };

  const updateCoverOverlay = (coverOverlay: CoverOverlay) => {
    if (!page?.cover) return;
    if (
      page.coverOverlay?.style === coverOverlay.style &&
      page.coverOverlay.position === coverOverlay.position &&
      page.coverOverlay.decoration === coverOverlay.decoration &&
      page.coverOverlay.masthead === coverOverlay.masthead &&
      page.coverOverlay.titleRule === coverOverlay.titleRule &&
      JSON.stringify(page.coverOverlay.appearance) ===
        JSON.stringify(coverOverlay.appearance)
    )
      return;
    // One stream: a custom-colour drag fires many changes, which fold into one step.
    commit("cover-overlay");
    editPage((p) => ({ ...p, coverOverlay }));
  };

  const addCoverElement = (type: CoverElementType) => {
    if (!page?.cover || (page.coverElements?.length ?? 0) >= MAX_COVER_ELEMENTS)
      return;
    const element = makeCoverElement(type);
    element.placement.order = Math.max(
      0,
      ...coverItems(page).map((i) => (placementOf(i, page).order ?? 0) + 1),
    );
    commit();
    editPage((p) => ({
      ...p,
      coverElements: [...(p.coverElements ?? []), element],
    }));
    setSel(element.id);
  };
  const updateCoverElement = (element: CoverElement) => {
    const previous = page?.coverElements?.find((e) => e.id === element.id);
    if (
      !previous ||
      previous.type !== element.type ||
      JSON.stringify(previous) === JSON.stringify(element)
    )
      return;
    commit(`cover:${element.id}`);
    editPage((p) => ({
      ...p,
      coverElements: p.coverElements?.map((e) =>
        e.id === element.id ? element : e,
      ),
    }));
  };
  const removeCoverElement = (id: string) => {
    if (!page?.coverElements?.some((e) => e.id === id)) return;
    commit();
    editPage((p) => ({
      ...p,
      coverElements: p.coverElements?.filter((e) => e.id !== id),
    }));
    if (sel === id) setSel(null);
  };
  const moveCoverElement = (id: string, direction: -1 | 1) => {
    if (page?.cover) {
      moveBlock(id, direction);
      return;
    }
    const elements = page?.coverElements ?? [],
      from = elements.findIndex((e) => e.id === id),
      to = from + direction;
    if (from < 0 || to < 0 || to >= elements.length) return;
    commit();
    editPage((p) => ({ ...p, coverElements: arrayMove(elements, from, to) }));
  };

  const addBlock = (type: BlockType) => {
    // Interior full-page photos are image-only; cover content overlays the photo.
    if (!page || (!page.cover && pageFillsCanvas(page))) return;
    // A cover paragraph is sized by its placement, so it takes no stored size.
    const blk = makeBlock(type, page.cover ? undefined : defaultTextSize);
    if (page.cover && (blk.type === "heading" || blk.type === "text"))
      blk.coverPlacement = {
        ...DEFAULT_COVER_PLACEMENT,
        row: page.coverOverlay?.position ?? "center",
        order: Math.max(
          0,
          ...coverItems(page).map((i) => (placementOf(i, page).order ?? 0) + 1),
        ),
      };
    commit();
    editPage((p) => ({ ...p, blocks: [...p.blocks, blk] }));
    setSel(blk.id);
  };

  const updateBlock = (id: string, patch: BlockPatch) => {
    const block = page?.blocks.find((b) => b.id === id);
    if (!block) return;
    const current: Record<string, unknown> = block;
    if (
      Object.entries(patch).every(([field, value]) => current[field] === value)
    )
      return;
    // One stream per block *and* field, so a typing run, a size nudge and a
    // width drag each fold into their own step rather than into each other.
    commit(blockEditHistoryGroup(block, patch));
    editPage((p) => ({
      ...p,
      blocks: p.blocks.map((b) => (b.id === id ? mergeBlock(b, patch) : b)),
    }));
  };

  // The editor follows the block; a refused move commits nothing.
  const moveAcross = (id: string, to: number, at: "start" | "end") => {
    const next = moveBlockAcrossPages(pages, curPage, id, to, at);
    if (!next) return;
    commit();
    setPages(next);
    setCurPage(to);
    setSel(id);
  };

  const moveBlockToPage = (id: string, to: number) => moveAcross(id, to, "end");

  const moveBlock = (id: string, dir: -1 | 1) => {
    if (page?.cover) {
      const active = coverItems(page).find((i) => i.id === id);
      if (!active) return;
      const anchor = placementOf(active, page);
      // An unlocked item sits at its own spot: there's no stack to move in.
      if (anchor.free) return;
      const items = coverItems(page).filter((i) => {
          const p = placementOf(i, page);
          return !p.free && p.row === anchor.row && p.column === anchor.column;
        }),
        index = items.findIndex((i) => i.id === id);
      const target = items[index + dir];
      if (!target || index < 0) return;
      commit();
      editPage((p) => reorderCover(p, id, target.id));
      return;
    }
    const blocks = pages[curPage]?.blocks ?? [];
    const next = stepBlock(blocks, id, dir);
    if (!next) return;
    // Off the page's edge: the end of the page before, or the top of the page after.
    if (next === "across") {
      moveAcross(id, curPage + dir, dir < 0 ? "end" : "start");
      return;
    }
    commit();
    editPage((p) => ({ ...p, blocks: next }));
  };

  const onDragEnd = (e: DragEndEvent) => {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    if (page?.cover) {
      const next = reorderCover(page, String(active.id), String(over.id));
      if (next === page) return;
      commit();
      editPage(() => next);
      return;
    }
    const next = dragBlocks(
      pages[curPage]?.blocks ?? [],
      String(active.id),
      String(over.id),
    );
    if (!next) return;
    commit();
    editPage((p) => ({ ...p, blocks: next }));
  };

  const removeBlock = (id: string) => {
    commit();
    editPage((p) => ({ ...p, blocks: p.blocks.filter((b) => b.id !== id) }));
    if (sel === id) setSel(null);
  };

  // Split an overflowing text block at the cut points the canvas measurement
  // worked out (issue #93): it keeps what fits this page, and the rest becomes
  // continuation blocks on the pages that follow, created as needed. One state
  // value out, so the shrink, the new blocks and the new pages autosave together
  // as a single document — a half-applied split can never reach the DB.
  const flowText = (id: string, plan: FlowPlan) => {
    const next = flowTextBlock(pages, curPage, id, plan.cuts, plan.landing);
    if (!next) return;
    commit();
    setPages(next);
    setReseed((r) => ({ ...r, [id]: (r[id] ?? 0) + 1 }));
  };

  // The same fix for a block there is no way to cut — an image, a heading, a
  // sponsor panel: the whole thing moves to the following page.
  const moveToNextPage = (id: string) => {
    const next = moveBlockToNextPage(pages, curPage, id);
    if (!next) return;
    commit();
    setPages(next);
    // The block is no longer on the page being edited, so nothing is selected.
    if (sel === id) setSel(null);
  };

  // "Fill page" / "Fit page" (issue #227): a page-owning photo owns its page, so
  // one that shares a page moves onto a page of its own on the way — the
  // placement and the move land together as one document, and undo as one step.
  // Switching between the two while already alone is just the field write.
  const fillPage = (id: string, align: PageAlign) => {
    const source = pages[curPage];
    const block = source?.blocks.find((b) => b.id === id);
    if (!source || block?.type !== "image") return;
    if (source.cover) {
      if (block.align === align) return;
      commit();
      editPage((p) => setCoverBackground(p, id, align));
      return;
    }
    // Already this placement and already alone: no work, and no empty undo step.
    if (block.align === align && source.blocks.length === 1) return;
    const filled = pages.map((p, i) =>
      i === curPage
        ? {
            ...p,
            blocks: p.blocks.map((b) =>
              b.id === id ? mergeBlock(b, { align }) : b,
            ),
          }
        : p,
    );
    if (source.blocks.length === 1) {
      commit();
      setPages(filled);
      return;
    }
    // No room for the page it needs: leave the document exactly as it was
    // rather than bleed a photo over content that has nowhere to go.
    const moved = moveBlockToNextPage(filled, curPage, id);
    if (!moved) return;
    commit();
    setPages(moved);
    setCurPage(curPage + 1);
    setSel(id);
  };

  const addPage = (template: PageTemplate = "blank") => {
    commit();
    setPages((ps) => [...ps, makePage(template)]);
    setCurPage(pages.length);
    setSel(null);
    setAddMenu(false);
  };

  // Reorder pages from the rail, keeping the page you're editing selected as the
  // list shuffles (curPage is an index, so it has to follow the moved page).
  const reorderPages = (from: number, to: number) => {
    const activeId = pages[curPage]?.id;
    // The front-cover flag follows position 1: whatever lands there becomes
    // the cover, and the page displaced from it is demoted — so a reorder can
    // never leave two flagged pages. Extra cover-styled pages elsewhere stay
    // possible only via the explicit "Cover page" toggle.
    const prevFirstId = pages[0]?.id;
    const next = ensureCoverFirst(
      arrayMove(pages, from, to).map((p, i) =>
        i !== 0 && p.id === prevFirstId ? withCoverStyle(p, false) : p,
      ),
    );
    commit();
    setPages(next);
    const newCur = next.findIndex((p) => p.id === activeId);
    if (newCur >= 0) setCurPage(newCur);
  };

  const deletePage = (index: number) => {
    if (pages.length <= 1) return;
    commit();
    setPages((ps) => ensureCoverFirst(ps.filter((_, i) => i !== index)));
    // Keep the current page valid as the list shrinks: shift selection left if
    // we removed the active page or one before it.
    setCurPage((c) => Math.min(c > index ? c - 1 : c, pages.length - 2));
    setSel(null);
  };

  // Puts a binned page back (aboard #5): a former first page in front, taking
  // the cover back from the page promoted in its place; any other after the page
  // it followed, or after the page open now if that one's gone. Never twice.
  // Its new number, or null.
  const restorePage = (entry: {
    page: Page;
    afterPageId: string | null;
    pageNumber: number;
  }): number | null => {
    if (pages.some((p) => p.id === entry.page.id)) return null;
    const after = pages.findIndex((p) => p.id === entry.afterPageId);
    const at = entry.pageNumber === 1 ? 0 : (after >= 0 ? after : curPage) + 1;
    const rest =
      at === 0 && entry.page.cover
        ? pages.map((p, i) => (i === 0 ? withCoverStyle(p, false) : p))
        : pages;
    commit();
    setPages(
      ensureCoverFirst([...rest.slice(0, at), entry.page, ...rest.slice(at)]),
    );
    setCurPage(at);
    setSel(null);
    return at + 1;
  };

  return {
    pages,
    applyImport: (expected: Page[], next: EditorSnapshot) => {
      if (expected !== pages) return false;
      commit();
      restore(next);
      return true;
    },
    /** An assistant edit (#310); `record` is its run's one step, before its first change. */
    applyAssistant: (next: EditorSnapshot, record: EditorSnapshot | null) => {
      if (record) history.record(record);
      restore(next);
    },
    curPage,
    setCurPage,
    sel,
    setSel,
    addMenu,
    setAddMenu,
    reseed,
    page,
    canUndo: history.canUndo,
    canRedo: history.canRedo,
    historyTop: history.top,
    historyNotice: history.notice,
    undo,
    redo,
    selectPage,
    toggleCover,
    updateCoverOverlay,
    addCoverElement,
    updateCoverElement,
    removeCoverElement,
    moveCoverElement,
    addBlock,
    updateBlock,
    moveBlock,
    moveBlockToPage,
    onDragEnd,
    removeBlock,
    flowText,
    moveToNextPage,
    fillPage,
    addPage,
    reorderPages,
    deletePage,
    restorePage,
  };
}
