import { keybindLabel } from '../../../../store/keybinds'
import { BRUSH_PALETTE_KEY, BRUSH_RESIZE_KEY } from './brushKeys'

/** A brush tool's status line: what it paints with (or that it needs something picked) and its canvas keys, left out (`keys` false) where they are listed in full. */
export function BrushStatus({ holding, what, keys = true }: { holding: string; what: string; keys?: boolean }) {
  return (
    <span className="block truncate font-ui text-[10.5px] text-dim">
      {holding ? (
        <>
          Painting <strong className="font-semibold text-ink">{holding}</strong>
        </>
      ) : (
        <>Pick {what} to paint</>
      )}
      {keys && ` · ${keybindLabel(BRUSH_PALETTE_KEY)} palette at pointer · ${keybindLabel(BRUSH_RESIZE_KEY)} size · Shift erases`}
    </span>
  )
}
