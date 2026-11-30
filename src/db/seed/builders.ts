// Shared types + terse block builders for the seed issues (see ./issue-01.ts …).
// Keeping these here lets each issue file read like an outline and stay short.
import {
  CONTENT_VERSION,
  MONTAGE_DEFAULT_INTERVAL,
  type Block,
  type HeadingLevel,
  type ImageAlign,
  type IssueContent,
  type Page,
  type TextSize,
  type TextAlign,
} from "../../lib/blocks";
import { stringToDoc } from "../../lib/rich-text-doc";
import type { TextPaint } from "../../lib/text-paint";
import type { BulletListAttrs } from "../../lib/bullets";

const id = () => crypto.randomUUID();

export const H = (title: string, kicker = "", level?: HeadingLevel): Block => ({
  id: id(),
  type: "heading",
  kicker,
  title,
  level,
});
// Body text, authored in the v3 shape the editor produces: a structured
// rich-text doc (stringToDoc turns the plain seed prose into one paragraph), so
// a fresh database exercises the same render path as real edited content — not
// the legacy string fallback (issue #36). The deliberately legacy-shaped blocks
// below (Traw/Thtml) keep the permanent v1/v2 fallback + migration script under
// ambient coverage.
export const T = (text: string, size?: TextSize, align?: TextAlign): Block => ({
  id: id(),
  type: "text",
  text: stringToDoc(text),
  size,
  align,
});
// Content v12: body text in one column of a two-column band.
export const Tc = (
  column: "left" | "right",
  text: string,
  size?: TextSize,
): Block => ({
  ...(T(text, size) as Extract<Block, { type: "text" }>),
  column,
});
// Content v11: a heading whose title has its own colour/typeface, and body text
// with one painted run (`before` + `words` + `after`, one paragraph).
export const Hp = (title: string, paint: TextPaint, level?: HeadingLevel) => ({
  ...(H(title, "", level) as Extract<Block, { type: "heading" }>),
  paint,
});
export const Tp = (
  before: string,
  words: string,
  after: string,
  paint: TextPaint,
  size?: TextSize,
): Block => ({
  id: id(),
  type: "text",
  text: {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [
          { type: "text", text: before },
          {
            type: "text",
            text: words,
            marks: [{ type: "paint", attrs: paint }],
          },
          { type: "text", text: after },
        ],
      },
    ],
  },
  size,
});
// Content v13: an intro paragraph over a bullet list with its own bullet.
export const Tlist = (
  intro: string,
  items: string[],
  attrs: BulletListAttrs,
  size?: TextSize,
): Block => ({
  id: id(),
  type: "text",
  text: {
    type: "doc",
    content: [
      { type: "paragraph", content: [{ type: "text", text: intro }] },
      {
        type: "bulletList",
        attrs,
        content: items.map((text) => ({
          type: "listItem",
          content: [{ type: "paragraph", content: [{ type: "text", text }] }],
        })),
      },
    ],
  },
  size,
});
// Legacy v1 body text: a stored *plain string* (pre-v3 shape). Kept for the one
// deliberate legacy page so the string→doc render fallback stays exercised.
export const Traw = (text: string, size?: TextSize): Block => ({
  id: id(),
  type: "text",
  text,
  size,
});
// Legacy v2 body text: a stored *constrained-HTML string* (the old rich editor's
// output). Renders through the same stringToDoc fallback as Traw.
export const Thtml = (html: string, size?: TextSize): Block => ({
  id: id(),
  type: "text",
  text: html,
  size,
});
export const Img = (
  imageId: string,
  opts: {
    caption?: string;
    /** Screen-reader description; the readers fall back to the caption. */
    alt?: string;
    /** "page-fill"/"page-fit" (content v6): the photo owns the whole page. */
    align?: ImageAlign;
    width?: number;
  } = {},
): Block => ({
  id: id(),
  type: "image",
  imageId,
  caption: opts.caption ?? "",
  alt: opts.alt,
  align: opts.align ?? "full",
  width: opts.width ?? 100,
});
// A montage (content v4): an ordered slide list that cross-fades in the readers
// and prints as its first image. Sizing/placement mirror Img, since a montage
// occupies the same kind of photo slot.
export const Mont = (
  slides: { image: string; alt: string; caption?: string }[],
  opts: {
    caption?: string;
    /** Seconds between cross-fades; 0 = manual only (MONTAGE_MANUAL). */
    interval?: number;
    align?: "full" | "left" | "right";
    width?: number;
  } = {},
): Extract<Block, { type: "montage" }> => ({
  id: id(),
  type: "montage",
  items: slides.map((s) => ({
    imageId: s.image,
    alt: s.alt,
    caption: s.caption ?? "",
  })),
  caption: opts.caption ?? "",
  interval: opts.interval ?? MONTAGE_DEFAULT_INTERVAL,
  align: opts.align ?? "full",
  width: opts.width ?? 100,
});
// A video (content v5): a YouTube video id plus the poster frame we hold
// ourselves, played behind a facade in the readers and printed as poster + link.
// Sizing/placement mirror Img, since a video occupies the same kind of slot.
//
// The id is a plausible fake — the seed is self-contained and must never reach
// the network, so nothing here resolves to a real video, and the poster is
// generated art like every other seed image. An admin pasting a real link in the
// editor is what captures a real poster.
export const Vid = (
  videoId: string,
  posterImageId: string,
  opts: {
    caption?: string;
    align?: "full" | "left" | "right";
    width?: number;
  } = {},
): Block => ({
  id: id(),
  type: "video",
  provider: "youtube",
  videoId,
  posterImageId,
  caption: opts.caption ?? "",
  align: opts.align ?? "full",
  width: opts.width ?? 100,
});
export const Spon = (name: string, href?: string): Block => ({
  id: id(),
  type: "sponsor",
  name,
  href,
});

export const page = (blocks: Block[]): Page => ({ id: id(), blocks });
export const cover = (blocks: Block[]): Page => ({
  id: id(),
  cover: true,
  blocks,
});

export type { SeedImages } from "./images";

// Every seeded issue is published, which is the only state a `number` means
// anything in (issue #270) — a draft would carry null.
export type SeedIssue = {
  number: number;
  title: string;
  theme: string;
  status: "published";
  publishedAt: Date;
  content: IssueContent;
};

export const mkIssue = (
  number: number,
  title: string,
  theme: string,
  date: string,
  pages: Page[],
): SeedIssue => ({
  number,
  title,
  theme,
  status: "published",
  publishedAt: new Date(date),
  content: { version: CONTENT_VERSION, pages },
});
