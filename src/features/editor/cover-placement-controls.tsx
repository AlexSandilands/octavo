import {
  COVER_FREE_MAX,
  COVER_FREE_MIN,
  type CoverPlacement,
} from "@/lib/cover-elements";
import { clampFree, lockInto } from "@/lib/cover-free";
import { Icon } from "@/components/icons";
import { FieldLabel } from "./cover-fields";
import { Segments } from "./cover-segments";
import { lockAtRest, unlockAtRest } from "./cover-free-drag";

const ROWS = ["top", "center", "bottom"] as const;
const COLUMNS = ["left", "center", "right"] as const;
const ROW_NAMES = { top: "Top", center: "Centre", bottom: "Bottom" } as const;
const COLUMN_NAMES = {
  left: "left",
  center: "centre",
  right: "right",
} as const;

/** Where a cover item sits. Text items also choose width, alignment and type size.
 *  Unlocked (v14), it sits at its own spot: X/Y replace the nudge, and a cell
 *  pressed locks it back into that cell. */
export function CoverPlacementControls({
  itemId,
  value,
  onChange,
  variant = "text",
}: {
  /** The item on the canvas, measured to unlock or lock it where it sits. */
  itemId: string;
  value: CoverPlacement;
  onChange: (value: CoverPlacement) => void;
  /** Logos and images size themselves, so they only take a position and a nudge. */
  variant?: "text" | "logo" | "image";
}) {
  const text = variant === "text";
  const free = value.free;
  const nudge = free ? (
    <FreeSpot
      value={free}
      onChange={(spot) => onChange({ ...value, free: clampFree(spot) })}
    />
  ) : (
    <label className="text-muted block font-sans text-xs font-medium">
      <span className="flex items-baseline justify-between">
        Vertical adjustment
        <span className="text-faint font-mono text-[11px]">
          {value.offset > 0 ? "+" : ""}
          {value.offset}
        </span>
      </span>
      <input
        aria-label="Vertical adjustment"
        type="range"
        min={-60}
        max={60}
        step={2}
        value={value.offset}
        onChange={(e) => onChange({ ...value, offset: Number(e.target.value) })}
        className="accent-accent mt-1 h-6 w-full cursor-pointer"
      />
    </label>
  );
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-muted font-sans text-xs leading-snug">
          {free
            ? "Unlocked: drag it by its handle, or nudge it with the arrow keys."
            : "Sits in a cell of the grid."}
        </p>
        <button
          type="button"
          onClick={() =>
            onChange(
              free ? lockAtRest(itemId, value) : unlockAtRest(itemId, value),
            )
          }
          className="border-hair-warm text-ink hover:border-accent hover:text-accent flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border bg-white px-2.5 py-1.5 font-sans text-xs font-medium transition-colors"
        >
          <Icon name={free ? "lock" : "unlock"} size={14} />
          {free ? "Lock to grid" : "Unlock"}
        </button>
      </div>
      <div className="flex items-start gap-4">
        <fieldset className="shrink-0">
          <FieldLabel as="legend">Position</FieldLabel>
          <div
            className="border-hair-warm grid grid-cols-3 gap-1 rounded-lg border bg-white p-1"
            aria-label="Cover position"
          >
            {ROWS.flatMap((row) =>
              COLUMNS.map((column) => {
                const active =
                  !free && value.row === row && value.column === column;
                return (
                  <button
                    key={`${row}-${column}`}
                    type="button"
                    aria-label={`${ROW_NAMES[row]} ${COLUMN_NAMES[column]}`}
                    title={`${ROW_NAMES[row]} ${COLUMN_NAMES[column]}`}
                    aria-pressed={active}
                    onClick={() => onChange(lockInto(value, { row, column }))}
                    className={`flex h-8 w-8 cursor-pointer items-center justify-center rounded-md transition-colors ${
                      active
                        ? "bg-accent text-paper"
                        : "text-faint2 hover:bg-accent-wash hover:text-accent"
                    }`}
                  >
                    <span className="h-1.5 w-1.5 rounded-sm bg-current" />
                  </button>
                );
              }),
            )}
          </div>
        </fieldset>
        <div className="min-w-0 flex-1 space-y-4">
          {text ? (
            <>
              <Segments
                label="Width"
                value={value.width}
                options={[
                  { value: "narrow", label: "S" },
                  { value: "medium", label: "M" },
                  { value: "wide", label: "L" },
                ]}
                onChange={(width) => onChange({ ...value, width })}
              />
              <Segments
                label="Alignment"
                value={value.align}
                options={[
                  { value: "left", label: "Left", icon: "alignLeft" },
                  { value: "center", label: "Centre", icon: "alignCenter" },
                  { value: "right", label: "Right", icon: "alignRight" },
                ]}
                onChange={(align) => onChange({ ...value, align })}
              />
            </>
          ) : (
            nudge
          )}
        </div>
      </div>
      {text && (
        <>
          <Segments
            label="Text size"
            value={value.textSize ?? "normal"}
            options={[
              { value: "small", label: "S" },
              { value: "normal", label: "M" },
              { value: "large", label: "L" },
              { value: "xlarge", label: "XL", name: "extra large" },
            ]}
            onChange={(textSize) => onChange({ ...value, textSize })}
          />
          {nudge}
        </>
      )}
    </div>
  );
}

/** An unlocked item's spot: its top-left corner, in % of the page inside its margins. */
function FreeSpot({
  value,
  onChange,
}: {
  value: { x: number; y: number };
  onChange: (value: { x: number; y: number }) => void;
}) {
  const field = (axis: "x" | "y", label: string) => (
    <label className="text-muted block min-w-0 flex-1 font-sans text-xs font-medium">
      {label}
      <span className="border-hair-warm mt-1 flex items-center rounded-lg border bg-white pr-2">
        <input
          type="number"
          inputMode="decimal"
          min={COVER_FREE_MIN}
          max={COVER_FREE_MAX}
          step={0.5}
          value={value[axis]}
          onChange={(e) => {
            const n = e.target.valueAsNumber;
            if (Number.isFinite(n)) onChange({ ...value, [axis]: n });
          }}
          className="text-ink w-full min-w-0 rounded-lg bg-transparent px-2.5 py-1.5 font-mono text-sm"
        />
        <span aria-hidden className="text-faint font-mono text-xs">
          %
        </span>
      </span>
    </label>
  );
  return (
    <div className="flex gap-3">
      {field("x", "Across")}
      {field("y", "Down")}
    </div>
  );
}
