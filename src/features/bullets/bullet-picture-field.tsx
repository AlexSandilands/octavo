"use client";

import { useRef } from "react";
import { Icon } from "@/components/icons";
import { Button } from "@/components/ui";
import { BULLET_TYPES } from "./use-bullet-upload";

// The bullet dialog's picture: what's there, and Choose for a new entry. An
// entry's picture is its identity, so editing one never swaps it.
export function BulletPictureField({
  url,
  editing,
  uploading,
  onFile,
}: {
  url?: string;
  editing: boolean;
  uploading: boolean;
  onFile: (file: File) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  return (
    <div>
      <span className="text-faint mb-1.5 block font-sans text-[11px] font-semibold tracking-[0.14em] uppercase">
        Picture
      </span>
      <div className="flex items-center gap-4">
        <div className="border-line flex h-20 w-20 flex-none items-center justify-center overflow-hidden rounded-lg border bg-white">
          {url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={url}
              alt=""
              className="h-full w-full object-contain p-1.5"
            />
          ) : (
            <span className="text-faint2 font-mono text-[10px]">
              NO PICTURE
            </span>
          )}
        </div>
        {editing ? (
          <p className="text-faint2 max-w-[300px] font-sans text-[12px] leading-relaxed">
            The picture itself can&rsquo;t be swapped — add a new bullet and
            delete this one instead.
          </p>
        ) : (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => fileRef.current?.click()}
            busy={uploading}
          >
            <Icon name="upload" size={15} className="text-accent" />
            {uploading
              ? "Uploading…"
              : url
                ? "Replace picture"
                : "Choose picture"}
          </Button>
        )}
        <input
          ref={fileRef}
          type="file"
          accept={BULLET_TYPES.join(",")}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = ""; // allow re-picking the same file
            if (file) onFile(file);
          }}
          className="hidden"
        />
      </div>
      {!editing && (
        <p className="text-faint2 mt-2 font-sans text-[12px] leading-relaxed">
          A PNG or WebP cut out on a transparent background, roughly square.
          See-through areas are kept; nothing is trimmed for you.
        </p>
      )}
    </div>
  );
}
