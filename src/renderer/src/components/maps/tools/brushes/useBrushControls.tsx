import { useRef, useState, type PointerEvent } from 'react'
import { useKeyActions, useKeysHeld } from '../../../../store/keybinds'
import type { ToolProps } from '../../../canvasEditor/toolRegistry'
import { BRUSH_PALETTE_KEY } from './brushKeys'
import { BrushPalette } from './BrushPalette'
import type { BrushAdjust, MapBrush } from './MapBrush'

/** The key state a brush on the canvas puts the editor in. */
const BRUSH_STATE = 'brush:on'

/**
 * What every brush does on the canvas besides painting: its palette at the pointer on its key (open while painting,
 * until a right-click, Escape or the key again), and its held-key
 * adjustments with the wheel or a drag. Each handler says whether it took the event, so the brush's own painting
 * only sees the rest.
 */
export function useBrushControls<Ctx, Opts extends object>(brush: MapBrush<Ctx, Opts>, props: ToolProps<Ctx, Opts>) {
  const latest = useRef(props)
  latest.current = props
  const adjusts = brush.adjusts()
  const held = useKeysHeld(adjusts.map((a) => a.keybind))
  const pointer = useRef({ x: 0, y: 0 })
  const drag = useRef<{ adjust: BrushAdjust<Opts>; startX: number; start: Opts } | null>(null)
  const [paletteAt, setPaletteAt] = useState<{ x: number; y: number } | null>(null)

  useKeyActions([{ id: BRUSH_PALETTE_KEY, state: BRUSH_STATE, once: true, run: () => setPaletteAt((open) => (open ? null : { ...pointer.current })) }], [BRUSH_STATE])

  const heldAdjust = () => adjusts.find((a) => held.current.has(a.keybind)) ?? null

  return {
    /** The adjustment being changed now, if any (for its readout). */
    adjusting: () => drag.current?.adjust ?? heldAdjust(),
    wheel(e: WheelEvent): boolean {
      const adjust = heldAdjust()
      if (!adjust) return false
      const { opts, setOpts } = latest.current
      setOpts(adjust.step(opts, e.deltaY < 0))
      return true
    },
    down(e: PointerEvent<HTMLDivElement>): boolean {
      const adjust = heldAdjust()
      if (!adjust) return false
      e.currentTarget.setPointerCapture(e.pointerId)
      drag.current = { adjust, startX: e.clientX, start: latest.current.opts }
      return true
    },
    move(e: PointerEvent<HTMLDivElement>): boolean {
      pointer.current = { x: e.clientX, y: e.clientY }
      const d = drag.current
      if (!d) return false
      latest.current.setOpts(d.adjust.drag(d.start, e.clientX - d.startX))
      return true
    },
    up(): boolean {
      if (!drag.current) return false
      drag.current = null
      return true
    },
    /**
     * What a right-click drops, in turn: an adjustment in progress (putting the setting back), else the brush's own
     * stroke (`dropStroke`), else the open palette. True if it dropped one; otherwise the tool lets go of what it holds.
     */
    dropGesture(dropStroke?: () => boolean): boolean {
      const d = drag.current
      if (d) {
        drag.current = null
        latest.current.setOpts(d.start)
        return true
      }
      if (dropStroke?.()) return true
      if (!paletteAt) return false
      setPaletteAt(null)
      return true
    },
    palette: paletteAt && <BrushPalette brush={brush} props={props} at={paletteAt} onClose={() => setPaletteAt(null)} />
  }
}
