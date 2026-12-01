import "server-only";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { bullets, images, settings } from "@/db/schema";
import { keyToUrl } from "@/lib/storage";
import { BULLET_PRESETS } from "@/lib/bullets";
import type { BulletListItem } from "@/lib/bullet-library";
import { sweepOrphanedObjects, takeOrphanedImages } from "./asset-cleanup";

// Server-only data access for the bullet library (aboard #4), shaped like
// server/logos.ts: every read joins the image so callers get a ready URL.

const bulletSelection = {
  id: bullets.id,
  name: bullets.name,
  imageId: bullets.imageId,
  scale: bullets.scale,
  imageKey: images.key,
  imageWidth: images.width,
  imageHeight: images.height,
};

// Every library bullet, newest first.
export async function listBullets(): Promise<BulletListItem[]> {
  const rows = await db
    .select(bulletSelection)
    .from(bullets)
    .innerJoin(images, eq(bullets.imageId, images.id))
    .orderBy(desc(bullets.createdAt));
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    imageId: row.imageId,
    scale: row.scale,
    image: {
      url: keyToUrl(row.imageKey),
      width: row.imageWidth,
      height: row.imageHeight,
    },
  }));
}

/** A default-bullet key as it may be stored: a preset, or a library id that
 *  still exists. An entry deleted while the form was open saves as the disc. */
export async function knownBulletKey(key: string): Promise<string | null> {
  if ((BULLET_PRESETS as readonly string[]).includes(key)) return key;
  const [row] = await db
    .select({ id: bullets.id })
    .from(bullets)
    .where(eq(bullets.id, key))
    .limit(1);
  return row ? key : null;
}

export async function createBullet(input: {
  name: string;
  imageId: string;
  scale: number;
}): Promise<string> {
  const [row] = await db
    .insert(bullets)
    .values({ name: input.name, imageId: input.imageId, scale: input.scale })
    .returning({ id: bullets.id });
  if (!row) throw new Error("Failed to create bullet");
  return row.id;
}

export async function updateBullet(
  id: string,
  patch: { name?: string; scale?: number },
): Promise<void> {
  await db.update(bullets).set(patch).where(eq(bullets.id, id));
}

// Allowed while lists use it: they hold their own copy of the image id and
// size, and the asset scan keeps the image while any page shows it. Only the
// library entry goes — and the magazine default, when it was this one.
export async function deleteBullet(id: string): Promise<void> {
  const orphanedKeys = await db.transaction(async (tx) => {
    const [row] = await tx
      .select({ imageId: bullets.imageId })
      .from(bullets)
      .where(eq(bullets.id, id))
      .limit(1);
    if (!row) return [];
    await tx.delete(bullets).where(eq(bullets.id, id));
    await tx
      .update(settings)
      .set({ defaultBullet: null })
      .where(eq(settings.defaultBullet, id));
    return takeOrphanedImages(tx, [row.imageId]);
  });
  // Committed — best-effort from here (see server/asset-cleanup.ts).
  await sweepOrphanedObjects({ keys: orphanedKeys, context: { bulletId: id } });
}
