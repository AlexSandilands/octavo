// A cover Story's marker for the assistant (#322): named the way the model
// reads it — "none", a preset's name, or a bullet-library picture's name.
import {
  BULLET_PRESETS,
  type BulletPreset,
  type BulletSize,
  type ListBullet,
} from "@/lib/bullets";
import type { Page } from "@/lib/blocks";
import type { CoverElement } from "@/lib/cover-elements";
import { Refusal } from "./refusal";

export type MarkerPicture = { name: string; imageId: string; scale: number };
type Story = Extract<CoverElement, { type: "story" }>;

/** The bullet a marker name stands for; undefined is "none". */
export function resolveMarker(
  marker: string,
  pictures: readonly MarkerPicture[],
): ListBullet | undefined {
  const want = marker.trim().toLowerCase();
  if (want === "none") return undefined;
  if ((BULLET_PRESETS as readonly string[]).includes(want))
    return { kind: "preset", preset: want as BulletPreset };
  const picture = pictures.find((p) => p.name.toLowerCase() === want);
  if (!picture)
    throw new Refusal(
      `no marker is called "${marker}"; use none, a shape (${BULLET_PRESETS.join(", ")}) or a bullet picture's name as listed`,
    );
  return { kind: "image", imageId: picture.imageId, scale: picture.scale };
}

/** The story with the marker and size asked for; an absent one stays as it is. */
export function withMarker(
  el: Story,
  a: { marker?: string; markerSize?: BulletSize },
  pictures: readonly MarkerPicture[],
): Story {
  const next = { ...el };
  if (a.marker !== undefined) next.bullet = resolveMarker(a.marker, pictures);
  if (a.markerSize !== undefined)
    next.bulletSize = a.markerSize === "m" ? undefined : a.markerSize;
  if (!next.bullet) next.bulletSize = undefined;
  return next;
}

/** style_cover_item's marker on the story `id`; any other item is refused. */
export function markStory(
  page: Page,
  id: string,
  a: { marker?: string; markerSize?: BulletSize },
  pictures: readonly MarkerPicture[],
): Page {
  if (a.marker === undefined && a.markerSize === undefined) return page;
  const el = page.coverElements?.find((e) => e.id === id);
  if (el?.type !== "story") throw new Refusal("only a story takes a marker");
  return {
    ...page,
    coverElements: page.coverElements!.map((e) =>
      e === el ? withMarker(el, a, pictures) : e,
    ),
  };
}

/** The marker in the cover view's words, or nothing when there is none. */
export function markerText(
  el: Story,
  pictures: readonly MarkerPicture[],
): string {
  const b = el.bullet;
  if (!b) return "";
  const name =
    b.kind === "preset"
      ? b.preset
      : `"${pictures.find((p) => p.imageId === b.imageId)?.name ?? "picture"}"`;
  return ` · marker ${name}${el.bulletSize ? ` ${el.bulletSize}` : ""}`;
}
