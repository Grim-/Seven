import { FloatLayer } from '../../../ui'
import type { ToolProps } from '../../../canvasEditor/toolRegistry'
import type { MapBrush } from './MapBrush'
import { BrushPaletteBody } from './BrushPaletteBody'

/**
 * A brush's palette opened at the pointer on its key. It stays open while painting; right-click (on the map or on it),
 * Escape or the key again closes it.
 */
export function BrushPalette<Ctx, Opts extends object>({
  brush,
  props,
  at,
  onClose
}: {
  brush: MapBrush<Ctx, Opts>
  props: ToolProps<Ctx, Opts>
  /** Where it opens, in window pixels. */
  at: { x: number; y: number }
  onClose: () => void
}) {
  return (
    <FloatLayer at={at} stays onClose={onClose} side="bottom" align="start" className="w-[440px] p-0">
      <div
        onContextMenu={(e) => {
          e.preventDefault()
          onClose()
        }}
      >
        <BrushPaletteBody brush={brush} props={props} />
      </div>
    </FloatLayer>
  )
}
