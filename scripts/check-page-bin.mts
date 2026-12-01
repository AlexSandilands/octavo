// The page bin (aboard #5), in-process against the local database: what the
// save and restore paths bin, what they don't, the de-duplication, the prune,
// the image reference scan and the cascade. Every row it creates is removed.
// Run: npx tsx --tsconfig scripts/tsconfig.json scripts/check-page-bin.mts
import { existsSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";

for (const file of [".env.local", ".env"]) {
  if (existsSync(file)) process.loadEnvFile(file);
}

const { eq, sql } = await import("drizzle-orm");
const { db } = await import("../src/db/index.ts");
const { images, issues } = await import("../src/db/schema.ts");
const { deletedPages, issueVersions } =
  await import("../src/db/schema-versions.ts");
const { makeBlock, makePage, CONTENT_VERSION } =
  await import("../src/lib/blocks.ts");
const { PAGE_BIN_KEEP, PAGE_BIN_DAYS } = await import("../src/lib/page-bin.ts");
const { makeCoverElement } = await import("../src/lib/cover-elements.ts");
const { saveContentKeepingVersions, restoreVersion } =
  await import("../src/server/issue-versions.ts");
const { listBin } = await import("../src/server/page-bin.ts");
const { collectReferencedImageIds } =
  await import("../src/server/asset-cleanup.ts");
const { deleteIssues } = await import("../src/server/issues.ts");
type Page = import("../src/lib/blocks.ts").Page;

let failures = 0;
function ok(cond: boolean, label: string) {
  if (cond) console.log(`ok   ${label}`);
  else {
    failures += 1;
    console.error(`FAIL ${label}`);
  }
}

function pageWith(title: string, imageId?: string): Page {
  const page = makePage("blank");
  const heading = makeBlock("heading");
  if (heading.type === "heading") heading.title = title;
  page.blocks = [heading];
  if (imageId) page.blocks.push({ ...makeBlock("image"), imageId } as never);
  return page;
}

const imageId = randomUUID();
await db
  .insert(images)
  .values({ id: imageId, key: `check-page-bin/${imageId}.webp` });

const cover = makePage("cover-classic");
const p2 = pageWith("Two");
const p3 = pageWith("Three", imageId);
const p4 = pageWith("Four");
const empty = { ...makePage("blank"), blocks: [] };
const doc = (pages: Page[]) => ({ version: CONTENT_VERSION, pages });

const [issue] = await db
  .insert(issues)
  .values({
    title: "check-page-bin scratch",
    theme: "classic",
    status: "draft",
    content: doc([cover, p2, p3, p4, empty]),
  })
  .returning();
const issueId = issue!.id;
let revision = issue!.revision;

async function save(pages: Page[]) {
  const result = await saveContentKeepingVersions(
    issueId,
    doc(pages),
    revision,
  );
  if (!result.ok) throw new Error(`save failed: ${result.reason}`);
  revision = result.revision;
}
const binRows = () =>
  db.select().from(deletedPages).where(eq(deletedPages.issueId, issueId));

try {
  // Delete page 3 (and the empty page 5) in one save.
  await save([cover, p2, p4]);
  let rows = await binRows();
  ok(rows.length === 1, "one page binned; the empty page is not");
  const row = rows[0]!;
  ok(
    isDeepStrictEqual(row.page, p3),
    "the binned page is exactly the page as stored (jsonb orders keys)",
  );
  ok(row.afterPageId === p2.id, "it records the page it followed");
  ok(row.pageNumber === 3, "and its old page number (cover = 1)");

  let bin = await listBin(issueId);
  ok(bin.length === 1 && bin[0]!.page.id === p3.id, "listBin offers it");

  // The image only the binned page shows is still referenced.
  const referenced = await db.transaction((tx) =>
    collectReferencedImageIds(tx, [imageId]),
  );
  ok(referenced.has(imageId), "a binned page's image counts as referenced");

  // Undo after the save: the page is back, so it isn't offered, and that
  // save clears its entry (the Bin tab refetches after a save).
  await save([cover, p2, p3, p4]);
  bin = await listBin(issueId);
  ok(bin.length === 0, "a page put back is not offered");
  rows = await binRows();
  ok(rows.length === 0, "and its entry is cleared by the save");

  // Deleting it again bins it once, not twice.
  await save([cover, p2, p4]);
  await save([cover, p2, p3, p4]);
  await save([cover, p2, p4]);
  rows = await binRows();
  ok(rows.length === 1, "a page deleted twice is binned once");

  // A History restore that drops a page bins it too.
  await db.insert(issueVersions).values({
    issueId,
    content: doc([cover, p2]),
    revision: -1,
    reason: "session",
    pageCount: 2,
    blockCount: cover.blocks.length + 1,
    savedAt: new Date(),
  });
  const [version] = await db
    .select({ id: issueVersions.id })
    .from(issueVersions)
    .where(eq(issueVersions.revision, -1));
  const restored = await restoreVersion(issueId, version!.id, revision);
  ok(restored.ok, "the restore lands");
  if (restored.ok) revision = restored.revision;
  rows = await binRows();
  ok(
    rows.some((r) => (r.page as Page).id === p4.id),
    "a page a History restore removes is binned",
  );

  // Two pages deleted in one save: each records the nearest page kept.
  await save([cover, p2, p3, p4]);
  await save([cover, p2]);
  rows = await binRows();
  const four = rows.find((r) => (r.page as Page).id === p4.id);
  ok(
    rows.length === 2 && four?.afterPageId === p2.id && four.pageNumber === 4,
    "of two pages deleted together, the later follows the page kept before both",
  );

  // The cover deleted: binned as page 1 with nothing before it. Its logo,
  // whose library entry is gone, comes back unlinked (artwork kept).
  const logo = makeCoverElement("logo");
  if (logo.type === "logo")
    Object.assign(logo, { logoId: randomUUID(), imageId });
  cover.coverElements = [...(cover.coverElements ?? []), logo];
  await save([cover, p2]);
  await save([p2]);
  const offered = (await listBin(issueId)).find((e) => e.page.id === cover.id);
  const back = offered?.page.coverElements?.find((e) => e.id === logo.id);
  ok(
    back?.type === "logo" && !back.logoId && back.imageId === imageId,
    "a binned cover's missing library logo is unlinked, its artwork kept",
  );
  const front = (await binRows()).find((r) => (r.page as Page).id === cover.id);
  ok(
    front?.pageNumber === 1 && front.afterPageId === null,
    "a deleted cover is binned as page 1",
  );
  await save([cover, p2]);

  // A stale save is refused before anything is binned.
  const before = (await binRows()).length;
  const stale = await saveContentKeepingVersions(
    issueId,
    doc([cover]),
    revision - 1,
  );
  ok(!stale.ok && stale.reason === "conflict", "a stale save conflicts");
  ok((await binRows()).length === before, "and bins nothing");

  // Prune: beyond PAGE_BIN_KEEP, and older than PAGE_BIN_DAYS.
  const old = new Date(Date.now() - (PAGE_BIN_DAYS + 1) * 86_400_000);
  await db.insert(deletedPages).values({
    issueId,
    page: pageWith("Ancient"),
    pageNumber: 9,
    deletedAt: old,
  });
  await db.insert(deletedPages).values(
    Array.from({ length: PAGE_BIN_KEEP + 3 }, (_, i) => ({
      issueId,
      page: pageWith(`Filler ${i}`),
      pageNumber: 2,
      deletedAt: new Date(Date.now() - (i + 1) * 60_000),
    })),
  );
  await save([cover, p2]);
  rows = await binRows();
  ok(rows.length === PAGE_BIN_KEEP, `pruned to the newest ${PAGE_BIN_KEEP}`);
  ok(
    rows.every((r) => r.deletedAt > old),
    `nothing older than ${PAGE_BIN_DAYS} days survives`,
  );
} finally {
  // Deleting the issue empties its bin (cascade).
  await deleteIssues([issueId]);
  const [left] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(deletedPages)
    .where(eq(deletedPages.issueId, issueId));
  ok(left!.n === 0, "deleting the issue empties its bin");
  await db.delete(images).where(eq(images.id, imageId));
}

console.log(failures ? `\n${failures} failed` : "\nall passed");
process.exit(failures ? 1 : 0);
