import { z } from "zod";
import type { CSSProperties } from "react";
import type { ImageMap, ResolvedImage } from "./images";

// Custom bullets for body-text lists (content v13). A bullet list may carry a
// `bullet` — one of the presets below, drawn from our own SVG in the text's
// colour, or an uploaded image from the bullet library — and a `size`. One
// bullet per whole list; numbered lists are untouched. Absent attrs (every list
// before v13) render the browser's own disc, exactly as before.
//
// An image bullet keeps its `imageId` in the content, the way a cover logo
// does, so the readers resolve it through the issue's ImageMap and nothing at
// render time — or in a transfer, or after the library entry is deleted —
// needs the library. `scale` is the entry's size when it was chosen, in percent
// of the text size.

export const BULLET_PRESETS = [
  "disc",
  "circle",
  "square",
  "diamond",
  "chevron",
  "arrow",
  "check",
  "dash",
  "star",
] as const;
export type BulletPreset = (typeof BULLET_PRESETS)[number];

export type ListBullet =
  | { kind: "preset"; preset: BulletPreset }
  | { kind: "image"; imageId: string; scale: number };

export const BULLET_SIZES = ["s", "m", "l"] as const;
export type BulletSize = (typeof BULLET_SIZES)[number];

export type BulletListAttrs = { bullet?: ListBullet; size?: BulletSize };

export const BULLET_SIZE_LABELS: Record<BulletSize, string> = {
  s: "Small",
  m: "Medium",
  l: "Large",
};

// A per-list size scales the bullet's own default: a preset's, or the library
// entry's. Medium is the default and is stored as no size at all.
const SIZE_FACTOR: Record<BulletSize, number> = { s: 0.75, m: 1, l: 1.35 };

// A library entry's default size, in percent of the text size.
export const BULLET_SCALE_MIN = 40;
export const BULLET_SCALE_MAX = 200;
export const BULLET_SCALE_DEFAULT = 80;

// Every preset draws in one 24-unit box this many ems wide (the disc's
// 9-unit circle comes out at the browser's own disc size).
const PRESET_BOX_EM = 0.62;

const stroke = (d: string, width = 2.6) =>
  `<path d="${d}" fill="none" stroke="#000" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;

// Our own SVG (trusted, in code); used as a CSS mask filled with the text colour.
const PRESET_SVG: Record<BulletPreset, string> = {
  disc: `<circle cx="12" cy="12" r="4.6"/>`,
  circle: `<circle cx="12" cy="12" r="4" fill="none" stroke="#000" stroke-width="1.6"/>`,
  square: `<rect x="8" y="8" width="8" height="8"/>`,
  diamond: `<path d="M12 4.5 19.5 12 12 19.5 4.5 12z"/>`,
  chevron: stroke("M9 5.5 15.5 12 9 18.5"),
  arrow: stroke("M4.5 12h14M13 6.5l5.5 5.5-5.5 5.5", 2.4),
  check: stroke("M4.5 12.5l5 5 10-11"),
  dash: stroke("M5.5 12h13", 2.4),
  star: `<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9l-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z"/>`,
};

export const BULLET_PRESET_LABELS: Record<BulletPreset, string> = {
  disc: "Disc",
  circle: "Circle",
  square: "Square",
  diamond: "Diamond",
  chevron: "Chevron",
  arrow: "Arrow",
  check: "Check",
  dash: "Dash",
  star: "Star",
};

/** The preset's SVG as a data URL, for a CSS mask or an <img>. */
export function presetUrl(preset: BulletPreset): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">${PRESET_SVG[preset]}</svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

// --- Validation ---------------------------------------------------------------

const ID = z.string().min(1).max(64);
export const bulletPresetSchema = z.object({
  kind: z.literal("preset"),
  preset: z.enum(BULLET_PRESETS),
});
export const bulletImageSchema = z.object({
  kind: z.literal("image"),
  imageId: ID,
  scale: z.number().int().min(BULLET_SCALE_MIN).max(BULLET_SCALE_MAX),
});
export const listBulletSchema = z.discriminatedUnion("kind", [
  bulletPresetSchema,
  bulletImageSchema,
]);
export const bulletSizeSchema = z.enum(BULLET_SIZES);

// Lenient by design, like cleanPaint: a bad value drops to the default rather
// than failing the save. The default — a disc at medium — is stored as nothing,
// so a list that was never touched and one set back to the disc read alike.
export function cleanBulletAttrs(raw: unknown): BulletListAttrs | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const { bullet, size } = raw as { bullet?: unknown; size?: unknown };
  const out: BulletListAttrs = {};
  const preset = bulletPresetSchema.safeParse(bullet);
  if (preset.success && preset.data.preset !== "disc") out.bullet = preset.data;
  const image = bulletImageSchema.safeParse(bullet);
  if (image.success) out.bullet = image.data;
  if (size === "s" || size === "l") out.size = size;
  return out.bullet || out.size ? out : undefined;
}

export const DISC: ListBullet = { kind: "preset", preset: "disc" };

/** Two bullets are the same choice (the menu's check); absent is the disc. */
export function sameBullet(
  a: ListBullet = DISC,
  b: ListBullet = DISC,
): boolean {
  if (a.kind === "preset") return b.kind === "preset" && a.preset === b.preset;
  return b.kind === "image" && a.imageId === b.imageId;
}

// --- Rendering ----------------------------------------------------------------

/** The box a bullet is drawn in, in ems of the text. */
export function bulletBoxEm(attrs: BulletListAttrs): number {
  const base =
    attrs.bullet?.kind === "image" ? attrs.bullet.scale / 100 : PRESET_BOX_EM;
  return +(base * SIZE_FACTOR[attrs.size ?? "m"]).toFixed(3);
}

export type BulletListProps = {
  "data-bullet"?: "mask" | "image";
  style?: CSSProperties;
};

/**
 * The attributes a <ul> takes for its bullet, shared by the readers and the
 * editor. A list with no attrs, or an image bullet whose image can't be found,
 * gets none and keeps the browser's disc. globals.css draws the rest.
 */
export function bulletListProps(
  attrs: BulletListAttrs | undefined,
  image: (imageId: string) => ResolvedImage | undefined,
): BulletListProps {
  if (!attrs?.bullet && !attrs?.size) return {};
  const bullet = attrs.bullet ?? DISC;
  const box = `${bulletBoxEm(attrs)}em`;
  if (bullet.kind === "image") {
    const url = image(bullet.imageId)?.url;
    if (!url) return {};
    return {
      "data-bullet": "image",
      style: {
        "--bullet-box": box,
        "--bullet-image": `url(${JSON.stringify(url)})`,
      } as CSSProperties,
    };
  }
  return {
    "data-bullet": "mask",
    style: {
      "--bullet-box": box,
      "--bullet-mask": `url("${presetUrl(bullet.preset)}")`,
    } as CSSProperties,
  };
}

/** A resolver over an issue's ImageMap. */
export const fromMap =
  (images?: ImageMap) =>
  (imageId: string): ResolvedImage | undefined =>
    images?.[imageId];

/**
 * A cover Story's marker (#322): the list's own artwork and box (as a bare
 * number of ems, which the cover's CSS scales by the line it leads), but an
 * image whose picture can't be found falls back to the disc, not to nothing.
 */
export function storyMarkerProps(
  bullet: ListBullet,
  size: BulletSize | undefined,
  image: (imageId: string) => ResolvedImage | undefined,
): BulletListProps {
  const found = bullet.kind === "preset" || image(bullet.imageId)?.url;
  const attrs = { bullet: found ? bullet : DISC, size };
  const props = bulletListProps(attrs, image);
  return {
    ...props,
    style: {
      ...props.style,
      "--bullet-box-em": bulletBoxEm(attrs),
    } as CSSProperties,
  };
}
