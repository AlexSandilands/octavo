import { textSizePx, type TextSize } from "@/lib/blocks";
import type { BulletListAttrs } from "@/lib/bullets";
import type { ImageMap } from "@/lib/images";
import type { RichDoc } from "@/lib/rich-text-doc";
import { RichText } from "@/features/blocks/rich-text";

// A sample paragraph over a short list, set by the page's own body-text
// renderer and styles, so a bullet is judged beside real words (aboard #4).
export function BulletSample({
  attrs,
  images,
  size = "m",
}: {
  attrs?: BulletListAttrs;
  images?: ImageMap;
  size?: TextSize;
}) {
  return (
    <div
      aria-hidden="true"
      className="bg-page text-body rich-text border-line rounded-lg border px-5 py-4 font-serif"
      style={{ fontSize: textSizePx(size), lineHeight: 1.62 }}
    >
      <RichText value={sampleDoc(attrs)} images={images} />
    </div>
  );
}

const ITEMS = [
  "Club doubles, first Saturday of the month",
  "Tuesday twilight, lights permitting",
  "Winter Doubles in June",
];

function sampleDoc(attrs?: BulletListAttrs): RichDoc {
  const text = (t: string) => [{ type: "text" as const, text: t }];
  return {
    type: "doc",
    content: [
      { type: "paragraph", content: text("The dates to hold this season:") },
      {
        type: "bulletList",
        ...(attrs && { attrs }),
        content: ITEMS.map((t) => ({
          type: "listItem",
          content: [{ type: "paragraph", content: text(t) }],
        })),
      },
    ],
  };
}
