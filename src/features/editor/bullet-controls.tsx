"use client";

import type { Editor } from "@tiptap/react";
import { MenuSelect, type MenuSelectItem } from "@/components/menu-select";
import {
  BULLET_SIZES,
  BULLET_SIZE_LABELS,
  cleanBulletAttrs,
  type BulletSize,
} from "@/lib/bullets";
import {
  bulletFromKey,
  keyOfBullet,
  type BulletKey,
} from "@/lib/bullet-library";
import { BulletGlyph } from "@/features/bullets/bullet-glyph";
import {
  bulletKeyLabel,
  bulletMenuItems,
} from "@/features/bullets/bullet-menu-items";
import { innermostIn } from "./bullet-list-node";
import { useBulletChoices } from "./bullet-choices";

const SIZE_ITEMS: MenuSelectItem<BulletSize>[] = BULLET_SIZES.map((size) => ({
  key: size,
  value: size,
  content: BULLET_SIZE_LABELS[size],
}));

// Beside the Bullet list toggle while the caret is in a bullet list: the
// list's bullet (the presets, then the club's library, each drawn) and its
// size. One bullet per list; a nested list keeps its own.
export function BulletControls({ editor }: { editor: Editor }) {
  const { library, images } = useBulletChoices();
  const list = innermostIn(editor.state.selection);
  if (!list) return null;
  const attrs = cleanBulletAttrs(list.node.attrs);
  const bullet = attrs?.bullet;
  const key = keyOfBullet(bullet, library);
  const picture =
    bullet?.kind === "image"
      ? (images[bullet.imageId] ??
        library.find((b) => b.imageId === bullet.imageId)?.image)
      : undefined;
  // An image no library entry holds (deleted, or imported) still shows checked.
  const extra =
    key.startsWith("image:") && picture ? { key, url: picture.url } : undefined;
  const size = attrs?.size ?? "m";
  const name = extra ? "Picture" : bulletKeyLabel(key, library);

  return (
    // Presses in the portalled menus reach the canvas through React, which
    // would start a pan and deselect the block; stop them here.
    <div
      onPointerDown={(e) => e.stopPropagation()}
      className="flex items-center gap-1.5"
    >
      <MenuSelect<BulletKey>
        portal
        returnFocusOnSelect={false}
        size="bar"
        label=""
        current=""
        ariaLabel="List bullet"
        triggerLabel={`List bullet: ${name}`}
        icon={<BulletGlyph bullet={bullet} image={picture} size={14} />}
        items={bulletMenuItems(library, extra)}
        value={key}
        onSelect={(next) => {
          // Picking a library entry again takes up its size as it is now.
          if (next !== key || library.some((b) => b.id === next))
            editor.chain().setListBullet(bulletFromKey(next, library)).run();
          refocus(editor);
        }}
      />
      <MenuSelect<BulletSize>
        portal
        returnFocusOnSelect={false}
        size="bar"
        label=""
        current={size.toUpperCase()}
        ariaLabel="Bullet size"
        triggerLabel={`Bullet size: ${BULLET_SIZE_LABELS[size]}`}
        items={SIZE_ITEMS}
        value={size}
        onSelect={(next) => {
          editor.chain().setListBulletSize(next).run();
          refocus(editor);
        }}
      />
    </div>
  );
}

// Back to the words once the menu has gone, so typing carries on in the list.
// Tiptap's own focus() can land before the menu's item unmounts and lose it.
function refocus(editor: Editor) {
  setTimeout(() => {
    if (!editor.isDestroyed && !editor.view.hasFocus()) editor.view.focus();
  });
}
