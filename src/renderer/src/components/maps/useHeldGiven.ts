import { useMemo, useRef } from 'react'
import type { GivenMap } from '@shared/graphTypes'
import { layerAreas, type HeldMap } from '@shared/mapLayers'
import { findLayer, type MapLayerData } from '@shared/maps'
import { madeWindowValue, readMadeWindow, storedMadeSize } from '@shared/mapGen/storedMap'
import type { HeldDraft, MapLens } from './useHeldDraft'

const HOLD = 'made-given'

/**
 * What a graph that changes a map is given from the complete map `layer` in a held draft: what its generator made, read
 * an area at a time, holding only the chunks each area reaches while it is read (edits not saved yet included), at its
 * size. Named by the layer's revision, so it is read again only when its chunks change. Undefined when there is no
 * such layer or it was never generated.
 */
export function useHeldGiven<T>(draft: Pick<HeldDraft<T>, 'hold' | 'release'>, lens: MapLens<T>, held: HeldMap, layer: MapLayerData | null): GivenMap | undefined {
  const hands = useRef(draft)
  hands.current = draft
  const reads = useRef(0)
  const id = layer?.id ?? null
  const size = layer && 'made' in layer ? storedMadeSize(layer.made) : null
  const revision = id ? held.revision(id) : 0
  return useMemo(() => {
    if (!id || !size) return undefined
    const read = async (area: Parameters<GivenMap['reader']['read']>[0]) => {
      const name = `${HOLD}:${++reads.current}`
      try {
        const value = await hands.current.hold(layerAreas(held.outline, id, area), name, held.ownOnly(id))
        const found = findLayer(lens.map(value).layers, id)
        const window = found && 'made' in found ? readMadeWindow(found.made, area.column, area.row, area.columns, area.rows) : null
        if (!window) throw new Error(`${layer?.name ?? 'The map'}’s made map can’t be read there.`)
        return madeWindowValue(window, area)
      } finally {
        hands.current.release(name)
      }
    }
    return { reader: { read, key: `${id}:${revision}` }, width: size.width, height: size.height }
  }, [id, size?.width, size?.height, revision, held, lens])
}
