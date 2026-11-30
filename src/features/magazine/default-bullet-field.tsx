"use client";

import { MenuSelect } from "@/components/menu-select";
import { bulletFromKey, type BulletListItem } from "@/lib/bullet-library";
import { BulletGlyph } from "@/features/bullets/bullet-glyph";
import {
  bulletKeyLabel,
  bulletMenuItems,
} from "@/features/bullets/bullet-menu-items";

// The magazine's default bullet (aboard #4): what a new list starts with, by
// hand, from the assistant or from an imported PDF. Forward-only, like the
// default text size above it. A deleted library entry reads as the disc.
export function DefaultBulletField({
  value,
  bullets,
  onChange,
}: {
  value: string;
  bullets: BulletListItem[];
  onChange: (key: string) => void;
}) {
  const key =
    bulletFromKey(value, bullets) || value === "disc" ? value : "disc";
  const entry = bullets.find((b) => b.id === key);
  return (
    <>
      <div className="flex items-start">
        <MenuSelect
          label="New list bullet"
          current={bulletKeyLabel(key, bullets)}
          ariaLabel="Default bullet"
          icon={
            <BulletGlyph
              bullet={bulletFromKey(key, bullets)}
              image={entry?.image}
            />
          }
          items={bulletMenuItems(bullets)}
          value={key}
          onSelect={onChange}
          size="md"
        />
      </div>
      <p className="text-faint2 font-sans text-[12px] leading-relaxed">
        The bullet a new list starts with. Lists already in an issue keep
        theirs, and any list can be given another bullet in the editor. Add your
        own pictures under Bullets below.
      </p>
    </>
  );
}
