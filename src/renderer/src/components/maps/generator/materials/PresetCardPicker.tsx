import { useMemo, useState } from 'react'
import { cn } from '../../../../lib/cn'
import { Popover, SearchBox } from '../../../ui'
import { MaterialTile } from './MaterialTilesContext'

export interface PresetCard {
  id: string
  label: string
  description: string
  /** Optional section heading when mixing distinct card kinds (e.g. Biomes & Tiles). */
  group?: string
  /** Materials the preset paints, shown as a strip of real tiles; without them the card shows its description. */
  materials?: readonly string[]
}

function MaterialStrip({ materials, size, max }: { materials: readonly string[]; size: number; max?: number }) {
  const unique = [...new Set(materials)]
  const shown = max !== undefined ? unique.slice(0, max) : unique
  const overflow = unique.length - shown.length
  return (
    <span className="flex min-w-0 shrink-0 items-center overflow-hidden border border-line/40">
      {shown.map((id) => (
        <span key={id} className="shrink-0 overflow-hidden" style={{ width: size, height: size }}>
          <MaterialTile materialId={id} size={size} />
        </span>
      ))}
      {overflow > 0 && (
        <span className="flex h-full items-center tone-panel-80 px-1 font-data text-[9px] text-dim" style={{ height: size }}>
          +{overflow}
        </span>
      )}
    </span>
  )
}

/** Swatch trigger + popover of preset cards in a visual grid (tile squares for single materials, 2-col cards for biomes). */
export function PresetCardPicker({
  cards,
  value,
  title,
  onChange,
  dense = false
}: {
  cards: readonly PresetCard[]
  value: string
  title: string
  onChange: (id: string) => void
  /** Small enough for a node's port row. */
  dense?: boolean
}) {
  const [query, setQuery] = useState('')
  const current = cards.find((c) => c.id === value)

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase()
    const filtered = q ? cards.filter((c) => c.label.toLowerCase().includes(q) || c.description.toLowerCase().includes(q)) : cards
    const byGroup = new Map<string, PresetCard[]>()
    for (const c of filtered) {
      const key = c.group ?? ''
      const list = byGroup.get(key)
      if (list) list.push(c)
      else byGroup.set(key, [c])
    }
    return [...byGroup.entries()].map(([name, items]) => ({
      name,
      items,
      tileGrid: items.length > 0 && items.every((c) => c.materials?.length === 1)
    }))
  }, [cards, query])

  return (
    <Popover
      align="start"
      side="bottom"
      className="w-[356px] p-2"
      title={title}
      trigger={
        <span
          title={current?.description}
          className={cn(
            'inline-flex w-full cursor-pointer items-center gap-1.5 overflow-hidden border border-line/55 tone-well-70 px-1.5 hover:border-accent',
            dense ? 'h-6' : 'h-8'
          )}
        >
          <span className="min-w-0 flex-1 truncate font-ui text-[11px] font-semibold text-ink">{current?.label ?? value}</span>
          {current?.materials && current.materials.length > 0 && (
            <MaterialStrip
              materials={current.materials}
              size={current.materials.length === 1 ? (dense ? 16 : 20) : dense ? 14 : 18}
              max={dense ? 4 : 6}
            />
          )}
        </span>
      }
    >
      {(close) => (
        <div className="flex flex-col gap-2 font-ui">
          {cards.length > 10 && (
            <SearchBox value={query} onChange={setQuery} placeholder="Filter…" className="h-7 text-[11px]" />
          )}
          <div className="flex max-h-80 flex-col gap-2.5 overflow-y-auto pr-0.5">
            {groups.length === 0 ? (
              <span className="py-4 text-center text-[11px] text-dim">No matching items.</span>
            ) : (
              groups.map((g) => (
                <div key={g.name || '_all'} className="flex flex-col gap-1.5">
                  {g.name && (
                    <span className="font-label text-[9.5px] font-bold uppercase tracking-wider text-faint">{g.name}</span>
                  )}
                  {g.tileGrid ? (
                    <div className="grid grid-cols-[repeat(5,62px)] gap-1.5">
                      {g.items.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          title={c.description}
                          onClick={() => {
                            onChange(c.id)
                            close()
                          }}
                          className={cn(
                            'flex w-[62px] cursor-pointer flex-col items-center gap-1 border p-1 transition-colors',
                            c.id === value
                              ? 'border-accent bg-accent/18 text-ink'
                              : 'border-line/45 tone-well-60 text-dim hover:border-accent/60 hover:text-ink'
                          )}
                        >
                          <span className="h-10 w-10 overflow-hidden border border-line/35">
                            <MaterialTile materialId={c.materials![0]} size={40} />
                          </span>
                          <span className="w-full truncate text-center text-[9.5px] font-semibold">{c.label}</span>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-1.5">
                      {g.items.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          title={c.description}
                          onClick={() => {
                            onChange(c.id)
                            close()
                          }}
                          className={cn(
                            'flex min-w-0 cursor-pointer flex-col items-start gap-1 overflow-hidden border p-1.5 text-left transition-colors',
                            c.id === value
                              ? 'border-accent bg-accent/18 text-ink'
                              : 'border-line/45 tone-well-60 text-dim hover:border-accent/60 hover:text-ink'
                          )}
                        >
                          <span className="w-full truncate text-[11px] font-semibold">{c.label}</span>
                          {c.materials ? (
                            <MaterialStrip materials={c.materials} size={20} max={7} />
                          ) : (
                            <span className="line-clamp-2 text-[10px] leading-snug text-dim">{c.description}</span>
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </Popover>
  )
}
