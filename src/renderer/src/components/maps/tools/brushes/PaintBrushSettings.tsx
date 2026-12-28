import { Stamp } from 'lucide-react'
import { brushShapeRegistry } from '@shared/extensions/brushes'
import { useExtensions } from '../../../../lib/useExtensions'
import { keybindLabel } from '../../../../store/keybinds'
import { ScrubNumber } from '../../../ui'
import { PictureGridButton, type PictureChoice } from '../../../canvasEditor/PictureGrid'
import { toolKeybindId } from '../../../canvasEditor/toolRegistry'
import { BrushFootprint } from '../BrushFootprint'
import { BRUSH_RESIZE_KEY } from './brushKeys'
import { BRUSH_MAX_SIZE } from '../terrainBrush'
import { findPaintMode, paintModeRegistry, type PaintMode } from '../paintModes'
import type { PaintBrushOptions, PaintTarget } from '../paintModes/PaintTarget'

/** What one pick in the mode picker sets: a mode, with a shape for a mode that paints the brush's shape. */
interface ModePick {
  mode: PaintMode
  shape: string | null
}

/**
 * How any painting tool paints, side by side for a `PictureStrip`: one picker for its paint mode (each mode that suits
 * the tool's target, and for a mode that paints the brush's shape, each shape as its own choice under it), then only
 * the brush settings the current mode uses.
 */
export function PaintBrushSettings({
  toolId,
  target,
  opts,
  setOpts
}: {
  /** The tool whose mode keys are shown. */
  toolId: string
  target: PaintTarget | null
  opts: PaintBrushOptions
  setOpts(patch: Partial<PaintBrushOptions>): void
}) {
  const modes = useExtensions(paintModeRegistry).filter((m) => !target || m.suits(target))
  const shapes = useExtensions(brushShapeRegistry)
  const mode = findPaintMode(opts.mode)
  const keyOf = (m: PaintMode) => (m.keybind ? keybindLabel(toolKeybindId(toolId, m.keybind.id)) : undefined)
  const picks = new Map<string, ModePick>()
  const choices: PictureChoice[] = modes.flatMap((m) => {
    if (!m.shaped) {
      picks.set(m.id, { mode: m, shape: null })
      return [{ value: m.id, label: m.label, picture: m.picture, hint: m.hint, shortcut: keyOf(m) }]
    }
    return shapes.map((s) => {
      const value = `${m.id}/${s.id}`
      picks.set(value, { mode: m, shape: s.id })
      return { value, label: s.label, variantOf: m.label, hint: m.hint, shortcut: keyOf(m), picture: <BrushFootprint shape={s.id} falloff={opts.falloff} density={opts.density} /> }
    })
  })
  const current = mode?.shaped ? `${mode.id}/${opts.shape}` : opts.mode
  const note = mode && target ? mode.note(target) : null
  return (
    <>
      <PictureGridButton
        title="Paint mode"
        choices={choices}
        value={current}
        onChange={(value) => {
          const pick = picks.get(value)
          if (!pick) return
          setOpts(pick.shape ? { mode: pick.mode.id, shape: pick.shape } : { mode: pick.mode.id })
          if (target) pick.mode.picked(target)
        }}
      />
      {note && (
        <span className="inline-flex h-7 min-w-0 items-center gap-1 border border-accent/50 bg-accent/12 px-2 font-data text-[10px] text-accent">
          <Stamp className="h-3 w-3 shrink-0" />
          <span className="truncate">{note}</span>
        </span>
      )}
      {mode && target && mode.controls(target)}
      {mode?.shaped && (
        <>
          <ScrubNumber className="w-20" label="Size" unit="t" value={opts.size} min={1} max={BRUSH_MAX_SIZE} step={1} defaultValue={1} title={`Hold ${keybindLabel(BRUSH_RESIZE_KEY)} and wheel or drag on the canvas to resize`} onChange={(size) => setOpts({ size })} />
          <ScrubNumber className="w-24" label="Falloff" unit="%" value={Math.round(opts.falloff * 100)} min={0} max={100} step={5} defaultValue={0} onChange={(v) => setOpts({ falloff: v / 100 })} />
          <ScrubNumber className="w-24" label="Density" unit="%" value={Math.round(opts.density * 100)} min={10} max={100} step={5} defaultValue={100} onChange={(v) => setOpts({ density: v / 100 })} />
        </>
      )}
    </>
  )
}
