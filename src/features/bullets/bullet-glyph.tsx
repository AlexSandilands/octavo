import type { CSSProperties } from "react";
import { presetUrl, type ListBullet } from "@/lib/bullets";
import type { ResolvedImage } from "@/lib/images";

// One bullet drawn at a fixed size, for menus and the library list: a preset
// masked in the current colour, or an image. Absent is the disc.
export function BulletGlyph({
  bullet,
  image,
  size = 16,
}: {
  bullet?: ListBullet;
  /** The image an image bullet shows. */
  image?: ResolvedImage;
  size?: number;
}) {
  const box: CSSProperties = { width: size, height: size };
  if (bullet?.kind === "image") {
    return image ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={image.url}
        alt=""
        aria-hidden
        className="flex-none object-contain"
        style={box}
      />
    ) : (
      <span aria-hidden className="flex-none" style={box} />
    );
  }
  const mask = `url("${presetUrl(bullet?.preset ?? "disc")}") center / contain no-repeat`;
  return (
    <span
      aria-hidden
      className="flex-none bg-current"
      style={{ ...box, mask, WebkitMask: mask }}
    />
  );
}
