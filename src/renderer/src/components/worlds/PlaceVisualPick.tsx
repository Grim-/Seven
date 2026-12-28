import { useMemo, useState } from 'react'
import { DoorOpen, Image as ImageIcon, MapPin, Plus } from 'lucide-react'
import type { WorldMapUse } from '@shared/maps'
import { readPlaceStage } from '@shared/stageSet'
import type { WorldEntity } from '@shared/world'
import { cn } from '../../lib/cn'
import { assetUrl, useAsset } from '../../store/data'
import { SearchBar } from '../ui/SearchBar'

function PlaceCardThumb({ image }: { image?: string }) {
  const isDirect = Boolean(image && (image.startsWith('data:') || image.startsWith('http') || image.includes('/')))
  const asset = useAsset(isDirect ? '' : image ?? '')
  const src = isDirect ? image : asset ? assetUrl(asset) : ''
  if (!src) {
    return (
      <span className="flex h-full w-full items-center justify-center bg-bg text-faint">
        <ImageIcon className="h-4 w-4" />
      </span>
    )
  }
  return <img src={src} alt="" className="h-full w-full object-cover" draggable={false} />
}

export interface PlaceVisualPickProps {
  places: Record<string, Record<string, unknown>>
  uses?: WorldMapUse[]
  value: string
  /** Optional filter predicate (e.g. only unbound places in current parent). */
  filter?: (key: string) => boolean
  onChange: (placeKey: string) => void
  onCreateNew?: () => void
  createLabel?: string
  className?: string
}

/**
 * Pictorial card grid of World Places showing each Place's `StageSet` backdrop (or Place art) and entry badge
 * (`Visual Scene` vs `Interior Map`). Replaces plain text dropdowns when picking a Place destination.
 */
export function PlaceVisualPick({
  places,
  uses = [],
  value,
  filter,
  onChange,
  onCreateNew,
  createLabel = 'New Place',
  className
}: PlaceVisualPickProps) {
  const [query, setQuery] = useState('')

  const items = useMemo(() => {
    const q = query.trim().toLowerCase()
    return Object.entries(places)
      .filter(([key, rec]) => {
        if (filter && !filter(key)) return false
        if (!q) return true
        const name = String(rec.Name || key).toLowerCase()
        return name.includes(q) || key.toLowerCase().includes(q)
      })
      .map(([key, rec]) => {
        const stage = readPlaceStage(rec as WorldEntity)
        const image = stage?.backdrop || (typeof rec.Image === 'string' ? rec.Image : '') || (typeof rec.Picture === 'string' ? rec.Picture : '')
        const doorCount = uses.reduce((n, u) => n + (u.entrances?.[key]?.doors.length ?? 0), 0)
        return {
          key,
          name: String(rec.Name || key),
          image,
          doorCount
        }
      })
  }, [places, uses, filter, query])

  return (
    <div className={cn('flex flex-col gap-2', className)}>
      {Object.keys(places).length > 4 && (
        <SearchBar value={query} onChange={setQuery} placeholder="Search places…" />
      )}
      <div className="grid max-h-64 grid-cols-2 gap-1.5 overflow-y-auto pr-0.5">
        {items.map((item) => {
          const selected = item.key === value
          return (
            <button
              key={item.key}
              type="button"
              aria-pressed={selected}
              onClick={() => onChange(item.key)}
              title={item.name}
              className={cn(
                'group flex min-w-0 cursor-pointer flex-col overflow-hidden border text-left transition-colors',
                selected ? 'border-accent bg-accent/15' : 'border-line/55 tone-well-70 hover:border-accent'
              )}
            >
              <span className="relative block h-16 w-full overflow-hidden border-b border-line/40 bg-bg">
                <PlaceCardThumb image={item.image} />
                <span className="absolute right-1 top-1 inline-flex items-center gap-0.5 border border-line/60 bg-bg/90 px-1 py-0.5 font-label text-[8px] font-bold caps-5 text-dim">
                  {item.doorCount > 0 ? <DoorOpen className="h-2.5 w-2.5 text-accent" /> : <MapPin className="h-2.5 w-2.5 text-accent" />}
                  {item.doorCount > 0 ? 'Map' : 'Scene'}
                </span>
              </span>
              <span className={cn('truncate px-2 py-1 font-ui text-[11.5px] font-semibold', selected ? 'text-accent' : 'text-ink')}>
                {item.name}
              </span>
            </button>
          )
        })}
        {onCreateNew && (
          <button
            type="button"
            onClick={onCreateNew}
            className="flex min-h-[88px] cursor-pointer flex-col items-center justify-center gap-1 border border-dashed border-line/60 tone-well-50 p-2 text-dim transition-colors hover:border-accent hover:text-accent"
          >
            <Plus className="h-4 w-4" />
            <span className="font-label text-[10px] font-bold caps-5">{createLabel}</span>
          </button>
        )}
      </div>
      {items.length === 0 && !onCreateNew && (
        <span className="py-2 text-center font-ui text-[11px] text-faint">
          {query.trim() ? 'No matching places.' : 'No places in this world yet.'}
        </span>
      )}
    </div>
  )
}
