// A cover Story's optional marker (#322), in memory: the schema keeps an
// explicit disc and refuses a bad one, an unmarked Story renders exactly as
// before, a marked one wraps each entry with its marker (a preset masked, a
// picture drawn, a missing picture as the disc), image sites see the picture,
// and the assistant's add_story / style_cover_item set, clear and refuse it.
//   npx tsx --tsconfig scripts/tsconfig.json scripts/check-cover-story-markers.mts
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  coverElementSchema,
  makeCoverElement,
  makeCoverStory,
  type CoverElement,
} from "../src/lib/cover-elements";
import { collectImageIds } from "../src/lib/images";
import { imageSites } from "../src/lib/image-sites";
import { CoverElementView } from "../src/features/blocks/cover-element-view";
import { coverView } from "../src/features/editor/assistant/cover-view";
import type { AssistantIssue } from "../src/features/editor/assistant/issue-context";
import * as h from "./fixtures/assistant/tools-harness.mts";

const { ok, heading } = h;
type Story = Extract<CoverElement, { type: "story" }>;

heading("schema");
const plain: Story = {
  ...makeCoverElement("story"),
  items: [
    { ...makeCoverStory(), title: "Racing at dusk" },
    { ...makeCoverStory(), title: "New boats", description: "Two arrive." },
  ],
};
const disc = coverElementSchema.parse({
  ...plain,
  bullet: { kind: "preset", preset: "disc" },
});
ok(
  disc.type === "story" && disc.bullet?.kind === "preset",
  "an explicit disc is kept (absent means no marker)",
);
ok(
  !coverElementSchema.safeParse({
    ...plain,
    bullet: { kind: "preset", preset: "heart" },
  }).success,
  "an unknown preset is refused",
);
ok(
  !coverElementSchema.safeParse({
    ...plain,
    bullet: { kind: "image", imageId: "x", scale: 10 },
  }).success,
  "a picture scale under the library's floor is refused",
);

heading("rendering");
const images = { "img-boule": { url: "/boule.webp", width: 64, height: 64 } };
const render = (element: Story) =>
  renderToStaticMarkup(createElement(CoverElementView, { element, images }));
const off = render(plain);
ok(!off.includes("cover-story-entry"), "no marker: no wrapper");
ok(
  off.includes('<ol class="cover-story-list"><li><h3'),
  "no marker: entries render as before",
);
const preset = render({
  ...plain,
  bullet: { kind: "preset", preset: "star" },
  bulletSize: "l",
});
ok(
  (preset.match(/data-marker="mask"/g) ?? []).length === 2,
  "a preset marks every entry, masked",
);
ok(preset.includes('data-first="headline"'), "centred on the headline row");
const picture = render({
  ...plain,
  bullet: { kind: "image", imageId: "img-boule", scale: 90 },
});
ok(
  picture.includes('data-marker="image"') && picture.includes("/boule.webp"),
  "a picture marker draws its image",
);
const missing = render({
  ...plain,
  bullet: { kind: "image", imageId: "gone", scale: 90 },
});
ok(
  missing.includes('data-marker="mask"'),
  "a picture that can't be found reads as the disc",
);
const lone = render({
  ...plain,
  items: [{ ...makeCoverStory(), title: "", description: "Only words." }],
  bullet: { kind: "preset", preset: "dash" },
});
ok(
  lone.includes('data-first="description"') && !lone.includes("<ol"),
  "a one-item Story is marked too, on its first line",
);

// In the editor an empty headline still shows its field; the marker leads the
// description, as the reader does, rather than the blank headline.
const editing = renderToStaticMarkup(
  createElement(CoverElementView, {
    element: {
      ...plain,
      items: [{ ...makeCoverStory(), title: "", description: "Only words." }],
      bullet: { kind: "preset", preset: "dash" },
    },
    images,
    editing: true,
    renderText: (field: string) => createElement("span", null, field),
  }),
);
ok(
  /class="cover-story-description" data-marker-lead="editor"|data-marker-lead="editor"[^>]*class="cover-story-description"/.test(
    editing,
  ) &&
    !/data-marker-lead="editor"[^>]*class="cover-story-headline"/.test(editing),
  "the editor leads the description when the headline is empty",
);

heading("image sites");
const pageWith = (el: Story) => ({
  version: 13,
  pages: [{ id: "c", cover: true, blocks: [], coverElements: [el] }],
});
const marked = pageWith({
  ...plain,
  bullet: { kind: "image", imageId: "img-boule", scale: 90 },
});
ok(
  [...imageSites(marked as never)].some((s) => s.kind === "storyBullet"),
  "imageSites yields the Story's picture",
);
ok(
  collectImageIds(marked as never).includes("img-boule"),
  "so the reference scan keeps it alive",
);

heading("assistant: add_story / style_cover_item");
{
  const lead = h.headingBlock("The twilight league");
  const x = h.harness([{ ...h.cover }, h.page(lead)]);
  const bullets = [{ name: "Boule", imageId: "img-boule", scale: 90 }];
  const run = (name: string, input: unknown) =>
    x.executor.run(name, input, { ...h.call, bullets });
  const added = await run("add_story", {
    items: [{ headingId: lead.id }],
    marker: "Boule",
    markerSize: "s",
  });
  const story = () =>
    x.pages[0]!.coverElements!.find((e) => e.type === "story") as Story;
  ok(
    !added.text.startsWith("Error") &&
      story().bullet?.kind === "image" &&
      story().bulletSize === "s",
    `add_story takes a library picture: ${added.text.slice(0, 60)}`,
  );
  const ctx = {
    pages: x.pages,
    logos: [],
    bullets,
    coverTools: "style",
  } as unknown as AssistantIssue;
  const view = coverView(ctx, 1, x.pages[0]!);
  ok(
    view.includes('marker "Boule" s') &&
      view.includes('Bullet pictures a story\'s marker can use: "Boule"'),
    "the cover view reports the marker and lists the pictures",
  );
  await run("style_cover_item", { id: story().id, marker: "Check" });
  ok(
    story().bullet?.kind === "preset" && story().bulletSize === "s",
    "style_cover_item swaps it for a shape and keeps the size",
  );
  await run("style_cover_item", { id: story().id, marker: "none" });
  ok(
    !story().bullet && !story().bulletSize,
    "marker none clears it, and the size",
  );
  const wrong = await run("style_cover_item", {
    id: story().id,
    marker: "Heart",
  });
  ok(wrong.text.includes('no marker is called "Heart"'), wrong.text);
  await run("add_details", { text: "Spring" });
  const details = x.pages[0]!.coverElements!.find((e) => e.type === "details")!;
  const refused = await run("style_cover_item", {
    id: details.id,
    marker: "disc",
  });
  ok(refused.text.includes("only a story takes a marker"), refused.text);
}

if (h.failures) {
  console.error(`\n${h.failures} check(s) failed.`);
  process.exit(1);
}
console.log("\nAll cover Story marker checks passed.");
