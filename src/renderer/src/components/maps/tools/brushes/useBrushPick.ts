import { useViewPlace } from '../../../../lib/viewPlace'
import type { ToolProps } from '../../../canvasEditor/toolRegistry'
import type { MapBrush } from './MapBrush'

const MAX_RECENT = 8

/** What a brush offers and holds, and picking from it (its recent picks remembered per brush). */
export function useBrushPick<Ctx, Opts extends object>(brush: MapBrush<Ctx, Opts>, { ctx, opts, setOpts }: ToolProps<Ctx, Opts>) {
  const [recent, setRecent] = useViewPlace<string[]>(`brush.recent.${brush.id}`, [])
  return {
    choices: brush.choices(ctx),
    values: brush.mix(opts).map((m) => m.value),
    recent,
    pick: (value: string, add: boolean) => {
      setOpts(brush.withMix(ctx, opts, brush.picked(opts, value, add)))
      setRecent([value, ...recent.filter((v) => v !== value)].slice(0, MAX_RECENT))
    }
  }
}
