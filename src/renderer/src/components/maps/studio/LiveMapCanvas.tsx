import { useMemo, type CSSProperties } from 'react'
import { mapBounds } from '@shared/maps'
import { cn } from '../../../lib/cn'
import { showName } from '@shared/ids'
import { boxPlace } from '../../space/boxFrame'
import { LoadingScreen } from '../../ui/LoadingScreen'
import { LiveMapCamera } from '../LiveMapCamera'
import { MapCanvas, type MapCanvasProps } from '../MapCanvas'
import { MapLoadGate, MapLoadTracker, useMapLoadProgress } from '../MapLoadGate'
import { LiveMapOverview } from '../MapOverview'

export interface LiveMapCanvasProps extends Omit<MapCanvasProps, 'camera' | 'still'> {
  /** How strongly the tile grid shows (0–1); null for none. */
  grid?: number | null
  /** Off, a map too big to show whole has no minimap. */
  overview?: boolean
}

/**
 * The canvas for working on (or looking over) one map layer from its real tiles, in every studio: it never zooms out past
 * what `LiveMapCamera` allows, a map layer too big to show whole has a minimap, and the tile grid draws over it. A
 * studio adds what it draws and does, never its own camera or minimap.
 */
export function LiveMapCanvas({ grid = null, overview = true, overlay, className, ...props }: LiveMapCanvasProps) {
  const { map, held } = props
  const { w, h } = map.tile
  const camera = useMemo(() => new LiveMapCamera({ w, h }), [w, h])
  const gate = useMemo(() => new MapLoadTracker(Boolean(held)), [map.id, map.space, held])
  const progress = useMapLoadProgress(gate)
  return (
    <MapLoadGate.Provider value={gate}>
      <div className={cn('relative min-h-0', className)}>
        <MapCanvas
          edge
          {...props}
          camera={camera}
          overlay={
            <>
              {grid !== null && (
                <div
                  aria-hidden
                  className="tile-grid pointer-events-none absolute z-[5]"
                  style={{ ...boxPlace(mapBounds(map)), '--tile-w': `${w}px`, '--tile-h': `${h}px`, '--grid-alpha': grid } as CSSProperties}
                />
              )}
              {overlay}
            </>
          }
          className="h-full w-full"
        />
        {overview && held && <LiveMapOverview held={held} space={map} camera={camera} />}
        {progress && !progress.settled && (
          <LoadingScreen
            title={showName(map.name)}
            className="absolute inset-0 z-40 tone-ground"
            steps={[
              { label: 'Map', done: true },
              { label: 'Pictures', done: true },
              { label: 'Map chunks', done: progress.chunksReady },
              {
                label: 'Chunk images',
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
