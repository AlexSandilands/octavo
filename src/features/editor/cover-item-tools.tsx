import type { ReactNode } from "react";
import { Icon, type IconName } from "@/components/icons";

/** Same on-page move/delete affordances as ordinary magazine blocks, plus layering. */
export function CoverItemTools({
  selected,
  bleed = false,
  onMove,
  onLayer,
  onRemove,
  handle,
  free = false,
  onLock,
}: {
  selected: boolean;
  bleed?: boolean;
  onMove: (direction: -1 | 1) => void;
  /** Unlocked: set at its own spot, so the arrows that restack it stand down. */
  free?: boolean;
  /** Unlock the item to move it freely, or lock it back onto the grid. */
  onLock?: () => void;
  /** Bring forward (+1) or send backward (-1) among overlapping items. */
  onLayer?: (direction: -1 | 1) => void;
  onRemove: () => void;
  handle?: ReactNode;
}) {
  return (
    <>
      {handle}
      {/* Under the drag handle: the move controls together, clear of the
          format bar above a short item. */}
      {selected && onLock && (
        <div
          className="chrome-unscaled absolute top-[calc(50%+18px)] -left-9 z-20"
          style={{ transformOrigin: "top left" }}
        >
          <Control
            icon={free ? "unlock" : "lock"}
            label={free ? "Lock to the grid" : "Unlock to move freely"}
            pressed={free}
            onClick={onLock}
          />
        </div>
      )}
      {selected && (
        <div
          className={`absolute z-20 ${bleed ? "right-2 bottom-2.5" : "top-1/2 -right-9 -translate-y-1/2"}`}
        >
          {/* Like the other canvas chrome, one size at every zoom. */}
          <div
            className="chrome-unscaled flex flex-col gap-1"
            style={{ transformOrigin: bleed ? "bottom right" : "center left" }}
          >
            {!bleed && !free && (
              <>
                <Control
                  icon="arrowUp"
                  label="Move up"
                  onClick={() => onMove(-1)}
                />
                <Control
                  icon="arrowDown"
                  label="Move down"
                  onClick={() => onMove(1)}
                />
              </>
            )}
            {onLayer && (
              <>
                <span className="h-1" />
                <Control
                  icon="layerUp"
                  label="Bring forward"
                  onClick={() => onLayer(1)}
                />
                <Control
                  icon="layerDown"
                  label="Send backward"
                  onClick={() => onLayer(-1)}
                />
              </>
            )}
            <span className="h-1" />
            <Control icon="trash" label="Delete" onClick={onRemove} />
          </div>
        </div>
      )}
    </>
  );
}
function Control({
  icon,
  label,
  pressed,
  onClick,
}: {
  icon: IconName;
  label: string;
  pressed?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onMouseDown={(e) => e.preventDefault()}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className={`border-hair-warm flex h-6 w-6 cursor-pointer items-center justify-center rounded-[5px] border bg-white transition-colors ${icon === "trash" ? "text-warn hover:border-warn" : pressed ? "border-accent text-accent" : "text-muted hover:border-accent hover:text-accent"}`}
    >
      <Icon name={icon} size={13} strokeWidth={1.9} />
    </button>
  );
}
