import { z } from "zod";
import { pageSchema, type Page } from "./blocks";

// The page bin (aboard #5): pages the save path saw removed, kept so one can be
// put back on its own. src/server/page-bin.ts writes and prunes them.

/** How many binned pages an issue keeps; older ones are pruned on the next save. */
export const PAGE_BIN_KEEP = 20;
/** How long a binned page is kept. */
export const PAGE_BIN_DAYS = 30;

/** Whether a deleted page is binned: it holds something. The save path's SQL
 *  (src/server/page-bin.ts) asks the same. */
export const binsPage = (page: Page) =>
  page.blocks.length > 0 || (page.coverElements?.length ?? 0) > 0;

// ── The Bin route's wire contract (shared with the editor) ──────────────────

export const binEntrySchema = z.object({
  id: z.string(),
  page: pageSchema,
  afterPageId: z.string().nullable(),
  pageNumber: z.number().int(),
  deletedAt: z.string(),
});
export type BinEntryJson = z.infer<typeof binEntrySchema>;

export const binListSchema = z.object({
  entries: z.array(binEntrySchema),
  // The binned pages' photos, for their thumbnails and for a page put back.
  images: z.record(
    z.string(),
    z.object({
      url: z.string(),
      width: z.number().nullable(),
      height: z.number().nullable(),
    }),
  ),
});
export type BinListJson = z.infer<typeof binListSchema>;
