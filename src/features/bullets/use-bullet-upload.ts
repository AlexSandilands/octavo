"use client";

import { useState } from "react";
import { imageUploadRefusal } from "@/lib/image-upload-limits";

// The bullet library is raster only (aboard #4): an SVG is turned away here, in
// words that say what to do instead, before anything is sent. The route refuses
// one anyway — its pipeline never decodes SVG — but only as "unsupported".
export const BULLET_TYPES = ["image/png", "image/jpeg", "image/webp"];
export const SVG_REFUSAL =
  "SVG files can’t be used as bullets. Save the picture as a PNG with a transparent background and upload that.";
const TYPE_REFUSAL = "Use a PNG, JPG or WebP picture for a bullet.";

function refusal(file: File): string | null {
  if (file.type === "image/svg+xml" || /\.svgz?$/i.test(file.name))
    return SVG_REFUSAL;
  if (file.type && !BULLET_TYPES.includes(file.type)) return TYPE_REFUSAL;
  return imageUploadRefusal(file);
}

/** Upload one picture through the editor's image route. */
export function useBulletUpload(onError: (message: string | null) => void) {
  const [uploading, setUploading] = useState(false);
  const [uploaded, setUploaded] = useState<{ imageId: string; url: string }>();

  const upload = async (file: File) => {
    const refused = refusal(file);
    onError(refused);
    if (refused) return;
    setUploading(true);
    try {
      const body = new FormData();
      body.append("file", file);
      const res = await fetch("/api/admin/images", { method: "POST", body });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error ?? "Upload failed.");
      setUploaded({ imageId: data.imageId, url: data.url });
    } catch (err) {
      onError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  };

  return { uploading, uploaded, upload };
}
