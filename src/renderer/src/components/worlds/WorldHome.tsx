import { useMemo, useState } from 'react'
import { Compass, Download, FileUp, Play, Plus, Sparkles, Trash2 } from 'lucide-react'
import type { WorldMeta } from '@shared/world'
import { cn } from '../../lib/cn'
import { useApp } from '../../store/app'
import { usePlayHandoff } from '../../store/playHandoff'
import { AssetMedia } from '../pictures/AssetMedia'
import { openPortableExport, openPortableImport } from '../portability/portabilityStore'
import { Button, SearchBar, openMenu, type MenuItem } from '../ui'

interface Props {
  worlds: readonly WorldMeta[]
  onOpenWorld: (worldId: string) => void
  onCreateWorld: () => void
  onDeleteWorld: (world: WorldMeta) => void
}

/**
 * World Studio Landing Page — matches `MapHome` and `StoryboardHome` so every Studio
 * in Seven shares one unmistakable visual entry flow.
 */
export function WorldHome({ worlds, onOpenWorld, onCreateWorld, onDeleteWorld }: Props) {
  const [search, setSearch] = useState('')

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    const sorted = [...worlds].sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0))
    if (!q) return sorted
    return sorted.filter(
      (w) =>
        w.name.toLowerCase().includes(q) ||
        w.id.toLowerCase().includes(q) ||
        (w.tags ?? []).some((t) => t.toLowerCase().includes(q)) ||
        (w.launch?.premise ?? '').toLowerCase().includes(q)
    )
  }, [worlds, search])

  const playWorld = (w: WorldMeta) => {
    usePlayHandoff.getState().request({ worldId: w.id, mode: 'enter_save' })
    useApp.getState().setView('play')
  }

  const menuFor = (w: WorldMeta): MenuItem[] => [
    { label: 'Open in World Studio', icon: <Compass className="h-3.5 w-3.5 text-ok" />, onSelect: () => onOpenWorld(w.id) },
    { label: 'Play This World', icon: <Play className="h-3.5 w-3.5 text-accent" />, onSelect: () => playWorld(w) },
    {
      label: 'Export World…',
      icon: <Download className="h-3.5 w-3.5" />,
      onSelect: () => openPortableExport({ items: [{ kind: 'world', id: w.id, title: w.name }] })
    },
    { label: '', separator: true },
    { label: 'Delete World', icon: <Trash2 className="h-3.5 w-3.5 text-alert" />, danger: true, onSelect: () => onDeleteWorld(w) }
  ]

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-y-auto bg-bg p-5 font-ui text-ink">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-5">
        {/* Studio Header */}
        <section className="flex flex-col gap-3 border border-l-2 border-ok/40 border-l-ok tone-panel-85 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center border border-ok/60 bg-ok/14 text-ok">
                <Compass className="h-5 w-5" />
              </div>
              <div className="flex flex-col">
                <h1 className="font-display text-[17px] font-bold tracking-wide text-ink">World Studio</h1>
                <span className="text-[11.5px] text-dim">
                  Build living worlds — regions, places, maps, factions, cast, storyboards, and logic boards
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" variant="primary" icon={<Sparkles className="h-3.5 w-3.5" />} onClick={onCreateWorld}>
                Forge New World
              </Button>
              <Button
                size="sm"
                variant="secondary"
                icon={<FileUp className="h-3.5 w-3.5" />}
                onClick={() =>
                  openPortableImport({
                    targetKind: 'world',
                    onImported: (imported) => {
                      const first = imported.find((i) => i.kind === 'world' && i.id)
                      if (first?.id) onOpenWorld(first.id)
                    }
                  })
                }
              >
                Import World
              </Button>
            </div>
          </div>
        </section>

        {/* Visual World Gallery */}
        <section className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-label text-[10.5px] font-bold caps-12 text-ok">
              Your Worlds ({filtered.length})
            </span>
            {worlds.length > 0 && (
              <div className="w-60">
                <SearchBar value={search} onChange={setSearch} placeholder="Filter worlds…" />
              </div>
            )}
          </div>

          {filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 border border-dashed border-line/50 tone-well-40 py-14 text-center">
              <Compass className="h-7 w-7 text-ok/60" />
              <div className="flex flex-col gap-1">
                <span className="font-display text-[14px] font-bold text-ink">
                  {worlds.length === 0 ? 'No Worlds Yet' : 'No Worlds Match'}
                </span>
                <span className="text-[12px] text-dim">
                  {worlds.length === 0
                    ? 'Forge your first world with its own atmosphere, cover art, starting map, and cast.'
                    : 'Try a different search filter.'}
                </span>
              </div>
              {worlds.length === 0 && (
                <Button size="sm" variant="primary" icon={<Plus className="h-3.5 w-3.5" />} onClick={onCreateWorld}>
                  Forge First World
                </Button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3.5 tablet:grid-cols-2 lg:grid-cols-3">
              {filtered.map((w) => {
                const recordCount = w.types.reduce((sum, t) => sum + t.count, 0)
                const cover = w.launch?.coverImage
                return (
                  <div
                    key={w.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => onOpenWorld(w.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        onOpenWorld(w.id)
                      }
                    }}
                    onContextMenu={(e) => openMenu(e, w.name, menuFor(w))}
                    className={cn(
                      'group relative flex flex-col overflow-hidden border border-l-2 border-line/55 border-l-ok tone-panel-80 text-left transition-colors hover:border-ok cursor-pointer'
                    )}
                  >
                    <div className="relative h-36 w-full overflow-hidden border-b border-line/40 bg-bg">
                      {cover ? (
                        <AssetMedia id={cover} className="h-full w-full object-cover" />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center bg-[radial-gradient(circle_at_30%_30%,color-mix(in_srgb,var(--color-ok)_14%,transparent),transparent_65%)]">
                          <Compass className="h-9 w-9 text-ok/35" />
                        </div>
                      )}
                      <div className="absolute right-2 top-2 flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                        <button
                          type="button"
                          title={`Play "${w.name}"`}
                          onClick={(e) => {
                            e.stopPropagation()
                            playWorld(w)
                          }}
                          className="inline-flex h-7 items-center gap-1 border border-accent/60 tone-panel-90 px-2 font-label text-[9.5px] font-bold caps-8 text-accent hover:bg-accent/20 cursor-pointer"
                        >
                          <Play className="h-3 w-3" />
                          Play
                        </button>
                        <button
                          type="button"
                          title={`Delete "${w.name}"`}
                          onClick={(e) => {
                            e.stopPropagation()
                            onDeleteWorld(w)
                          }}
                          className="inline-flex h-7 w-7 items-center justify-center border border-line/60 tone-panel-90 text-dim hover:border-alert hover:text-alert cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <span className="pointer-events-none absolute bottom-1.5 right-2 border border-line/55 tone-panel-90 px-1.5 py-0.5 font-data text-[9.5px] text-dim">
                        {recordCount} record{recordCount === 1 ? '' : 's'}
                      </span>
                    </div>

                    <div className="flex flex-col gap-1.5 p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-display text-[14px] font-bold text-ink group-hover:text-ok">
                          {w.name}
                        </span>
                        <span className="shrink-0 font-data text-[9.5px] text-faint">
                          {w.updatedAt ? new Date(w.updatedAt).toLocaleDateString() : ''}
                        </span>
                      </div>

                      {w.launch?.premise && (
                        <p className="line-clamp-2 text-[11px] leading-snug text-dim">{w.launch.premise}</p>
                      )}

                      {w.tags && w.tags.length > 0 && (
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {w.tags.slice(0, 4).map((tg) => (
                            <span key={tg} className="border border-ok/35 bg-ok/8 px-1.5 py-0.5 font-label text-[9px] font-bold caps-8 text-ok">
                              {tg}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
