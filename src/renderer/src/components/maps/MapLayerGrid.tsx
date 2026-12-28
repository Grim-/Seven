import { useMemo } from 'react'
import { Layers, Plus } from 'lucide-react'
import type { HeldMap } from '@shared/mapLayers'
import { mapSpaces } from '@shared/mapLayers/completeMap'
import type { MapData, MapLayerData } from '@shared/maps'
import { cn } from '../../lib/cn'
import { MapLayerThumb } from './MapLayerSwitcher'

export interface MapLayerGridProps {
  map: MapData
  held: HeldMap | null
  /** Currently selected layer ID. */
  value: string
  /** Optional ID of the layer the source object sits on (marked as "Current"). */
  currentLayerId?: string | null
  onChange: (layer: MapLayerData) => void
  onAddLayer?: () => void
  className?: string
}

/**
 * Visual card grid of a map's layers/floors (`MapLayerData` spaces) with live rendered overview thumbnails.
 * Used anywhere a creator picks a destination floor/layer (PassageEditor, PlaceDoors, Map Studio, World Studio).
 */
export function MapLayerGrid({
  map,
  held,
  value,
  currentLayerId,
  onChange,
  onAddLayer,
  className
}: MapLayerGridProps) {
  const spaces = useMemo(() => mapSpaces(map), [map.layers])

  if (spaces.length === 0) {
    return (
      <div className={cn('flex items-center justify-between gap-2 border border-line/50 tone-well-50 p-2.5 text-[11.5px] text-dim', className)}>
        <span className="flex items-center gap-1.5">
          <Layers className="h-3.5 w-3.5 text-faint" />
          No map layers yet.
        </span>
        {onAddLayer && (
          <button
            type="button"
            onClick={onAddLayer}
            className="inline-flex cursor-pointer items-center gap-1 border border-accent/60 bg-accent/10 px-2 py-0.5 font-label text-[10px] font-bold caps-5 text-accent hover:border-accent"
          >
            <Plus className="h-3 w-3" /> Add Layer
          </button>
        )}
      </div>
    )
  }

  return (
    <div className={cn('grid grid-cols-2 gap-1.5', className)}>
      {spaces.map((space) => {
        const selected = space.id === value
        const isCurrent = Boolean(currentLayerId && space.id === currentLayerId)
        return (
          <button
            key={space.id}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(space)}
            title={`${space.name} · ${space.area.columns}×${space.area.rows} tiles`}
            className={cn(
              'group flex min-w-0 cursor-pointer flex-col overflow-hidden border text-left transition-colors',
              selected ? 'border-accent bg-accent/15' : 'border-line/55 tone-well-70 hover:border-accent'
            )}
          >
            <span className="relative flex h-16 w-full items-center justify-center overflow-hidden border-b border-line/40 bg-bg">
              <MapLayerThumb held={held} space={space} size={60} />
              {isCurrent && (
                <span className="absolute right-1 top-1 border border-line/60 bg-bg/90 px-1 py-0.5 font-label text-[8px] font-bold caps-5 text-dim">
                  Here
                </span>
              )}
            </span>
            <span className="flex min-w-0 items-baseline gap-1.5 px-2 py-1">
              <span className={cn('truncate font-ui text-[11.5px] font-semibold', selected ? 'text-accent' : 'text-ink')}>
                {space.name}
              </span>
              <span className="ml-auto shrink-0 font-data text-[9.5px] text-faint">
                {space.area.columns}×{space.area.rows}
              </span>
            </span>
          </button>
        )
      })}
      {onAddLayer && (
        <button
          type="button"
          onClick={onAddLayer}
          title="Add a new floor or map layer to this map"
          className="flex min-h-[88px] cursor-pointer flex-col items-center justify-center gap-1 border border-dashed border-line/60 tone-well-50 p-2 text-dim transition-colors hover:border-accent hover:text-accent"
        >
          <Plus className="h-4 w-4" />
          <span className="font-label text-[10px] font-bold caps-5">New Layer</span>
        </button>
      )}
    </div>
  )
}
