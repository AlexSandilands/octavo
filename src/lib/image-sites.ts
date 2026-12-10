import type { Block, IssueContent, MontageItem } from "./blocks";
import type { CoverElement } from "./cover-elements";
import type { ListBullet } from "./bullets";
import type { BulletList, RichBlock } from "./rich-text-doc";

// The one traversal of every place a document references a stored image, shared
// by lib/images.ts and the import's rewrite. The union is discriminated, so a new
// member breaks the rewrite's switch rather than going unrewritten.
//
// Sites hold live references into the document they came from: a rewriter clones
// first and mutates what it is handed.

type ImageBlock = Extract<Block, { type: "image" }>;
type MontageBlock = Extract<Block, { type: "montage" }>;
type VideoBlock = Extract<Block, { type: "video" }>;
type LogoElement = Extract<CoverElement, { type: "logo" }>;
type StoryElement = Extract<CoverElement, { type: "story" }>;
type ImageBullet = Extract<ListBullet, { kind: "image" }>;

export type ImageSite =
  | { kind: "block"; block: ImageBlock }
  | { kind: "slide"; block: MontageBlock; item: MontageItem }
  | { kind: "poster"; block: VideoBlock }
  | { kind: "coverLogo"; element: LogoElement }
  | { kind: "bullet"; list: BulletList; bullet: ImageBullet }
  | { kind: "storyBullet"; element: StoryElement; bullet: ImageBullet };

export function* imageSites(
  content: Pick<IssueContent, "pages">,
): Generator<ImageSite> {
  for (const page of content.pages) {
    for (const element of page.coverElements ?? []) {
      if (element.type === "logo") yield { kind: "coverLogo", element };
      if (element.type === "story" && element.bullet?.kind === "image")
        yield { kind: "storyBullet", element, bullet: element.bullet };
    }
    for (const block of page.blocks) {
      if (block.type === "image") yield { kind: "block", block };
      if (block.type === "montage") {
        for (const item of block.items) yield { kind: "slide", block, item };
      }
      if (block.type === "video") yield { kind: "poster", block };
      if (block.type === "text" && typeof block.text !== "string")
        yield* bulletSites(block.text.content);
    }
  }
}

// Image bullets on body-text lists (content v13), nested lists included.
function* bulletSites(blocks: RichBlock[]): Generator<ImageSite> {
  for (const node of blocks) {
    if (node.type === "paragraph") continue;
    if (node.type === "bulletList" && node.attrs?.bullet?.kind === "image")
      yield { kind: "bullet", list: node, bullet: node.attrs.bullet };
    for (const item of node.content) yield* bulletSites(item.content);
  }
}

/** The image a site currently points at, if it points at one. */
export function siteImageId(site: ImageSite): string | undefined {
  switch (site.kind) {
    case "block":
      return site.block.imageId;
    case "slide":
      return site.item.imageId;
    case "poster":
      return site.block.posterImageId;
    case "coverLogo":
      return site.element.imageId;
    case "bullet":
    case "storyBullet":
      return site.bullet.imageId;
  }
}
