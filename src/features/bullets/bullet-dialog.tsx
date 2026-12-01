"use client";

import { useState } from "react";
import { DialogShell } from "@/components/dialog-shell";
import { StaleActionNotice } from "@/components/stale-action-notice";
import { Button, IconButton } from "@/components/ui";
import { isStaleAction } from "@/lib/stale-action";
import { BULLET_SCALE_DEFAULT } from "@/lib/bullets";
import type { BulletListItem } from "@/lib/bullet-library";
import {
  createBulletAction,
  updateBulletAction,
} from "@/app/admin/magazine/bullet-actions";
import { BulletSample } from "./bullet-sample";
import { BulletSizeField } from "./bullet-size-field";
import { BulletPictureField } from "./bullet-picture-field";
import { useBulletUpload } from "./use-bullet-upload";

// Add a library bullet (picture, name, size) or edit one's name and size. The
// picture goes through the shared image route (WebP, transparency kept), and
// the sample beside the slider is drawn by the page's own text renderer.
export function BulletDialog({
  bullet,
  onClose,
  onSaved,
}: {
  bullet: BulletListItem | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const editing = bullet !== null;
  const [name, setName] = useState(bullet?.name ?? "");
  const [scale, setScale] = useState(bullet?.scale ?? BULLET_SCALE_DEFAULT);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stale, setStale] = useState(false);
  const { uploading, uploaded, upload } = useBulletUpload(setError);

  const imageId = uploaded?.imageId ?? bullet?.imageId;
  const url = uploaded?.url ?? bullet?.image.url;

  const save = async () => {
    if (!name.trim()) return setError("A bullet needs a name.");
    if (!imageId) return setError("Choose a picture for the bullet.");
    setSaving(true);
    setError(null);
    setStale(false);
    try {
      const res = editing
        ? await updateBulletAction(bullet.id, { name: name.trim(), scale })
        : await createBulletAction({ name: name.trim(), imageId, scale });
      if (res.ok) return onSaved();
      setError(
        res.reason === "missing-image"
          ? "That picture is no longer available. Upload it again."
          : res.reason === "invalid"
            ? "Please check the fields and try again."
            : "Could not save. Please try again.",
      );
    } catch (err) {
      // An outdated page can't save: reload, don't retry (#403).
      if (isStaleAction(err)) setStale(true);
      else setError("Could not save. Please try again.");
    }
    setSaving(false);
  };

  return (
    <DialogShell
      panelClassName="scrollbar-soft bg-card max-h-[90vh] w-[560px] overflow-y-auto rounded-[10px] [--scrollbar-surface:var(--color-card)] [scrollbar-gutter:stable] shadow-[0_24px_60px_rgba(0,0,0,0.3)]"
      locked={saving}
      onClose={onClose}
    >
      {(titleId) => (
        <>
          <div className="flex items-center justify-between px-8 pt-7">
            <h2
              id={titleId}
              className="text-ink font-serif text-[26px] leading-tight"
            >
              {editing ? "Edit bullet" : "Add bullet"}
            </h2>
            <IconButton
              icon="close"
              label="Close"
              onClick={onClose}
              disabled={saving}
            />
          </div>

          <div className="space-y-5 px-8 pt-6">
            <div>
              <label
                htmlFor="bullet-name"
                className="text-faint mb-1.5 block font-sans text-[11px] font-semibold tracking-[0.14em] uppercase"
              >
                Name
              </label>
              <input
                id="bullet-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={200}
                placeholder="e.g. Boule"
                className="border-hair focus:border-accent text-ink h-12 w-full rounded-lg border-[1.5px] bg-white px-3.5 font-sans text-[15px] outline-none"
              />
            </div>

            <BulletPictureField
              url={url}
              editing={editing}
              uploading={uploading}
              onFile={(file) => void upload(file)}
            />

            <BulletSizeField
              value={scale}
              onChange={setScale}
              disabled={saving}
            />
            <BulletSample
              attrs={
                imageId
                  ? { bullet: { kind: "image", imageId, scale } }
                  : undefined
              }
              images={
                imageId && url
                  ? { [imageId]: { url, width: null, height: null } }
                  : undefined
              }
            />
          </div>

          {error && (
            <p
              role="alert"
              className="text-warn px-8 pt-4 font-sans text-[13px] font-semibold"
            >
              {error}
            </p>
          )}
          {stale && <StaleActionNotice className="px-8 pt-4" />}

          <div className="flex justify-end gap-3 px-8 pt-6 pb-7">
            <Button variant="secondary" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
            <Button
              onClick={save}
              busy={saving}
              disabled={uploading}
              icon="check"
              iconPosition="left"
            >
              {saving ? "Saving…" : editing ? "Save changes" : "Save bullet"}
            </Button>
          </div>
        </>
      )}
    </DialogShell>
  );
}
