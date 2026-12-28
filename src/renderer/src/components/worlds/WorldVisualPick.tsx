import { useMemo, useState } from 'react'
import { Globe } from 'lucide-react'
import { cn } from '../../lib/cn'
import { engine } from '../../lib/ipc'
import { useLive } from '../../lib/useLive'
import { useWorldMapOutlines } from '../maps/useMap'
import { SearchBar } from '../ui/SearchBar'
import { WorldMapThumb } from './WorldMapPick'

function WorldCardThumb({ worldId }: { worldId: string }) {
  const atlas = useWorldMapOutlines(worldId)
  const first = atlas?.outlines[0]
  if (!first) {
    return (
      <span className="flex h-full w-full items-center justify-center bg-bg text-faint">
        <Globe className="h-4 w-4" />
      </span>
    )
  }
  return <WorldMapThumb world={worldId} outline={first} />
}

export interface WorldVisualPickProps {
  value: string
  /** Optional world ID to exclude (e.g. the current world). */
  excludeWorldId?: string
  onChange: (worldId: string) => void
  className?: string
}

/**
 * Pictorial card grid of Seven Worlds showing each world's first-map preview thumbnail + name.
 */
export function WorldVisualPick({ value, excludeWorldId, onChange, className }: WorldVisualPickProps) {
  const [query, setQuery] = useState('')
  const worlds = useLive(() => engine('worlds.list'), 'worlds.changed', []) ?? []

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return worlds.filter((w) => {
      if (excludeWorldId && w.id === excludeWorldId) return false
      if (!q) return true
      return w.name.toLowerCase().includes(q)
    })
  }, [worlds, excludeWorldId, query])

  return (
    <div className={cn('flex flex-col gap-2', className)}>
      {worlds.length > 4 && <SearchBar value={query} onChange={setQuery} placeholder="Search worlds…" />}
      <div className="grid max-h-64 grid-cols-2 gap-1.5 overflow-y-auto pr-0.5">
        {filtered.map((w) => {
          const selected = w.id === value
          return (
            <button
              key={w.id}
              type="button"
              aria-pressed={selected}
              onClick={() => onChange(w.id)}
              title={w.name}
              className={cn(
                'group flex min-w-0 cursor-pointer flex-col overflow-hidden border text-left transition-colors',
                selected ? 'border-accent bg-accent/15' : 'border-line/55 tone-well-70 hover:border-accent'
              )}
            >
              <span className="block h-16 w-full overflow-hidden border-b border-line/40 bg-bg">
                <WorldCardThumb worldId={w.id} />
              </span>
              <span className={cn('truncate px-2 py-1 font-ui text-[11.5px] font-semibold', selected ? 'text-accent' : 'text-ink')}>
                {w.name}
              </span>
            </button>
          )
        })}
      </div>
      {filtered.length === 0 && (
        <span className="py-2 text-center font-ui text-[11px] text-faint">
          {query.trim() ? 'No matching worlds.' : 'No other worlds yet.'}
        </span>
      )}
    </div>
  )
}
