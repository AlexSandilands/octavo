"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui";
import { SettingsCard } from "@/components/settings-card";
import type { BulletListItem } from "@/lib/bullet-library";
import { BulletRow } from "./bullet-row";
import { BulletDialog } from "./bullet-dialog";

// The bullet library (aboard #4), a card on /admin/magazine beside the logos:
// the club's own pictures to set as a list's bullet. Like the logo library its
// changes are immediate — they don't wait for the settings form's Save.

// null = closed; "new" = add; an entry = edit it.
type Editing = BulletListItem | "new" | null;

export function BulletsManager({ bullets }: { bullets: BulletListItem[] }) {
  const router = useRouter();
  const [editing, setEditing] = useState<Editing>(null);

  return (
    <SettingsCard
      id="bullets"
      title="Bullets"
      blurb="Pictures of your own to mark the items of a list — a boule, a crest. Each is offered beside the standard shapes in the editor's bullet menu. Changes here happen straight away; they don’t wait for Save."
    >
      {bullets.length === 0 ? (
        <div className="border-hair-warm rounded-lg border border-dashed p-6 text-center">
          <p className="text-muted font-sans text-[14px] leading-relaxed">
            No bullets of your own yet. The standard shapes are always there.
          </p>
          <div className="mt-4 flex justify-center">
            <Button size="sm" icon="plus" onClick={() => setEditing("new")}>
              Add your first bullet
            </Button>
          </div>
        </div>
      ) : (
        <div>
          {bullets.map((bullet) => (
            <BulletRow
              key={bullet.id}
              bullet={bullet}
              onEdit={() => setEditing(bullet)}
              onChanged={() => router.refresh()}
            />
          ))}
          <div className="border-line-soft border-t pt-4">
            <Button
              size="sm"
              variant="secondary"
              icon="plus"
              onClick={() => setEditing("new")}
            >
              Add bullet
            </Button>
          </div>
        </div>
      )}

      {editing !== null && (
        <BulletDialog
          bullet={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            router.refresh();
          }}
        />
      )}
    </SettingsCard>
  );
}
