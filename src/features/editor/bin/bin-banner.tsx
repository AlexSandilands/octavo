"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import { versionTime } from "../history/version-copy";

// The bar over a binned page's preview (aboard #5). Putting it back happens in
// the editor, from the Bin tab, so the editor's own state stays the source.
export function BinBanner({
  issueId,
  pageNumber,
  deletedAt,
}: {
  issueId: string;
  pageNumber: number;
  deletedAt: string;
}) {
  // In the reader's own time zone: the server's would disagree with the Bin.
  const when = useSyncExternalStore(
    noSubscription,
    () => versionTime(deletedAt),
    () => null,
  );

  return (
    <div className="bg-accent-wash border-line flex flex-wrap items-center justify-center gap-x-4 gap-y-2 border-b px-4 py-2.5 font-sans text-[14px] md:shrink-0">
      <span className="text-ink">
        <span className="font-semibold">Deleted page</span>{" "}
        <span className="text-muted">
          · Was page {pageNumber}
          {when ? ` · deleted ${when}` : ""}
        </span>
      </span>
      <span className="text-muted">Restore it from the editor’s Bin tab.</span>
      <Link
        href={`/admin/issues/${issueId}/edit`}
        className="text-ink font-semibold underline underline-offset-[3px]"
      >
        Back to the editor
      </Link>
    </div>
  );
}

const noSubscription = () => () => {};
