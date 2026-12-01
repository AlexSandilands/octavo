import type { MenuSelectItem } from "@/components/menu-select";
import { BULLET_PRESETS, BULLET_PRESET_LABELS } from "@/lib/bullets";
import {
  libraryBullet,
  type BulletKey,
  type BulletListItem,
} from "@/lib/bullet-library";
import { BulletGlyph } from "./bullet-glyph";

// The bullet choices a menu lists, keyed as bullet-library.ts names them: the
// presets, then the club's library, each with its picture. `extra` lists an
// image the current list shows that no library entry holds any more.
export function bulletMenuItems(
  library: BulletListItem[],
  extra?: { key: BulletKey; url: string },
): MenuSelectItem<BulletKey>[] {
  return [
    ...BULLET_PRESETS.map((preset) => ({
      key: preset,
      value: preset as BulletKey,
      content: (
        <span className="flex items-center gap-2.5">
          <BulletGlyph bullet={{ kind: "preset", preset }} />
          {BULLET_PRESET_LABELS[preset]}
        </span>
      ),
    })),
    ...library.map((entry) => ({
      key: entry.id,
      value: entry.id,
      content: (
        <span className="flex min-w-0 items-center gap-2.5">
          <BulletGlyph
            bullet={libraryBullet(entry)}
            image={entry.image}
            size={20}
          />
          <span className="truncate">{entry.name}</span>
        </span>
      ),
    })),
    ...(extra
      ? [
          {
            key: extra.key,
            value: extra.key,
            content: (
              <span className="flex items-center gap-2.5">
                <BulletGlyph
                  bullet={{ kind: "image", imageId: "", scale: 100 }}
                  image={{ url: extra.url, width: null, height: null }}
                  size={20}
                />
                This list&rsquo;s picture
              </span>
            ),
          },
        ]
      : []),
  ];
}

/** The menu's name for a key. */
export function bulletKeyLabel(
  key: BulletKey,
  library: BulletListItem[],
): string {
  if ((BULLET_PRESETS as readonly string[]).includes(key))
    return BULLET_PRESET_LABELS[key as keyof typeof BULLET_PRESET_LABELS];
  return library.find((b) => b.id === key)?.name ?? "Picture";
}
