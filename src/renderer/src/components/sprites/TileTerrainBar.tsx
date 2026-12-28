import { BrowsePick } from '../ui'
import { useTerrainTypes } from '../game/useTerrainTypes'

/** The terrain brush for painting a tileset's tiles, and the terrain of tiles left unpainted. */
export function TileTerrainBar({
  brush,
  onBrush,
  fallback,
  onFallback
}: {
  brush: string
  onBrush: (type: string) => void
  fallback: string
  onFallback: (type: string) => void
}) {
  const types = useTerrainTypes()
  return (
    <div className="flex items-center gap-1.5 phone:flex-wrap">
      <BrowsePick
        value={brush || null}
        options={types}
        placeholder="Erase"
        showGroup
        onChange={(v) => onBrush(v ?? '')}
        className="w-36"
      />
      <span className="font-label text-[9.5px] caps-8 text-faint">Rest</span>
      <BrowsePick value={fallback || null} options={types} placeholder="No terrain" showGroup onChange={(v) => onFallback(v ?? '')} className="w-36" />
    </div>
  )
}
