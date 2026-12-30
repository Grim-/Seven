import { FILL_CHUNKS_DEFAULT, type TileFlood } from '@shared/mapLayers/tileFlood'
import { useApp } from '../../../../store/app'
import { toast } from '../../../../store/toasts'
import { failed } from '../../../../lib/notify'
import type { MapToolContext } from '../MapTool'
import { windowWork } from '../../../../store/work'

/** The most chunks one fill may load, as set (`fillChunkLimit`). */
export function fillChunkLimit(): number {
  return useApp.getState().settings?.fillChunkLimit ?? FILL_CHUNKS_DEFAULT
}

/**
 * Fills a layer's `flood` as it grows: the chunks it reaches that aren't loaded are loaded for it, up to the most one
 * fill may load, and what it fills is painted (`paint`, settling once painted). Where it stops with more past it, a note
 * says so and can go on from there with as many chunks again.
 */
export async function fillHolding(ctx: MapToolContext, layer: string, flood: TileFlood, paint: (tiles: number[]) => Promise<void>): Promise<void> {
  const pin = `fill-${layer}`
  let painted = 0
  const step = async (): Promise<void> => {
    const most = fillChunkLimit()
    try {
      // Reported as work on the map; where it stops shows on the work as well as in the note. A failure is thrown on
      // to the tool, which routes it; the work only shows it failed.
      const stop = await windowWork.run(
        { label: 'Filling', area: 'maps', unit: 'sections', subject: ctx.map.id, blocking: true, cancellable: true },
        async (work) => {
          const reached = await flood.grow((keys) => ctx.holdChunks(layer, keys, pin), most, work)
          if (work.signal.aborted) return { stopped: false, waiting: [] }
          const fresh = flood.tiles.slice(painted)
          painted = flood.tiles.length
          if (fresh.length) await paint(fresh)
          return reached
        },
        true
      )
      if (stop.stopped)
        toast.info('Fill paused at section limit', `Filled ${most} sections; ${stop.waiting.length} more lie past them.`, {
          label: 'Continue',
          onSelect: () => void step().catch(failed('Could not continue filling'))
        })
    } finally {
      ctx.releaseChunks(pin)
    }
  }
  await step()
}
