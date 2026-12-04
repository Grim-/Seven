import { cn } from '../../lib/cn'

export interface TerrainTileOption {
  gid: number
  label: string
  swatchClass: string
}

export const STANDARD_TILES: TerrainTileOption[] = [
  { gid: 1, label: 'Deep Ocean', swatchClass: 'bg-tint-blue/80' },
  { gid: 2, label: 'Shallow Water', swatchClass: 'bg-tint-cyan/75' },
  { gid: 3, label: 'Sand Coast', swatchClass: 'bg-tint-amber/75' },
  { gid: 4, label: 'Grassland', swatchClass: 'bg-ok/75' },
  { gid: 5, label: 'Dense Forest', swatchClass: 'bg-tint-green/80' },
  { gid: 6, label: 'Mountain Rock', swatchClass: 'bg-warn/70' },
  { gid: 7, label: 'Stone Cobble', swatchClass: 'bg-dim/65' },
  { gid: 8, label: 'Dungeon Wall', swatchClass: 'bg-well' },
  { gid: 9, label: 'Collision Blocker', swatchClass: 'bg-alert/75' }
]

interface TilePaletteBarProps {
  selectedGid: number
  onSelectGid: (gid: number) => void
  brushSize: number
  onSetBrushSize: (size: number) => void
  activeLayerName?: string
  erasing?: boolean
}

/**
 * Compact inline terrain swatch + brush size strip rendered inside `OverlayToolbar`'s
 * contextual options bar when Paint or Erase is active — zero duplicate stacked bars.
 */
export function TilePaletteBar({
  selectedGid,
  onSelectGid,
  brushSize,
  onSetBrushSize,
  activeLayerName = 'Ground',
  erasing = false
}: TilePaletteBarProps) {
  return (
    <div className="flex flex-wrap items-center gap-2 select-none">
      <div className="flex items-center gap-1.5 border-r border-line/40 pr-2">
        <span className="font-label text-[9px] caps-8 text-faint">{erasing ? 'Erasing' : 'Layer'}</span>
        <span className="max-w-[110px] truncate font-ui text-[11px] font-semibold text-secondary-ink">
          {activeLayerName}
        </span>
      </div>

      {!erasing && (
        <div className="flex items-center gap-1">
          {STANDARD_TILES.map((t) => {
            const isSelected = selectedGid === t.gid
            return (
              <button
                key={t.gid}
                type="button"
                onClick={() => onSelectGid(t.gid)}
                title={`${t.label} (GID ${t.gid})`}
                className={cn(
                  'h-6 w-6 border transition-transform cursor-pointer',
                  t.swatchClass,
                  isSelected
                    ? 'scale-110 border-accent ring-1 ring-accent'
                    : 'border-line/70 hover:scale-105 hover:border-ink'
                )}
              />
            )
          })}
        </div>
      )}

      <div className="flex items-center gap-1 border-l border-line/40 pl-2">
        <span className="font-label text-[9px] caps-8 text-faint">Brush</span>
        {[1, 2, 3].map((size) => (
          <button
            key={size}
            type="button"
            onClick={() => onSetBrushSize(size)}
            title={`Brush size ${size}×${size} tiles`}
            className={cn(
              'flex h-6 w-6 items-center justify-center border font-data text-[10.5px] font-bold transition-colors cursor-pointer',
              brushSize === size
                ? 'border-accent bg-accent/20 text-accent'
                : 'border-line/50 tone-well-40 text-dim hover:text-ink'
            )}
          >
            {size}×
          </button>
        ))}
      </div>
    </div>
  )
}
