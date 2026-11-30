"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const VISIBLE_MS = 8000;

export type DeletedPage = { number: number; binned: boolean; key: number };

/** The toast's state: the page last deleted, or null once dismissed. */
export function useDeletedPageToast() {
  const [deleted, setDeleted] = useState<DeletedPage | null>(null);
  const dismiss = useCallback(() => setDeleted(null), []);
  const announce = (number: number, binned: boolean) =>
    setDeleted((d) => ({ number, binned, key: (d?.key ?? 0) + 1 }));
  return { deleted, announce, dismiss };
}

// Says a page was deleted — into the Bin (aboard #5) unless it was empty — and
// offers the existing history undo. It dismisses itself after a while, or as
// soon as any other edit moves the history on, so Undo can only ever restore
// the page it names.
export function DeletedPageToast({
  number,
  binned,
  top,
  onUndo,
  onDismiss,
}: {
  number: number;
  binned: boolean;
  top: unknown;
  onUndo: () => void;
  onDismiss: () => void;
}) {
  const startTop = useRef(top);
  useEffect(() => {
    if (top !== startTop.current) onDismiss();
  }, [top, onDismiss]);
  useEffect(() => {
    const t = setTimeout(onDismiss, VISIBLE_MS);
    return () => clearTimeout(t);
  }, [onDismiss]);

  return (
    <div
      role="status"
      className="bg-ink text-paper absolute bottom-4 left-1/2 z-40 flex -translate-x-1/2 items-center gap-3 rounded-full py-1.5 pr-1.5 pl-4 font-sans text-sm shadow-lg"
    >
      <span>
        Page {number} {binned ? "moved to the Bin" : "deleted"}
      </span>
      <button
        onClick={() => {
          onUndo();
          onDismiss();
        }}
        className="text-paper min-h-11 rounded-full px-4 font-semibold underline"
      >
        Undo
      </button>
    </div>
  );
}
