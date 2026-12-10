"use client";

import { MenuSelect } from "@/components/menu-select";
import {
  BULLET_PRESETS,
  BULLET_SIZES,
  BULLET_SIZE_LABELS,
  type BulletPreset,
  type ListBullet,
} from "@/lib/bullets";
import { keyOfBullet, libraryBullet } from "@/lib/bullet-library";
import type { CoverElement } from "@/lib/cover-elements";
import type { ResolvedImage } from "@/lib/images";
import { BulletGlyph } from "@/features/bullets/bullet-glyph";
import {
  bulletKeyLabel,
  bulletMenuItems,
} from "@/features/bullets/bullet-menu-items";
import { useBulletChoices } from "./bullet-choices";
import { Segments } from "./cover-segments";

type Story = Extract<CoverElement, { type: "story" }>;
const NONE = "none";

// A Story's optional marker beside each entry (#322): off, a preset, or a
// picture from the bullet library, which the Story keeps its own copy of.
export function CoverStoryMarker({
  element,
  onChange,
  onRegisterImage,
}: {
  element: Story;
  onChange: (value: CoverElement) => void;
  onRegisterImage: (id: string, image: ResolvedImage) => void;
}) {
  const { library, images } = useBulletChoices();
  const bullet = element.bullet;
  const key = bullet ? keyOfBullet(bullet, library) : NONE;
  const picture =
    bullet?.kind === "image"
      ? (images[bullet.imageId] ??
        library.find((b) => b.imageId === bullet.imageId)?.image)
      : undefined;
  // A picture no library entry holds (deleted, or imported) still shows checked.
  const extra =
    key.startsWith("image:") && picture ? { key, url: picture.url } : undefined;
  const name = !bullet
    ? "None"
    : extra
      ? "Picture"
      : bullet.kind === "preset" && bullet.preset === "disc"
        ? "Disc"
        : bulletKeyLabel(key, library);

  const choose = (next: string) => {
    if (next === NONE) {
      onChange({ ...element, bullet: undefined, bulletSize: undefined });
      return;
    }
    let chosen: ListBullet | undefined;
    if ((BULLET_PRESETS as readonly string[]).includes(next))
      chosen = { kind: "preset", preset: next as BulletPreset };
    else {
      const entry = library.find((b) => b.id === next);
      if (entry) {
        onRegisterImage(entry.imageId, entry.image);
        chosen = libraryBullet(entry);
      } else if (next === key) chosen = bullet;
    }
    if (chosen) onChange({ ...element, bullet: chosen });
  };

  return (
    <div className="space-y-3">
      <MenuSelect<string>
        portal
        label="Marker"
        current={name}
        ariaLabel="Story marker"
        icon={
          bullet ? (
            <BulletGlyph bullet={bullet} image={picture} size={14} />
          ) : undefined
        }
        value={key}
        className="w-full"
        menuClassName="w-full max-h-72 overflow-y-auto scrollbar-soft"
        items={[
          { key: NONE, value: NONE, content: "None" },
          ...bulletMenuItems(library, extra),
        ]}
        onSelect={choose}
      />
      {bullet && (
        <Segments
          label="Marker size"
          value={element.bulletSize ?? "m"}
          options={BULLET_SIZES.map((size) => ({
            value: size,
            label: BULLET_SIZE_LABELS[size],
          }))}
          onChange={(size) =>
            onChange({
              ...element,
              bulletSize: size === "m" ? undefined : size,
            })
          }
        />
      )}
    </div>
  );
}
