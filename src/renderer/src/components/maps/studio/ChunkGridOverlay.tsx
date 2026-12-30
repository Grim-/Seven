import { useMemo } from 'react'
import { Plus } from 'lucide-react'
import { COLLISION_CHUNK, readChunkKey } from '@shared/mapLayers/chunk'
import { chunkBoundsPx, contiguousChunkNeighbors } from '@shared/mapLayers/chunkGridEdit'
import { cn } from '../../../lib/cn'

/**
 * Lightweight section boundary overlay for the detailed tile canvas (shown when Paint/Erase/Stamp is active).
 * While stamping (`stamping = true`), outer `+` buttons are hidden so the pointer can freely place stamps
 * anywhere across contiguous new sections without hitting blocking buttons.
 */
export function ChunkGridOverlay({
  activeChunks,
  tile,
  zoom,
  onAddChunk,
  stamping = false
}: {
  activeChunks: readonly string[]
  tile: { w: number; h: number }
  zoom: number
  onAddChunk: (cx: number, cy: number) => void
  stamping?: boolean
}) {
  const neighbors = useMemo(() => contiguousChunkNeighbors(activeChunks), [activeChunks])
  const chunkW = COLLISION_CHUNK * tile.w
  const chunkH = COLLISION_CHUNK * tile.h
  const inv = 1 / zoom
  const borderPx = Math.max(1, Math.round(1.5 * inv))

  return (
    <div className="pointer-events-none absolute left-0 top-0 z-[15]">
      {/* Subtle section boundary lines */}
      {activeChunks.map((key) => {
        const bounds = chunkBoundsPx(key, tile)
        if (!bounds) return null
        return (
          <div
            key={key}
            style={{
              left: bounds.x,
              top: bounds.y,
              width: bounds.w,
              height: bounds.h,
              borderWidth: `${borderPx}px`
            }}
            className="pointer-events-none absolute border-line/40"
          />
        )
      })}

      {/* Open contiguous edge `+` slots outside existing sections (hidden while stamping so pointer never gets blocked) */}
      {!stamping &&
        neighbors.map(({ cx, cy, key }) => {
          const parsed = readChunkKey(key)
          if (!parsed) return null
          return (
            <button
              key={`add:${key}`}
              type="button"
              style={{
                left: cx * chunkW,
                top: cy * chunkH,
                width: chunkW,
                height: chunkH,
                borderWidth: `${borderPx}px`
              }}
              onPointerDown={(e) => {
                if (e.button === 0) e.stopPropagation()
              }}
              onClick={(e) => {
                e.stopPropagation()
                onAddChunk(cx, cy)
              }}
              title={`Add map section at (${cx}, ${cy})`}
              className={cn(
                'shell-add pointer-events-auto absolute flex items-center justify-center tone-well-25 transition-colors hover:bg-accent/12 cursor-pointer'
              )}
            >
              <div
                style={{ transform: `scale(${Math.min(12, inv)})`, transformOrigin: 'center center' }}
                className="flex items-center gap-1 border border-line/50 tone-panel-85 px-2 py-1 backdrop-blur-sm"
              >
                <Plus className="h-3.5 w-3.5 text-accent" />
                <span className="whitespace-nowrap font-label text-[9.5px] font-semibold caps-10 text-ink">
                  {cx},{cy}
                </span>
              </div>
            </button>
          )
        })}
    </div>
  )
}
