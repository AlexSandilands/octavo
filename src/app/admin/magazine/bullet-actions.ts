"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createBullet, deleteBullet, updateBullet } from "@/server/bullets";
import { getImagesByIds } from "@/server/images";
import { requireAdmin } from "@/server/session";
import { BULLET_SCALE_MAX, BULLET_SCALE_MIN } from "@/lib/bullets";

// Mutations the bullet library UI calls (aboard #4), shaped like the logo
// actions: arguments are attacker-controlled JSON whatever their types, so each
// is re-validated with zod after requireAdmin().

const idSchema = z.string().uuid();
const nameSchema = z.string().trim().min(1, "Name is required").max(200);
const scaleSchema = z
  .number()
  .int()
  .min(BULLET_SCALE_MIN)
  .max(BULLET_SCALE_MAX);

const createSchema = z
  .object({ name: nameSchema, imageId: idSchema, scale: scaleSchema })
  .strict();
const updateSchema = z
  .object({ name: nameSchema, scale: scaleSchema })
  .partial()
  .strict()
  .refine((p) => p.name !== undefined || p.scale !== undefined);

export type BulletActionResult =
  | { ok: true; id: string }
  | { ok: false; reason: "invalid" | "missing-image" | "error" };

export async function createBulletAction(
  input: unknown,
): Promise<BulletActionResult> {
  await requireAdmin();
  const parsed = createSchema.safeParse(input);
  if (!parsed.success) return { ok: false, reason: "invalid" };
  // A stale or forged image id would trip the foreign key; answer plainly.
  const [image] = await getImagesByIds([parsed.data.imageId]);
  if (!image) return { ok: false, reason: "missing-image" };
  try {
    const id = await createBullet(parsed.data);
    revalidatePath("/admin/magazine");
    return { ok: true, id };
  } catch (err) {
    console.error("createBulletAction failed", err);
    return { ok: false, reason: "error" };
  }
}

/** Rename an entry or change its default size (lists already using it keep theirs). */
export async function updateBulletAction(
  id: string,
  patch: unknown,
): Promise<BulletActionResult> {
  await requireAdmin();
  const parsedId = idSchema.safeParse(id);
  const parsed = updateSchema.safeParse(patch);
  if (!parsedId.success || !parsed.success) {
    return { ok: false, reason: "invalid" };
  }
  try {
    await updateBullet(parsedId.data, parsed.data);
    revalidatePath("/admin/magazine");
    return { ok: true, id: parsedId.data };
  } catch (err) {
    console.error("updateBulletAction failed", err);
    return { ok: false, reason: "error" };
  }
}

export type DeleteBulletResult =
  | { ok: true }
  | { ok: false; reason: "invalid" | "error" };

export async function deleteBulletAction(
  id: string,
): Promise<DeleteBulletResult> {
  await requireAdmin();
  const parsed = idSchema.safeParse(id);
  if (!parsed.success) return { ok: false, reason: "invalid" };
  try {
    await deleteBullet(parsed.data);
    revalidatePath("/admin/magazine");
    return { ok: true };
  } catch (err) {
    console.error("deleteBulletAction failed", err);
    return { ok: false, reason: "error" };
  }
}
