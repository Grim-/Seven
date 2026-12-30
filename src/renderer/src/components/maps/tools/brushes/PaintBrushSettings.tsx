import { Stamp } from 'lucide-react'
import { brushShapeRegistry } from '@shared/extensions/brushes'
import { useExtensions } from '../../../../lib/useExtensions'
import { keybindLabel } from '../../../../store/keybinds'
import { ScrubNumber } from '../../../ui'
import { PictureGridButton, PictureIcons, type PictureChoice } from '../../../canvasEditor/PictureGrid'
import { toolKeybindId } from '../../../canvasEditor/toolRegistry'
import { BrushFootprint } from '../BrushFootprint'
import { BRUSH_RESIZE_KEY } from './brushKeys'
import { BRUSH_MAX_SIZE } from '../terrainBrush'
import { findPaintMode, paintModeRegistry, type PaintMode } from '../paintModes'
import type { PaintBrushOptions, PaintModeHost } from '../paintModes/PaintTarget'

interface PaintSettingsProps {
  /** The tool whose mode keys are shown. */
  toolId: string
  target: PaintModeHost | null
  opts: PaintBrushOptions
  setOpts(patch: Partial<PaintBrushOptions>): void
}

/** The paint mode, for a `PictureStrip`: a small button for every registered `PaintMode` that suits the tool's target, then the mode's own settings. */
export function PaintModeSettings({ toolId, target, opts, setOpts }: PaintSettingsProps) {
  const modes = useExtensions(paintModeRegistry).filter((m) => !target || m.suits(target))
  const mode = findPaintMode(opts.mode)
  const keyOf = (m: PaintMode) => (m.keybind ? keybindLabel(toolKeybindId(toolId, m.keybind.id)) : undefined)
  const modeChoices: PictureChoice[] = modes.map((m) => ({
    value: m.id,
    label: m.label,
    picture: m.picture,
    hint: m.hint,
    shortcut: keyOf(m)
  }))
  const note = mode && target ? mode.note(target) : null
  return (
    <>
      <PictureIcons
        title="Paint mode"
        choices={modeChoices}
        value={opts.mode}
        onPick={(nextId) => {
          const pickedMode = modes.find((m) => m.id === nextId)
          if (!pickedMode) return
          setOpts({ mode: pickedMode.id })
          if (target) pickedMode.picked(target)
        }}
      />
      {note && (
        <span className="inline-flex h-7 min-w-0 items-center gap-1 border border-accent/50 bg-accent/12 px-2 font-data text-[10px] text-accent">
          <Stamp className="h-3 w-3 shrink-0" />
          <span className="truncate">{note}</span>
        </span>
      )}
      {mode && target && mode.controls(target)}
    </>
  )
}

/** Whether the active paint mode uses any of the brush's footprint (so `PaintFootprintSettings` has something to show). */
export function usesFootprint(opts: PaintBrushOptions): boolean {
  const mode = findPaintMode(opts.mode)
  return Boolean(mode?.shaped || mode?.sized)
}

/** The brush's footprint, for a `PictureStrip`: only the settings (`Shape`, `Size` / `Wall`, `Falloff`, `Density`) the active mode uses. */
export function PaintFootprintSettings({ opts, setOpts }: Pick<PaintSettingsProps, 'opts' | 'setOpts'>) {
  const shapes = useExtensions(brushShapeRegistry)
  const mode = findPaintMode(opts.mode)
  const shapeChoices: PictureChoice[] = shapes.map((s) => ({
    value: s.id,
    label: s.label,
    picture: <BrushFootprint shape={s.id} falloff={opts.falloff} density={opts.density} />
  }))
  return (
    <>
      {mode?.shaped && (
        <PictureGridButton
          title="Brush shape"
          choices={shapeChoices}
          value={opts.shape}
          onChange={(shape) => setOpts({ shape })}
        />
      )}
      {usesFootprint(opts) && (
        <ScrubNumber
          className="w-20"
          label={mode?.sizeLabel ?? 'Size'}
          unit="t"
          value={opts.size}
          min={1}
          max={BRUSH_MAX_SIZE}
          step={1}
          defaultValue={1}
          title={`Hold ${keybindLabel(BRUSH_RESIZE_KEY)} and wheel or drag on the canvas to resize`}
          onChange={(size) => setOpts({ size })}
        />
      )}
      {mode?.shaped && (
        <>
          <ScrubNumber className="w-24" label="Falloff" unit="%" value={Math.round(opts.falloff * 100)} min={0} max={100} step={5} defaultValue={0} onChange={(v) => setOpts({ falloff: v / 100 })} />
          <ScrubNumber className="w-24" label="Density" unit="%" value={Math.round(opts.density * 100)} min={10} max={100} step={5} defaultValue={100} onChange={(v) => setOpts({ density: v / 100 })} />
        </>
      )}
    </>
  )
}

/** How any painting tool paints, side by side for a `PictureStrip`: its mode, then the footprint settings the mode uses. */
export function PaintBrushSettings(props: PaintSettingsProps) {
  return (
    <>
      <PaintModeSettings {...props} />
      <PaintFootprintSettings opts={props.opts} setOpts={props.setOpts} />
    </>
  )
}
