"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { BulletListItem } from "@/lib/bullet-library";
import type { ImageMap } from "@/lib/images";

// What the body-text editors need for list bullets (aboard #4): the club's
// library for the menu, the magazine default new lists start with, and the
// issue's images so a picture bullet draws. Provided once by the editor.
export type BulletChoices = {
  library: BulletListItem[];
  /** The magazine default: a preset's name or a library id. */
  defaultKey: string;
  images: ImageMap;
};

const BulletChoicesContext = createContext<BulletChoices>({
  library: [],
  defaultKey: "disc",
  images: {},
});

export function BulletChoicesProvider({
  value,
  children,
}: {
  value: BulletChoices;
  children: ReactNode;
}) {
  return (
    <BulletChoicesContext.Provider value={value}>
      {children}
    </BulletChoicesContext.Provider>
  );
}

export const useBulletChoices = () => useContext(BulletChoicesContext);
