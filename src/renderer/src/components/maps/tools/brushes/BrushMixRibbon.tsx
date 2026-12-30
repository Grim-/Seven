import { WeightRibbon } from '../../../ui'
import type { ToolProps } from '../../../canvasEditor/toolRegistry'
import type { MapBrush } from './MapBrush'

/** How much of each thing a brush holding several lays down; nothing while it holds one or none. */
export function BrushMixRibbon<Ctx, Opts extends object>({ brush, props }: { brush: MapBrush<Ctx, Opts>; props: ToolProps<Ctx, Opts> }) {
  const { ctx, opts, setOpts } = props
  const mix = brush.mix(opts)
  if (!brush.mixes || mix.length < 2) return null
  const choices = brush.choices(ctx)
  return (
    <div className="border-b border-line/50 p-1.5">
      <WeightRibbon
        items={mix.map((m) => ({ id: m.value, label: choices.find((c) => c.value === m.value)?.label ?? m.value, weight: m.share }))}
        onChange={(value, share) => setOpts(brush.withMix(ctx, opts, mix.map((m) => (m.value === value ? { ...m, share } : m))))}
      />
    </div>
  )
}
