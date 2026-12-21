import { useEffect, useRef, useState } from 'react'
import { biomeOfCode, materialOfCode } from '@shared/extensions/mapGen/materials'
import { compAt, isGrid, type GraphValue } from '@shared/graphTypes'
import { MaterialTile } from './materials/MaterialTilesContext'
import { renderValueToCanvas } from './renderSignalToCanvas'

/** Height of a node body that shows a picture. */
export const NODE_PICTURE_HEIGHT = 150

/** Whether a value is worth a picture: it differs per cell (a Map, a field, a per-cell Tile / Biome). */
export function isSpatial(value: GraphValue | null | undefined): boolean {
  if (!value) return false
  if (value.kind === 'map') return true
  if (value.kind === 'number') return value.lanes.some(isGrid)
  if (value.kind === 'tile') return isGrid(value.code)
  if (value.kind === 'biome') return isGrid(value.id)
  return false
}

/** A value drawn as a picture filling the node body (capped to 128px to keep GPU/RAM low), with its one-line summary over it. */
export function NodePicture({ value }: { value: GraphValue }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [summary, setSummary] = useState('')
  useEffect(() => {
    const canvas = ref.current
    if (canvas) setSummary(renderValueToCanvas(canvas, value, null, 128))
    return () => {
      if (canvas) {
        canvas.width = 0
        canvas.height = 0
      }
    }
  }, [value])
  return (
    <div className="relative h-full w-full overflow-hidden tone-well-70">
      <canvas ref={ref} className="h-full w-full object-contain [image-rendering:pixelated]" />
      {summary && <span className="absolute inset-x-0 bottom-0 truncate tone-panel-80 px-1.5 py-0.5 font-data text-[9px] text-dim">{summary}</span>}
    </div>
  )
}

/** The Tile ids a single Tile / Biome value shows: a Biome's rule materials, a Tile itself. */
function identityTiles(value: GraphValue): string[] {
  if (value.kind === 'tile' && !isGrid(value.code)) return [materialOfCode(compAt(value.code, 0, 1))?.id ?? ''].filter(Boolean)
  if (value.kind !== 'biome' || isGrid(value.id)) return []
  const biome = biomeOfCode(compAt(value.id, 0, 1))
  const tiles = biome && biome.code !== 0 ? biome.rules.map((r) => r.material) : [materialOfCode(compAt(value.main, 0, 1))?.id ?? '']
  return [...new Set(tiles.filter(Boolean))]
}

/** A single value drawn faintly behind the node's body line: a Biome's tiles, a Tile, a Color. */
export function NodeBackdrop({ value }: { value: GraphValue | null | undefined }) {
  if (!value) return null
  const tiles = identityTiles(value)
  if (tiles.length) {
    return (
      <div aria-hidden className="pointer-events-none absolute inset-0 flex overflow-hidden opacity-35">
        {tiles.map((id) => (
          <span key={id} className="flex min-w-0 flex-1 items-center justify-center overflow-hidden [&>*]:h-full [&>*]:w-full">
            <MaterialTile materialId={id} size={28} />
          </span>
        ))}
      </div>
    )
  }
  if (value.kind === 'number' && value.type === 'color' && !value.lanes.some(isGrid)) {
    const [r, g, b] = [0, 1, 2].map((k) => Math.round(compAt(value.lanes[k] ?? 0, 0, 1) * 255))
    return <div aria-hidden className="pointer-events-none absolute inset-0 opacity-40" style={{ backgroundColor: `rgb(${r} ${g} ${b})` }} />
  }
  return null
}
