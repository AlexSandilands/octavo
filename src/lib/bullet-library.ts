import type { ResolvedImage } from "./images";
import {
  BULLET_PRESETS,
  type BulletListAttrs,
  type BulletPreset,
  type ListBullet,
} from "./bullets";

// The bullet library's admin-list shape (aboard #4): an entry with its image
// resolved to a ready URL. The DB lookup lives in `server/bullets.ts`.
export type BulletListItem = {
  id: string;
  name: string;
  imageId: string;
  /** Default size, in percent of the text. */
  scale: number;
  image: ResolvedImage;
};

/** What a list stores when it takes this entry. */
export function libraryBullet(entry: BulletListItem): ListBullet {
  return { kind: "image", imageId: entry.imageId, scale: entry.scale };
}

// The magazine's default bullet (settings.default_bullet) and the editor's
// menu both name a choice by one string: a preset's name, or a library entry's
// id. Resolving one never fails — an entry since deleted reads as the disc.
export type BulletKey = string;

export function bulletFromKey(
  key: BulletKey,
  library: BulletListItem[],
): ListBullet | undefined {
  if ((BULLET_PRESETS as readonly string[]).includes(key))
    return key === "disc"
      ? undefined
      : { kind: "preset", preset: key as BulletPreset };
  const entry = library.find((b) => b.id === key);
  return entry ? libraryBullet(entry) : undefined;
}

/** The attrs a new list starts with: the magazine default, at medium. */
export function defaultListAttrs(
  key: BulletKey,
  library: BulletListItem[],
): BulletListAttrs | undefined {
  const bullet = bulletFromKey(key, library);
  return bullet ? { bullet } : undefined;
}

/** The menu key for a list's bullet; an image no entry holds keys by itself. */
export function keyOfBullet(
  bullet: ListBullet | undefined,
  library: BulletListItem[],
): BulletKey {
  if (!bullet) return "disc";
  if (bullet.kind === "preset") return bullet.preset;
  return (
    library.find((b) => b.imageId === bullet.imageId)?.id ??
    `image:${bullet.imageId}`
  );
}
