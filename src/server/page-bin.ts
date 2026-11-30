import "server-only";
import { and, desc, eq, gt, sql } from "drizzle-orm";
import { db } from "@/db";
import { issues } from "@/db/schema";
import { deletedPages } from "@/db/schema-versions";
import { pageSchema, type Page } from "@/lib/blocks";
import { PAGE_BIN_DAYS, PAGE_BIN_KEEP } from "@/lib/page-bin";
import type { Tx } from "./asset-cleanup";
import { unlinkMissingLogos } from "./logos";

// The page bin (aboard #5). Written inside the save and restore transactions
// (src/server/issue-versions.ts), which hold the issue row's lock, from the
// stored document in SQL, so the old pages never travel to the client.

const DAY_MS = 24 * 60 * 60 * 1000;

// Bins each stored page whose id the incoming pages lack and that holds
// something (binsPage: a block or a cover element), with its old number and the
// nearest page before it that the save keeps — so two pages deleted together
// each go back in place. Entries for any page id removed again or back in the
// issue are cleared first: a page is binned once, as it last stood, and one put
// back leaves the bin (the Bin tab refetches after a save). Then prunes to
// PAGE_BIN_DAYS and PAGE_BIN_KEEP.
export async function binRemovedPages(
  tx: Tx,
  issueId: string,
  incomingIds: string[],
  now: Date,
): Promise<void> {
  const at = now.toISOString();
  const incoming = JSON.stringify(incomingIds);
  await tx.execute(sql`
    with stored as (
      select s.p, s.n::int as n, ${incoming}::jsonb ? (s.p->>'id') as kept
      from ${issues} i, jsonb_array_elements(i.content->'pages') with ordinality as s(p, n)
      where i.id = ${issueId}
    ), removed as (
      select r.p as page, r.n,
        (select k.p->>'id' from stored k where k.kept and k.n < r.n
          order by k.n desc limit 1) as after_id
      from stored r where not r.kept
    ), cleared as (
      delete from ${deletedPages} d
      where d.issue_id = ${issueId}
        and (d.page->>'id' in (select page->>'id' from removed)
          or ${incoming}::jsonb ? (d.page->>'id'))
    )
    insert into ${deletedPages} (id, issue_id, page, after_page_id, page_number, deleted_at)
    select gen_random_uuid()::text, ${issueId}, page, after_id, n, ${at}::timestamptz
    from removed
    where jsonb_array_length(coalesce(page->'blocks', '[]')) > 0
      or jsonb_array_length(coalesce(page->'coverElements', '[]')) > 0`);
  await tx.execute(sql`
    delete from ${deletedPages}
    where ${deletedPages.issueId} = ${issueId}
      and (${deletedPages.deletedAt} < ${new Date(now.getTime() - PAGE_BIN_DAYS * DAY_MS).toISOString()}::timestamptz
        or ${deletedPages.id} not in (
          select ${deletedPages.id} from ${deletedPages}
          where ${deletedPages.issueId} = ${issueId}
          order by ${deletedPages.deletedAt} desc, ${deletedPages.pageNumber} desc
          limit ${PAGE_BIN_KEEP}))`);
}

export type BinEntry = {
  id: string;
  page: Page;
  afterPageId: string | null;
  pageNumber: number;
  deletedAt: Date;
};

/** An issue's binned pages, newest first, leaving out any whose id is back in
 *  the issue (an undo after the save) and any that no longer parse. */
export async function listBin(issueId: string): Promise<BinEntry[]> {
  const [issue] = await db
    .select({ content: issues.content })
    .from(issues)
    .where(eq(issues.id, issueId))
    .limit(1);
  if (!issue) return [];
  const present = new Set(issue.content.pages.map((p) => p.id));
  const rows = await db
    .select()
    .from(deletedPages)
    .where(
      and(
        eq(deletedPages.issueId, issueId),
        gt(
          deletedPages.deletedAt,
          new Date(Date.now() - PAGE_BIN_DAYS * DAY_MS),
        ),
      ),
    )
    .orderBy(desc(deletedPages.deletedAt), desc(deletedPages.pageNumber))
    .limit(PAGE_BIN_KEEP);
  const entries = rows.flatMap((row) => {
    const page = pageSchema.safeParse(row.page);
    if (!page.success || present.has(page.data.id)) return [];
    return [
      {
        id: row.id,
        page: page.data,
        afterPageId: row.afterPageId,
        pageNumber: row.pageNumber,
        deletedAt: row.deletedAt,
      },
    ];
  });
  // A restore puts the page back as it is sent, so no logo that's gone since.
  await unlinkMissingLogos(db, { pages: entries.map((e) => e.page) });
  return entries;
}

/** One binned page, or null (also when it no longer parses). */
export async function getBinEntry(
  issueId: string,
  entryId: string,
): Promise<BinEntry | null> {
  const [row] = await db
    .select()
    .from(deletedPages)
    .where(and(eq(deletedPages.issueId, issueId), eq(deletedPages.id, entryId)))
    .limit(1);
  if (!row) return null;
  const page = pageSchema.safeParse(row.page);
  if (!page.success) return null;
  return { ...row, page: page.data };
}
