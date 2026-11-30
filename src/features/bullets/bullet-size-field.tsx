"use client";

import { useId } from "react";
import { BULLET_SCALE_MAX, BULLET_SCALE_MIN } from "@/lib/bullets";

// A library bullet's default size: a slider in percent of the text it sits
// beside, with the value spelled out for the screen reader and the eye.
export function BulletSizeField({
  value,
  onChange,
  disabled,
}: {
  value: number;
  onChange: (scale: number) => void;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between">
        <label
          htmlFor={id}
          className="text-faint block font-sans text-[11px] font-semibold tracking-[0.14em] uppercase"
        >
          Size
        </label>
        <span className="text-muted font-sans text-[13px] font-medium tabular-nums">
          {value}% of the text
        </span>
      </div>
      <input
        id={id}
        type="range"
        min={BULLET_SCALE_MIN}
        max={BULLET_SCALE_MAX}
        step={5}
        value={value}
        disabled={disabled}
        aria-valuetext={`${value}% of the text size`}
        onChange={(e) => onChange(Number(e.target.value))}
        className="accent-accent h-11 w-full cursor-pointer disabled:cursor-default disabled:opacity-40"
      />
      <p className="text-faint2 font-sans text-[12px] leading-relaxed">
        Lists can still be set Small or Large in the editor. Lists already using
        this bullet keep the size they have.
      </p>
    </div>
  );
}
