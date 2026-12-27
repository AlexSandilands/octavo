import { Fragment, type CSSProperties, type ReactNode } from "react";
import { externalHref } from "@/lib/rich-text";
import { paintStyle } from "@/lib/text-paint";
import { colorCss } from "@/lib/cover-appearance";
import { bulletListProps, fromMap } from "@/lib/bullets";
import type { ImageMap } from "@/lib/images";
import {
  stringToDoc,
  type ListItem,
  type RichBlock,
  type RichInline,
  type RichMark,
  type RichTextNode,
  type RichTextValue,
} from "@/lib/rich-text-doc";

// Renders a body-text block's stored value (structured doc from content v3, or a
// legacy plain-text/HTML string) as React elements — the replacement for the old
// `dangerouslySetInnerHTML` + regex-sanitiser path. Text is escaped by React, so
// there is no XSS surface: the only elements emitted are the fixed themed tag set
// below, and link hrefs are re-validated through `externalHref` (an unsafe one
// renders as plain text). Server-safe, no client deps — shared by both readers,
// the cover thumb and the PDF path. Wrap it in a `.rich-text` container for the
// shared paragraph/list/link styling (see globals.css). `anchors={false}` sets
// links as plain text, for a render that sits inside its own link or button.
// `images` resolves image bullets (content v13); without it they draw the disc.
// `trimBlanks` keeps a form blank (a run of underscores) to one line no wider
// than the column — the phone reader's, where the page's own width doesn't hold.
export function RichText({
  value,
  anchors = true,
  images,
  trimBlanks = false,
}: {
  value: RichTextValue;
  anchors?: boolean;
  images?: ImageMap;
  trimBlanks?: boolean;
}) {
  const doc = typeof value === "string" ? stringToDoc(value) : value;
  const ctx = { anchors, images, trimBlanks };
  return <>{doc.content.map((block, i) => renderBlock(block, i, ctx))}</>;
}

type Ctx = { anchors: boolean; images?: ImageMap; trimBlanks: boolean };

function renderBlock(block: RichBlock, key: number, ctx: Ctx): ReactNode {
  switch (block.type) {
    case "paragraph":
      return <p key={key}>{renderInline(block.content, ctx)}</p>;
    case "bulletList": {
      const props = bulletListProps(block.attrs, fromMap(ctx.images));
      return (
        <ul key={key} {...props}>
          {renderItems(block.content, ctx, props["data-bullet"] === "mask")}
        </ul>
      );
    }
    case "orderedList":
      return <ol key={key}>{renderItems(block.content, ctx, false)}</ol>;
  }
}

function renderItems(items: ListItem[], ctx: Ctx, masked: boolean): ReactNode {
  return items.map((li, i) => (
    <li key={i} style={masked ? leadColor(li) : undefined}>
      {li.content.map((b, j) => renderBlock(b, j, ctx))}
    </li>
  ));
}

// A drawn bullet takes the colour of the words its item opens with (v11 paint).
function leadColor(item: ListItem): CSSProperties | undefined {
  const first = item.content[0];
  const run = first?.type === "paragraph" ? first.content?.[0] : undefined;
  const paint =
    run?.type === "text"
      ? run.marks?.find((m) => m.type === "paint")
      : undefined;
  const color = paint?.type === "paint" ? paint.attrs.color : undefined;
  return color
    ? ({ "--bullet-color": colorCss(color) } as CSSProperties)
    : undefined;
}

function renderInline(content: RichInline[] | undefined, ctx: Ctx): ReactNode {
  return (content ?? []).map((node, i) =>
    node.type === "hardBreak" ? <br key={i} /> : renderText(node, i, ctx),
  );
}

function renderText(node: RichTextNode, key: number, ctx: Ctx): ReactNode {
  // Wrap so the first mark in the array is the outermost element, mirroring the
  // source nesting order (Tiptap's stored order; a legacy <strong><em> parses to
  // [bold, italic]). Nested inline formatting is visually order-independent, but
  // matching the order keeps output identical to the pre-v3 render.
  const marks = node.marks ?? [];
  let el: ReactNode = ctx.trimBlanks ? trimmedBlanks(node.text) : node.text;
  for (let k = marks.length - 1; k >= 0; k--)
    el = wrapMark(marks[k]!, el, ctx.anchors);
  return <Fragment key={key}>{el}</Fragment>;
}

// Five or more: a date's "__/__/____" is short enough to wrap as text. The
// capture group keeps the runs, at the odd indices.
function trimmedBlanks(text: string): ReactNode {
  const parts = text.split(/(_{5,})/);
  if (parts.length === 1) return text;
  return parts.map((part, i) =>
    i % 2 ? (
      <span key={i} className="form-blank">
        {part}
      </span>
    ) : (
      part
    ),
  );
}

function wrapMark(
  mark: RichMark,
  child: ReactNode,
  anchors: boolean,
): ReactNode {
  switch (mark.type) {
    case "bold":
      return <strong>{child}</strong>;
    case "italic":
      return <em>{child}</em>;
    case "underline":
      return <u>{child}</u>;
    case "strike":
      return <s>{child}</s>;
    case "paint":
      // Values were checked on save; paintStyle maps them to palette vars/fonts.
      return <span style={paintStyle(mark.attrs)}>{child}</span>;
    case "link": {
      // Re-validate at render too (defence in depth): stored data is already
      // normalised on save, but reads are not re-parsed, so an unsafe href here
      // renders as plain text rather than a live link.
      const href = anchors ? externalHref(mark.attrs.href) : null;
      return href ? (
        <a href={href} target="_blank" rel="noopener noreferrer nofollow">
          {child}
        </a>
      ) : (
        child
      );
    }
  }
}
