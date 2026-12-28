import { useMemo } from 'react'
import { tilesInView, type HeldMap } from '@shared/mapLayers'
import { overviewKeysOver, overviewLevels, overviewPlace } from '@shared/mapLayers/overview'
import { mapSpaces } from '@shared/mapLayers/completeMap'
import { useViewArea } from '../space/viewZoom'
import { useOverviewPictures } from './useOverviewPictures'

/**
 * One space of a map seen from afar, drawn from its stored overview (`held.overview`) at `level`: only the pictures over the view are
 * read, each once, and read again when the stored map changes. Nothing of the map's chunks is read.
 */
export function OverviewPictures({ held, space, level }: { held: HeldMap; space: string; level: number }) {
  const view = useViewArea()
  const map = held.outline
  const area = mapSpaces(map).find((l) => l.id === space)?.area
  const shown = area ? Math.min(level, overviewLevels(area) - 1) : level
  const keys = useMemo(() => (view && area ? overviewKeysOver(area, shown, tilesInView(view, map.tile)) : []), [view, area, shown, map.tile])
  const urls = useOverviewPictures(held, space, shown, keys)
  return (
    <div className="pointer-events-none absolute left-0 top-0">
      {keys.map((key) => {
        const url = urls.get(key)
        if (!url) return null
        const { column, row, span } = overviewPlace(key, shown)
        return (
          <img
            key={key}
            src={url}
            alt=""
            draggable={false}
            className="absolute max-w-none [image-rendering:pixelated]"
            style={{ left: column * map.tile.w, top: row * map.tile.h, width: span * map.tile.w, height: span * map.tile.h }}
          />
        )
      })}
    </div>
  )
}
