// Custom bullets on body-text lists (content v13, aboard #4), in memory: the
// list attrs through the save schema (bad values drop, the default stores as
// nothing), old documents unchanged, the image-site walk into nested lists, and
// the renderer's props. No database, no spend.
//   npx tsx --tsconfig scripts/tsconfig.json scripts/check-bullets.mts
import { CONTENT_VERSION, issueContentSchema } from "../src/lib/blocks";
import { richDocSchema, type RichDoc } from "../src/lib/rich-text-doc";
import { collectImageIds } from "../src/lib/images";
import { imageSites } from "../src/lib/image-sites";
import {
  BULLET_PRESETS,
  bulletListProps,
  cleanBulletAttrs,
  presetUrl,
  sameBullet,
} from "../src/lib/bullets";
import { carryBullets } from "../src/lib/rich-text-bullets";
import { richDocBlocks, sliceRichDoc } from "../src/lib/rich-text-split";
import { markdownToDoc } from "../src/lib/markdown-doc";
import { buildIssues } from "../src/db/seed-data";
import { SEED_IMAGES, type SeedImages } from "../src/db/seed/images";

let failures = 0;
const ok = (cond: unknown, msg: string) => {
  if (!cond) failures++;
  console.log(`${cond ? "ok" : "FAIL"} — ${msg}`);
};
const heading = (name: string) => console.log(`\n── ${name} `.padEnd(72, "─"));

const p = (text: string) => ({
  type: "paragraph",
  content: [{ type: "text", text }],
});
const item = (...content: unknown[]) => ({ type: "listItem", content });
const ul = (attrs: unknown, ...items: unknown[]) => ({
  type: "bulletList",
  ...(attrs === undefined ? {} : { attrs }),
  content: items,
});
const doc = (...content: unknown[]) => ({ type: "doc", content });
const parse = (d: unknown) => richDocSchema.parse(d) as RichDoc;
const listOf = (d: RichDoc, i = 0) =>
  d.content[i] as Extract<RichDoc["content"][number], { type: "bulletList" }>;
const pétanque = { kind: "image", imageId: "img-ball", scale: 90 };

heading("the content model");
ok(CONTENT_VERSION >= 13, "content version 13 or later");
{
  const plain = parse(doc(ul(undefined, item(p("One")))));
  ok(!("attrs" in listOf(plain)), "a list without attrs stays without");
  const nulls = parse(doc(ul({ bullet: null, size: null }, item(p("One")))));
  ok(!("attrs" in listOf(nulls)), "Tiptap's null attrs are dropped");
  const disc = parse(
    doc(ul({ bullet: { kind: "preset", preset: "disc" } }, item(p("One")))),
  );
  ok(!("attrs" in listOf(disc)), "the disc at medium stores as nothing");
  const diamond = parse(
    doc(
      ul(
        { bullet: { kind: "preset", preset: "diamond" }, size: "l" },
        item(p("One")),
      ),
    ),
  );
  ok(
    JSON.stringify(listOf(diamond).attrs) ===
      '{"bullet":{"kind":"preset","preset":"diamond"},"size":"l"}',
    "a preset and a size survive",
  );
  const image = parse(doc(ul({ bullet: pétanque }, item(p("One")))));
  ok(
    JSON.stringify(listOf(image).attrs?.bullet) === JSON.stringify(pétanque),
    "an image bullet survives with its scale",
  );
  for (const [bad, why] of [
    [{ bullet: { kind: "preset", preset: "skull" } }, "an unknown preset"],
    [
      { bullet: { kind: "image", imageId: "x", scale: 5 } },
      "a scale under the floor",
    ],
    [
      { bullet: { kind: "image", imageId: "x", scale: 80.5 } },
      "a fractional scale",
    ],
    [
      { bullet: { kind: "image", imageId: "", scale: 80 } },
      "an empty image id",
    ],
    [
      { bullet: { kind: "image", imageId: "x".repeat(65), scale: 80 } },
      "an over-long id",
    ],
    [{ bullet: "url(evil)" }, "a string bullet"],
    [{ size: "xl" }, "an unknown size"],
    [{ size: "m" }, "medium (the default)"],
    ["nonsense", "a string for attrs"],
  ] as const) {
    const out = parse(doc(ul(bad, item(p("One")))));
    ok(!("attrs" in listOf(out)), `${why} drops to the default`);
  }
  const mixed = parse(
    doc(
      ul(
        { bullet: { kind: "preset", preset: "nope" }, size: "s" },
        item(p("One")),
      ),
    ),
  );
  ok(
    JSON.stringify(listOf(mixed).attrs) === '{"size":"s"}',
    "a bad bullet drops while a good size stays",
  );
  const extra = cleanBulletAttrs({
    bullet: { kind: "image", imageId: "i", scale: 80, url: "x", bulletId: "b" },
  });
  ok(
    JSON.stringify(extra) ===
      '{"bullet":{"kind":"image","imageId":"i","scale":80}}',
    "unknown keys on a bullet are stripped",
  );
}

heading("nested lists");
{
  const nested = parse(
    doc(
      ul(
        { bullet: { kind: "preset", preset: "star" } },
        item(p("Outer"), ul({ bullet: pétanque }, item(p("Inner")))),
      ),
    ),
  );
  const inner = (
    listOf(nested).content[0]!.content[1] as ReturnType<typeof listOf>
  ).attrs?.bullet;
  ok(inner?.kind === "image", "a nested list keeps its own bullet");
  const page = {
    id: "p",
    blocks: [{ id: "t", type: "text", text: nested }],
  };
  ok(
    JSON.stringify(collectImageIds({ pages: [page] } as never)) ===
      '["img-ball"]',
    "collectImageIds finds an image bullet inside a nested list",
  );
  const sites = [...imageSites({ pages: [page] } as never)];
  ok(
    sites.length === 1 && sites[0]!.kind === "bullet",
    "imageSites yields one bullet site",
  );
  const legacy = {
    id: "p",
    blocks: [{ id: "t", type: "text", text: "<ul><li>x</li></ul>" }],
  };
  ok(
    collectImageIds({ pages: [legacy] } as never).length === 0,
    "a legacy string text block has no bullet sites",
  );
}

heading("older documents and the seed");
{
  // A v12 document's lists hold no attrs, and parse to none.
  const v12 = doc(p("Before"), ul(undefined, item(p("a")), item(p("b"))));
  ok(
    JSON.stringify(parse(v12)) === JSON.stringify(v12),
    "a v12 document parses byte-for-byte unchanged",
  );
  const issues = buildIssues(
    Object.fromEntries(SEED_IMAGES.map((s) => [s.key, s.key])) as SeedImages,
  );
  const bullets: string[] = [];
  for (const issue of issues) {
    const parsed = issueContentSchema.parse(issue.content);
    for (const page of parsed.pages)
      for (const block of page.blocks) {
        if (block.type !== "text" || typeof block.text === "string") continue;
        for (const n of block.text.content)
          if (n.type === "bulletList")
            bullets.push(JSON.stringify(n.attrs ?? null));
      }
  }
  ok(
    bullets.includes('{"bullet":{"kind":"preset","preset":"diamond"}}'),
    "the seed authors a diamond-bullet list (issue 1's fixtures)",
  );
}

heading("rendering props");
{
  const none = () => undefined;
  const found = (id: string) =>
    id === "img-ball"
      ? { url: "https://cdn.example/b.webp", width: 64, height: 64 }
      : undefined;
  ok(
    Object.keys(bulletListProps(undefined, none)).length === 0,
    "no attrs → no props (the browser's disc, as before)",
  );
  const diamond = bulletListProps(
    { bullet: { kind: "preset", preset: "diamond" } },
    none,
  );
  ok(diamond["data-bullet"] === "mask", "a preset draws as a mask");
  const style = diamond.style as Record<string, string>;
  ok(
    style["--bullet-mask"]?.startsWith('url("data:image/svg+xml,') &&
      style["--bullet-box"] === "0.62em",
    "the mask is our own SVG at the preset box",
  );
  const large = bulletListProps(
    { bullet: { kind: "preset", preset: "diamond" }, size: "l" },
    none,
  ).style as Record<string, string>;
  ok(large["--bullet-box"] === "0.837em", "Large scales the box");
  const img = bulletListProps({ bullet: pétanque as never }, found);
  ok(
    img["data-bullet"] === "image" &&
      (img.style as Record<string, string>)["--bullet-image"] ===
        'url("https://cdn.example/b.webp")' &&
      (img.style as Record<string, string>)["--bullet-box"] === "0.9em",
    "an image bullet resolves to its URL at its scale",
  );
  ok(
    Object.keys(bulletListProps({ bullet: pétanque as never }, none)).length ===
      0,
    "an image that can't be found falls back to the disc",
  );
  ok(
    BULLET_PRESETS.every((pr) => presetUrl(pr).length < 600),
    "every preset SVG is small",
  );
  ok(
    sameBullet(undefined, { kind: "preset", preset: "disc" }) &&
      !sameBullet(undefined, { kind: "preset", preset: "star" }) &&
      sameBullet(pétanque as never, { ...pétanque, scale: 120 } as never),
    "sameBullet: absent is the disc; an image is its image",
  );
}

heading("the split and the assistant's rewrite");
{
  const star = { bullet: { kind: "preset", preset: "star" } } as const;
  const two = parse(
    doc(p("Intro"), ul(star, item(p("a")), item(p("b"))), p("Outro")),
  );
  const tail = sliceRichDoc(richDocBlocks(two), 1, 3);
  ok(
    JSON.stringify(listOf(tail).attrs) === JSON.stringify(star),
    "a list flowed onto the next page keeps its bullet",
  );
  // set_text: markdown loses the bullet; carryBullets puts it back by position.
  const before = parse(
    doc(
      ul(star, item(p("one"), ul({ bullet: pétanque }, item(p("inner"))))),
      p("gap"),
      ul(undefined, item(p("plain"))),
    ),
  );
  const rewritten = markdownToDoc(
    "- one, reworded\n  - inner\n\ngap\n\n- plain\n\n- a brand new list?",
  ).doc;
  const diamond = { bullet: { kind: "preset", preset: "diamond" } } as const;
  const carried = carryBullets(before, rewritten, diamond);
  const attrsOf = (d: RichDoc) => {
    const out: unknown[] = [];
    const walk = (nodes: RichDoc["content"]) => {
      for (const n of nodes) {
        if (n.type === "paragraph") continue;
        if (n.type === "bulletList") out.push(n.attrs ?? null);
        for (const li of n.content) walk(li.content);
      }
    };
    walk(d.content);
    return JSON.stringify(out);
  };
  ok(
    attrsOf(carried) === JSON.stringify([star, { bullet: pétanque }, null]),
    "set_text keeps each list's bullet, nested ones included, in reading order",
  );
  const fresh = carryBullets(
    undefined,
    markdownToDoc("- new\n  - nested").doc,
    diamond,
  );
  ok(
    attrsOf(fresh) === JSON.stringify([diamond, null]),
    "new text's lists start with the default; a nested one with the disc",
  );
  ok(
    richDocSchema.safeParse(carried).success,
    "the carried doc passes the save schema",
  );
}

console.log(failures ? `\n${failures} FAILED` : "\nall ok");
process.exit(failures ? 1 : 0);
