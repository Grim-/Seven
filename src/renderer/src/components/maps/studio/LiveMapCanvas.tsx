import { useMemo, useRef, type CSSProperties } from 'react'
import { mapResidencyBudget } from '@shared/mapLayers'
import { COLLISION_CHUNK } from '@shared/mapLayers/chunk'
import { mapBounds } from '@shared/maps'
import { cn } from '../../../lib/cn'
import { showName } from '@shared/ids'
import { boxPlace } from '../../space/boxFrame'
import { LoadingScreen } from '../../ui/LoadingScreen'
import { useGameplaySettings } from '../../play/settings/gameplaySettingsStore'
import { CellReach } from '../cells/useCellsInView'
import { LIVE_VIEW_TILES, LiveMapCamera } from '../LiveMapCamera'
import { MapCanvas, type MapCanvasProps } from '../MapCanvas'
import { MapLoadGate, MapLoadTracker, useMapLoadProgress } from '../MapLoadGate'
import { LiveMapOverview } from '../MapOverview'

export interface LiveMapCanvasProps extends Omit<MapCanvasProps, 'camera' | 'still'> {
  /** How strongly the tile grid shows (0–1); null for none. */
  grid?: number | null
  /** Off, a big map has no minimap. */
  overview?: boolean
  /** The size (in tiles) of the stamp held over it: the view zooms out until the map and it both fit. */
  stamp?: { width: number; height: number } | null
}

/** The chunks a view zoomed out to `LIVE_VIEW_TILES` can touch: cells always show that far out. */
const LIVE_VIEW_CHUNKS = (LIVE_VIEW_TILES / COLLISION_CHUNK + 1) ** 2

/**
 * The canvas for working on (or looking over) one map layer, in every studio: it zooms out until all of it (and the
 * `stamp` held) fits, drawn from its overview from afar, a big map layer has a minimap, and the tile grid draws over it.
 * A studio adds what it draws and does, never its own camera or minimap.
 */
export function LiveMapCanvas({ grid = null, overview = true, stamp = null, overlay, className, ...props }: LiveMapCanvasProps) {
  const { map, held } = props
  const { w, h } = map.tile
  const camera = useMemo(() => new LiveMapCamera({ w, h }), [w, h])
  // Room for the biggest stamp held on this map so far, so letting go of one never pulls the view back in.
  const room = useRef({ of: '', columns: 0, rows: 0 })
  const shown = `${map.id}:${map.space}`
  if (room.current.of !== shown) room.current = { of: shown, columns: 0, rows: 0 }
  room.current.columns = Math.max(room.current.columns, stamp?.width ?? 0)
  room.current.rows = Math.max(room.current.rows, stamp?.height ?? 0)
  const bounds = mapBounds(map)
  camera.whole = held?.overview ? { w: bounds.w + room.current.columns * w, h: bounds.h + room.current.rows * h } : null
  const chunkRing = useGameplaySettings((s) => s.settings.chunkRing)
  const gate = useMemo(() => new MapLoadTracker(Boolean(held)), [map.id, map.space, held])
  const progress = useMapLoadProgress(gate)
  return (
    <MapLoadGate.Provider value={gate}>
      <div className={cn('relative min-h-0', className)}>
        <CellReach.Provider value={Math.max(LIVE_VIEW_CHUNKS, mapResidencyBudget(chunkRing).maxResidentChunks)}>
          <MapCanvas
            edge
            snapTile={grid !== null ? map.tile : undefined}
            {...props}
            camera={camera}
            overlay={
              <>
                {grid !== null && (
                  <div
                    aria-hidden
                    className="tile-grid pointer-events-none absolute z-[5]"
                    style={{ ...boxPlace(bounds), '--tile-w': `${w}px`, '--tile-h': `${h}px`, '--grid-alpha': grid } as CSSProperties}
                  />
                )}
                {overlay}
              </>
            }
            className="h-full w-full"
          />
        </CellReach.Provider>
        {overview && held && <LiveMapOverview held={held} space={map} camera={camera} />}
        {progress && !progress.settled && (
          <LoadingScreen
            title={showName(map.name)}
            progress={progress.total > 0 ? progress.done / progress.total : null}
            className="absolute inset-0 z-40 tone-ground"
            steps={[
              { label: 'Map', done: true },
              { label: 'Map sections', done: progress.chunksReady },
              {
                label: 'Terrain tiles',
                done: progress.settled,
                detail: progress.total > 0 ? `${progress.done} / ${progress.total}` : undefined
              }
            ]}
          />
        )}
      </div>
    </MapLoadGate.Provider>
  )
}
