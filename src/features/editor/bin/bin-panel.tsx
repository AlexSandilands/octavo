"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "@/components/icons";
import { pageFillsCanvas } from "@/features/blocks/layout";
import { PageThumb } from "@/features/blocks/page-thumb";
import { pageIndex } from "@/features/discussion/page-tags";
import type { Page } from "@/lib/blocks";
import { coverSources } from "@/lib/cover-elements";
import type { ImageMap } from "@/lib/images";
import {
  PAGE_BIN_DAYS,
  PAGE_BIN_KEEP,
  type BinEntryJson,
  type BinListJson,
} from "@/lib/page-bin";
import { versionTime } from "../history/version-copy";
import type { MeasurementOptions } from "../pdf-import/measure";
import { fetchBin } from "./bin-api";

const ROW = "border-line flex gap-3.5 border-b px-5 py-3.5";
const ACTION =
  "border-hair-warm text-ink hover:border-accent hover:bg-accent-wash inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-[9px] border bg-white px-3 font-sans text-[14px] font-semibold transition-colors duration-150 select-none";
const THUMB_W = 64;

export type BinRestore = {
  /** What the editor's pages render against, for the thumbnails. */
  look: MeasurementOptions;
  /** Puts the page back in the editor's own state: its new number, or null. */
  restore: (entry: BinEntryJson) => number | null;
  registerImages: (images: ImageMap) => void;
  /** Whether the editor's last save has landed: the bin is written by it. */
  saved: boolean;
};

// The side panel's Bin tab (aboard #5): pages deleted from this issue, newest
// first, each with a preview (a new tab) and a Restore that puts it back from
// the editor's own state — one undo step, saved like any edit. A page already
// back in the issue (an undo, a restore) isn't offered.
export function BinPanel({
  issueId,
  shown,
  pages,
  bin: { look, restore, registerImages, saved },
}: {
  issueId: string;
  shown: boolean;
  pages: Page[];
  bin: BinRestore;
}) {
  const [list, setList] = useState<BinListJson | null>(null);
  const [failed, setFailed] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  // Fetched when shown, and again when a save lands that changed which pages
  // the issue has (a delete, a restore, an undo), since the save writes the bin.
  const ids = pages.map((p) => p.id).join(" ");
  const fetchedFor = useRef<string | null>(null);
  const wasSaving = useRef(false);
  useEffect(() => {
    const landed = saved && wasSaving.current;
    wasSaving.current = !saved;
    if (!shown) {
      fetchedFor.current = null;
      return;
    }
    if (fetchedFor.current !== null && !(landed && fetchedFor.current !== ids))
      return;
    let live = true;
    fetchBin(issueId).then(
      (next) => {
        if (!live) return;
        fetchedFor.current = ids;
        setList(next);
        setFailed(false);
      },
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, [issueId, shown, saved, ids]);

  const present = new Set(pages.map((p) => p.id));
  const entries = list?.entries.filter((e) => !present.has(e.page.id));
  const images = useMemo(
    () => ({ ...look.images, ...list?.images }),
    [look.images, list],
  );
  const sources = useMemo(() => coverSources(pages), [pages]);

  const onRestore = (entry: BinEntryJson) => {
    if (list) registerImages(list.images);
    const number = restore(entry);
    if (number !== null) setStatus(`Page restored as page ${number}.`);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      <p className="text-muted border-line border-b px-5 py-3 font-sans text-[14px] leading-snug">
        Pages you delete wait here for {PAGE_BIN_DAYS} days — the latest{" "}
        {PAGE_BIN_KEEP}. Restore puts one back where it was and changes nothing
        else.
      </p>
      <p
        role="status"
        className={
          status
            ? "border-line bg-accent-wash text-ink border-b px-5 py-2.5 font-sans text-[14px] font-semibold"
            : "sr-only"
        }
      >
        {status}
      </p>
      <ol aria-label="Deleted pages" className="flex flex-col">
        {entries?.map((entry) => {
          const when = versionTime(entry.deletedAt);
          const hint =
            pageIndex([entry.page]).hints.get(entry.page.id) ??
            (entry.page.cover
              ? "Cover"
              : pageFillsCanvas(entry.page)
                ? "Full-page photo"
                : "No heading");
          return (
            <li key={entry.id} className={ROW} data-bin-entry={entry.id}>
              <div
                aria-hidden
                className="border-line shrink-0 self-start overflow-hidden border"
                style={{ width: THUMB_W }}
              >
                <PageThumb
                  {...look}
                  images={images}
                  page={entry.page}
                  pageNo={entry.pageNumber}
                  sources={
                    entry.page.coverElements?.length ? sources : undefined
                  }
                  width={THUMB_W}
                  side="left"
                  marked={false}
                />
              </div>
              <div className="flex min-w-0 flex-col gap-1.5">
                <span className="text-ink truncate font-sans text-[15px] font-semibold">
                  {hint}
                </span>
                <span className="text-muted font-sans text-[14px]">
                  Was page {entry.pageNumber} · deleted {when}
                </span>
                <span className="mt-1 flex flex-wrap gap-2">
                  <a
                    href={`/admin/issues/${issueId}/bin/${entry.id}`}
                    target="_blank"
                    rel="noopener"
                    className={ACTION}
                    aria-label={`Preview deleted page ${entry.pageNumber}, ${hint} (opens in a new tab)`}
                  >
                    <Icon name="reader" size={15} className="text-accent" />
                    Preview
                  </a>
                  <button
                    type="button"
                    className={ACTION}
                    onClick={() => onRestore(entry)}
                    aria-label={`Restore deleted page ${entry.pageNumber}, ${hint}`}
                  >
                    <Icon name="undo" size={15} className="text-accent" />
                    Restore
                  </button>
                </span>
              </div>
            </li>
          );
        })}
      </ol>
      {list === null && !failed && (
        <p className="text-muted px-5 py-4 font-sans text-[14px]">Loading…</p>
      )}
      {failed && (
        <p role="alert" className="text-warn px-5 py-4 font-sans text-[14px]">
          The Bin couldn’t be loaded. Close the tab and open it again to retry.
        </p>
      )}
      {entries?.length === 0 && (
        <p
          data-bin-empty
          className="text-muted px-5 py-4 font-sans text-[14px] leading-snug"
        >
          The Bin is empty. When you delete a page with something on it, it
          comes here, so you can put it back on its own.
        </p>
      )}
    </div>
  );
}
