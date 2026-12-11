"use client";
import { CoverTextEditor } from "./cover-text-editor";
import { CoverBlockBar } from "./cover-text-toolbar";
import { DEFAULT_COVER_PLACEMENT, nudgeLayer } from "@/lib/cover-elements";
import { blockFontContext } from "@/lib/cover-fonts";
import type { CoverAppearance } from "@/lib/cover-appearance";
import { useCoverSortable } from "./use-cover-sortable";
import { coverDragTransform } from "./cover-drag";
import { Icon } from "@/components/icons";
import { BlockView } from "@/features/blocks/block-view";
import type { LayoutTheme } from "@/features/blocks/themes/registry";
import {
  blockFlowStyle,
  isFillPage,
  isFloatedPicture,
} from "@/features/blocks/layout";
import type { Block, BlockPatch, PageAlign } from "@/lib/blocks";
import type { ImageMap, ResolvedImage } from "@/lib/images";
import { richDocBlocks } from "@/lib/rich-text-split";
import type { SponsorListItem, SponsorMap } from "@/lib/sponsors";
import { OverflowNotice } from "./overflow-notice";
import { CoverItemTools } from "./cover-item-tools";
import { EditorBlockBar } from "./editor-block-bar";
import type { MoveToPage } from "./move-to-page-menu";
import { RichTextEditor } from "./rich-text-editor";
import { AskControl } from "./assistant/ask-box";
import {
  FREE_HANDLE,
  focusHandleSoon,
  lockAtRest,
  unlockAtRest,
  useCoverFreeDrag,
} from "./cover-free-drag";

// The Ask box's example, one a block of this kind could take.
const ASK_EXAMPLES: Record<Block["type"], string> = {
  text: "Make this a bulleted list",
  heading: "Make this shorter",
  image: "Wrap the text round this photo",
  montage: "Put the widest photo first",
  video: "Add a caption saying what this shows",
  sponsor: "Move this to the foot of the page",
};
import type { SendResult } from "./assistant/use-assistant-chat";

// One block in the editor canvas: the themed BlockView (editable) wrapped in the
// editing chrome — a faint hover outline, a darker selected outline, a left
// drag handle for reordering, and the selected block's type label + controls.
// Reordering uses dnd-kit, so the other blocks slide out of the way as you drag.
/** Block kinds with a tool bar of their own; the rest show a type label. */
const BARRED = new Set([
  "image",
  "montage",
  "video",
  "sponsor",
  "text",
  "heading",
]);

export function EditorBlock({
  block,
  theme,
  cover,
  coverTitleRule = true,
  inColumn = false,
  selected,
  hinted = false,
  appearance,
  caret,
  issueId,
  images,
  sponsors,
  sponsorMap,
  overflowAt,
  fitsAlone = false,
  onSelect,
  onChange,
  onMove,
  moveTo,
  onRemove,
  onFlow,
  onFillPage,
  onRegisterImage,
  onAsk,
}: {
  block: Block;
  theme: LayoutTheme;
  cover?: boolean;
  /** The cover's title rule (#323); see BlockView. */
  coverTitleRule?: boolean;
  /** The block sits in a two-column band's column (aboard #23). */
  inColumn?: boolean;
  selected: boolean;
  /** A layout warning in the inspector is pointing at this block. */
  hinted?: boolean;
  /** What this block paints with on a cover (drives the text format bar). */
  appearance?: Required<CoverAppearance>;
  /** Caret colour that contrasts with what sits behind the words (covers). */
  caret?: string;
  issueId: string;
  images: ImageMap;
  sponsors: SponsorListItem[];
  sponsorMap: SponsorMap;
  /** Where the page ends within this block, when it runs past the page. */
  overflowAt?: number;
  /** Whether this block would fit on a page of its own — i.e. moving it helps. */
  fitsAlone?: boolean;
  onSelect: () => void;
  onChange: (patch: BlockPatch) => void;
  onMove: (dir: -1 | 1) => void;
  moveTo?: MoveToPage;
  onRemove: () => void;
  onFlow: () => void;
  /** Set this image to fill the whole page (issue #227). */
  onFillPage: (align: PageAlign) => void;
  onRegisterImage: (imageId: string, image: ResolvedImage) => void;
  /** The assistant's Ask (#311): absent while it's off, on drafts' covers and published issues. */
  onAsk?: (text: string) => Promise<SendResult>;
}) {
  // Headings, text and photos on a cover are cover items: side tools and, for
  // the two with words, the floating format bar.
  const coverItem = cover && ["heading", "text", "image"].includes(block.type);
  const placement =
    ("coverPlacement" in block && block.coverPlacement) ||
    DEFAULT_COVER_PLACEMENT;
  // Unlocked (v14): dragged and nudged to its own spot, out of the sortable.
  const free = Boolean(coverItem && placement.free);
  const freeDrag = useCoverFreeDrag(block.id, placement, (coverPlacement) =>
    onChange({ coverPlacement }),
  );
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useCoverSortable(
    block.id,
    Boolean(cover),
    Boolean(cover && (isFillPage(block) || free)),
  );

  // A floated (inline left/right) picture is an earlier sibling than the text
  // that wraps it, so the text block's box paints on top and swallows clicks on
  // the picture. Lift the floated picture above the wrapping text so it stays
  // selectable (and its hover ring isn't hidden behind the text box).
  const floated = isFloatedPicture(block) && !inColumn;

  // A full-bleed photo covers the page, so its chrome moves inside the page and
  // scales from its own top edge rather than hanging off the top-left corner.
  const bleed = isFillPage(block);

  // What the marker offers once this block is flagged (#93). Body text with more
  // than one top-level node is split at a node boundary; anything else moves
  // whole, but only when it would actually fit on a page of its own. A block
  // taller than a whole page is marked and left alone — v1 never cuts inside a
  // paragraph, and never resizes an image to make it fit.
  const overflowing = overflowAt !== undefined;
  const splittable =
    block.type === "text" && !cover && richDocBlocks(block.text).length > 1;
  const overflowAction = !overflowing
    ? undefined
    : cover
      ? {
          note: "Cover content overflows — shorten or remove blocks",
          label: undefined,
        }
      : splittable
        ? { note: "Text overflows this page", label: "Flow onto next page" }
        : fitsAlone
          ? { note: "Overflows this page", label: "Move to next page" }
          : { note: "Taller than a whole page", label: undefined };

  // The last control in the block's own bar, after a rule; beside a bare type
  // label, without one. Not on a full-page photo or a cover's background.
  const ask =
    selected && onAsk && !bleed ? (
      <AskControl
        onSend={onAsk}
        divider={BARRED.has(block.type)}
        placeholder={ASK_EXAMPLES[block.type]}
      />
    ) : null;

  return (
    <div
      ref={setNodeRef}
      // Marks block content so the canvas pan-drag skips it (the block stays
      // selectable, editable and draggable); see onPanDown in editor.tsx.
      data-editor-block
      data-block-id={block.id}
      data-cover-sponsor={block.type === "sponsor" || undefined}
      data-cover-background={(cover && bleed) || undefined}
      style={{
        ...blockFlowStyle(block, cover, inColumn),
        ...(floated && !isDragging ? { zIndex: 5 } : {}),
        // Its side controls reach across the gutter; keep them above the
        // other column, which comes later in the page and would take the click.
        ...(inColumn && selected && !isDragging ? { zIndex: 10 } : {}),
        caretColor: caret,
        // dnd-kit moves in screen px; the page is scaled, so convert.
        transform: cover ? undefined : coverDragTransform(transform),
        transition: cover ? undefined : transition,
      }}
      // A photo has no words to click into: its whole face drags it once unlocked.
      {...(free && block.type === "image" ? freeDrag.pointer : {})}
      onClick={(e) => {
        // Keep the click from reaching the canvas, which deselects.
        e.stopPropagation();
        onSelect();
      }}
      onFocus={onSelect}
      // A box-shadow "ring" (not outline) so the gap to the text is stable and
      // hover/selected states are pure CSS. The inner page-coloured ring is the
      // breathing room; the outer ring is the visible line.
      className={`group relative cursor-pointer rounded-sm transition-[box-shadow] ${
        isDragging || freeDrag.dragging
          ? "z-30 [box-shadow:0_0_0_2px_var(--color-accent),0_12px_28px_rgba(40,36,28,0.22)]"
          : hinted
            ? "[box-shadow:0_0_0_6px_var(--color-page),0_0_0_8px_var(--color-warn)]"
            : selected
              ? "[box-shadow:0_0_0_6px_var(--color-page),0_0_0_8px_var(--color-accent)]"
              : "hover:[box-shadow:0_0_0_6px_var(--color-page),0_0_0_8px_var(--color-hair)]"
      }`}
    >
      {!(cover && bleed) && (
        <button
          type="button"
          ref={setActivatorNodeRef}
          {...(free ? freeDrag.handlers : { ...attributes, ...listeners })}
          title={free ? FREE_HANDLE : "Drag to reorder"}
          aria-label={free ? FREE_HANDLE : "Drag to reorder"}
          className={`border-hair-warm absolute z-10 flex h-7 w-6 touch-none items-center justify-center rounded-[5px] border bg-white text-muted transition-opacity ${free ? "cursor-move" : "cursor-grab active:cursor-grabbing"} ${
            bleed ? "top-2.5 left-2" : "top-1/2 -left-9 -translate-y-1/2"
          } ${selected ? "opacity-100" : "opacity-0 group-hover:opacity-100"}`}
        >
          <Icon name="grip" size={15} />
        </button>
      )}

      {freeDrag.overlay}
      {coverItem && (
        <CoverItemTools
          selected={selected}
          bleed={bleed}
          free={free}
          onLock={
            bleed
              ? undefined
              : () => {
                  onChange({
                    coverPlacement: free
                      ? lockAtRest(block.id, placement)
                      : unlockAtRest(block.id, placement),
                  });
                  focusHandleSoon(block.id);
                }
          }
          onMove={onMove}
          onLayer={
            bleed
              ? undefined
              : (dir) =>
                  onChange({ coverPlacement: nudgeLayer(placement, dir) })
          }
          onRemove={onRemove}
        />
      )}
      {coverItem && selected && (
        <CoverBlockBar
          type={block.type}
          appearance={appearance}
          onAsk={bleed ? undefined : onAsk}
        />
      )}
      {selected && !coverItem && (
        <EditorBlockBar
          // A cover's bar carries the placement its hook wrote; start afresh.
          key={cover ? "cover" : "page"}
          block={block}
          cover={cover}
          bleed={bleed}
          issueId={issueId}
          images={images}
          sponsors={sponsors}
          ask={ask}
          onChange={onChange}
          onMove={onMove}
          moveTo={cover || bleed ? undefined : moveTo}
          onRemove={onRemove}
          onFillPage={onFillPage}
          onRegisterImage={onRegisterImage}
        />
      )}

      {block.type === "text" && !cover ? (
        <RichTextEditor
          value={block.text}
          size={block.size ?? "m"}
          align={block.align}
          column={block.column}
          selected={selected}
          onChange={onChange}
          afterToolbar={ask}
        />
      ) : (
        <BlockView
          block={block}
          theme={theme}
          edit={{
            onChange,
            coverText:
              cover && (block.type === "heading" || block.type === "text")
                ? (field, text, label) => (
                    <CoverTextEditor
                      id={block.id}
                      holdKey={`${block.id}:${field}`}
                      font={blockFontContext(field)}
                      fitLines={
                        appearance?.panel && appearance.panelShape === "text"
                      }
                      maxLength={block.type === "heading" ? 300 : 8000}
                      text={text}
                      doc={block.coverPlacement?.richText?.[field]}
                      label={label}
                      onChange={(value, doc) =>
                        onChange({
                          [field]: value,
                          coverPlacement: {
                            ...(block.coverPlacement ??
                              DEFAULT_COVER_PLACEMENT),
                            richText: {
                              ...block.coverPlacement?.richText,
                              [field]: doc,
                            },
                          },
                        })
                      }
                    />
                  )
                : undefined,
          }}
          images={images}
          sponsors={sponsorMap}
          variant={cover ? "cover" : undefined}
          coverTitleRule={coverTitleRule}
        />
      )}

      {overflowAt !== undefined && overflowAction && (
        <OverflowNotice
          top={overflowAt}
          note={overflowAction.note}
          action={
            overflowAction.label
              ? { label: overflowAction.label, onClick: onFlow }
              : undefined
          }
        />
      )}
    </div>
  );
}
