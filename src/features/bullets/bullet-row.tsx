"use client";

import { useState, useTransition } from "react";
import { Icon } from "@/components/icons";
import { ConfirmDialog } from "@/components/confirm-dialog";
import type { BulletListItem } from "@/lib/bullet-library";
import { deleteBulletAction } from "@/app/admin/magazine/bullet-actions";

// One library bullet: its picture, name and size, with Edit and Delete. Delete
// is allowed while lists use it — they keep their own copy of the picture.
export function BulletRow({
  bullet,
  onEdit,
  onChanged,
}: {
  bullet: BulletListItem;
  onEdit: () => void;
  onChanged: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const remove = () => {
    setConfirming(false);
    setError(null);
    startTransition(async () => {
      const res = await deleteBulletAction(bullet.id);
      if (!res.ok) return setError("Could not delete. Please try again.");
      onChanged();
    });
  };

  return (
    <div
      className={`border-line-soft flex flex-wrap items-center gap-x-3 gap-y-2 border-b px-1.5 py-3.5 last:border-b-0 ${
        pending ? "opacity-40" : ""
      }`}
    >
      <div className="flex min-w-0 flex-1 items-center gap-3.5">
        <div className="border-line flex h-14 w-14 flex-none items-center justify-center overflow-hidden rounded border bg-white">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={bullet.image.url}
            alt=""
            className="h-full w-full object-contain p-2"
          />
        </div>
        <div className="min-w-0">
          <div className="text-ink truncate font-sans text-[15px] font-semibold">
            {bullet.name}
          </div>
          <div className="text-faint2 font-sans text-[12px]">
            {bullet.scale}% of the text
          </div>
        </div>
      </div>

      {error && (
        <p className="text-warn basis-full font-sans text-[13px] font-semibold sm:basis-auto">
          {error}
        </p>
      )}

      <div className="ml-auto flex items-center justify-end gap-1 sm:w-[110px]">
        <button
          type="button"
          onClick={onEdit}
          disabled={pending}
          aria-label={`Edit ${bullet.name}`}
          className="text-accent cursor-pointer px-1 text-right font-sans text-sm font-semibold hover:underline disabled:opacity-40"
        >
          Edit
        </button>
        <button
          type="button"
          onClick={() => setConfirming(true)}
          disabled={pending}
          title={`Delete ${bullet.name}`}
          aria-label={`Delete ${bullet.name}`}
          className="text-faint2 hover:text-warn hover:border-warn flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-transparent transition-colors disabled:opacity-40"
        >
          <Icon name="trash" size={17} strokeWidth={1.8} />
        </button>
      </div>

      {confirming && (
        <ConfirmDialog
          title={`Delete “${bullet.name}”?`}
          body="It leaves the library and the bullet menu. Lists that already use it keep the picture. If it was the magazine’s default bullet, new lists go back to the disc."
          confirmLabel="Delete bullet"
          working={pending}
          onClose={() => setConfirming(false)}
          onConfirm={remove}
        />
      )}
    </div>
  );
}
