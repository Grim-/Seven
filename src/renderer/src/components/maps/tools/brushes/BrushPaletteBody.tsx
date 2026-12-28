import { WeightRibbon } from '../../../ui'
import { PictureLibrary, PictureLibraryButton, PictureStrip } from '../../../canvasEditor/PictureGrid'
import type { ToolProps } from '../../../canvasEditor/toolRegistry'
import type { MapBrush } from './MapBrush'

/**
 * What a brush's palette holds: the brush's settings in one strip, its mix's shares when it holds several, and what it
 * paints with. Shown when the tool is picked (at its button, or in its Slate with `pickedRow`: what it paints with is
 * then one row atop, opening the pictures in a popover), and at the pointer on its key. A pick replaces what it holds;
 * a Ctrl-pick adds to or takes from a brush that mixes.
 */
export function BrushPaletteBody<Ctx, Opts extends object>({ brush, props, pickedRow = false }: { brush: MapBrush<Ctx, Opts>; props: ToolProps<Ctx, Opts>; pickedRow?: boolean }) {
  const { ctx, opts, setOpts } = props
  const mix = brush.mix(opts)
  const choices = brush.choices(ctx)
  const values = mix.map((m) => m.value)
  const pick = (value: string, add: boolean) => setOpts(brush.withMix(ctx, opts, brush.picked(opts, value, add)))
  return (
    <>
      {pickedRow && <PictureLibraryButton title="Paint with" choices={choices} values={values} empty="Pick what to paint" onPick={pick} />}
      <PictureStrip grid={pickedRow}>{brush.settings(props)}</PictureStrip>
      {brush.mixes && mix.length > 1 && (
        <div className="border-b border-line/50 p-1.5">
          <WeightRibbon
            items={mix.map((m) => ({ id: m.value, label: choices.find((c) => c.value === m.value)?.label ?? m.value, weight: m.share }))}
            onChange={(value, share) => setOpts(brush.withMix(ctx, opts, mix.map((m) => (m.value === value ? { ...m, share } : m))))}
          />
        </div>
      )}
      {!pickedRow && <PictureLibrary choices={choices} value={null} values={values} onPick={pick} />}
    </>
  )
}
