import { useMemo, useState } from 'react'
import { ArrowLeft, Compass, Copy, Play, Plus, Save, Sparkles, Trash2, Users } from 'lucide-react'
import type { SaveMeta } from '@shared/game/save'
import type { WorldMeta } from '@shared/world'
import { cn } from '../../lib/cn'
import { engine } from '../../lib/ipc'
import { failed } from '../../lib/notify'
import { toast } from '../../store/toasts'
import { AssetMedia } from '../pictures/AssetMedia'
import { Button, SearchBar, askText, confirmDelete } from '../ui'
import { WorldForgeModal } from '../worlds/WorldForgeModal'

function formatTimeAgo(timestamp: number): string {
  if (!timestamp) return 'Never'
  const diff = Date.now() - timestamp
  const minutes = Math.floor(diff / 60000)
  if (minutes < 1) return 'Just now'
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  return `${days}d ago`
}

interface Props {
  worlds: readonly WorldMeta[]
  selectedWorld: WorldMeta | null
  saves: readonly SaveMeta[]
  onSelectWorld: (worldId: string | null) => void
  onContinueSave: (saveId: string) => void
  onStartNewAdventure: () => void
}

/**
 * World-first Play Tab Launcher:
 * - Step 1 (`!selectedWorld`): Clear visual World Picker + "Forge New World" right in Play Tab.
 * - Step 2 (`selectedWorld`): Visual Saves gallery tied strictly to that World + "Start New Adventure".
 */
export function PlayWorldLauncher({
  worlds,
  selectedWorld,
  saves,
  onSelectWorld,
  onContinueSave,
  onStartNewAdventure
}: Props) {
  const [search, setSearch] = useState('')
  const [forgeOpen, setForgeOpen] = useState(false)

  const filteredWorlds = useMemo(() => {
    const q = search.trim().toLowerCase()
    const sorted = [...worlds].sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0))
    if (!q) return sorted
    return sorted.filter(
      (w) =>
        w.name.toLowerCase().includes(q) ||
        (w.tags ?? []).some((t) => t.toLowerCase().includes(q)) ||
        (w.launch?.premise ?? '').toLowerCase().includes(q)
    )
  }, [worlds, search])

  const handleCopySave = (worldId: string, s: SaveMeta) => {
    askText('Copy Save', 'New copy name', `${s.name} copy`, (name) => {
      void engine('saves.create', { world: worldId, name, copy: true })
        .then(() => toast.success('Save Copied', name))
        .catch(failed('Could not copy save'))
    })
  }

  const handleDeleteSave = (s: SaveMeta) => {
    confirmDelete(
      `Delete "${s.name}"?`,
      'Everything that happened in this save is removed permanently.',
      () => engine('saves.remove', { id: s.id })
    )
  }

  if (!selectedWorld) {
    return (
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-bg p-6 font-ui text-ink">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-5">
          {/* Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 border border-l-2 border-accent/45 border-l-accent tone-panel-85 p-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center border border-accent/60 bg-accent/14 text-accent">
                <Compass className="h-5 w-5" />
              </div>
              <div className="flex flex-col">
                <h1 className="font-display text-[18px] font-bold tracking-wide text-ink">Choose Your World</h1>
                <span className="text-[12px] text-dim">
                  Pick a world to continue one of its saves or start a fresh adventure
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {worlds.length > 0 && (
                <div className="w-56">
                  <SearchBar value={search} onChange={setSearch} placeholder="Filter worlds…" />
                </div>
              )}
              <Button size="sm" variant="primary" icon={<Sparkles className="h-3.5 w-3.5" />} onClick={() => setForgeOpen(true)}>
                Forge New World
              </Button>
            </div>
          </div>

          {/* World Cards Grid */}
          {filteredWorlds.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 border border-dashed border-line/50 tone-well-40 py-16 text-center">
              <Compass className="h-8 w-8 text-accent/55" />
              <span className="font-display text-[15px] font-bold text-ink">
                {worlds.length === 0 ? 'No Worlds Yet' : 'No Worlds Match'}
              </span>
              <span className="max-w-md text-[12px] text-dim">
                {worlds.length === 0
                  ? 'Forge your first world with its own cover art, atmosphere, and starting map to begin playing.'
                  : 'Try another search query.'}
              </span>
              {worlds.length === 0 && (
                <Button size="sm" variant="primary" icon={<Sparkles className="h-3.5 w-3.5" />} onClick={() => setForgeOpen(true)}>
                  Forge Your First World
                </Button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 tablet:grid-cols-2 lg:grid-cols-3">
              {filteredWorlds.map((w) => {
                const cover = w.launch?.coverImage
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => onSelectWorld(w.id)}
                    className="group flex flex-col overflow-hidden border border-l-2 border-line/55 border-l-accent tone-panel-80 text-left transition-colors hover:border-accent cursor-pointer"
                  >
                    <div className="relative h-40 w-full overflow-hidden border-b border-line/40 bg-bg">
                      {cover ? (
                        <AssetMedia id={cover} className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center bg-[radial-gradient(circle_at_30%_30%,color-mix(in_srgb,var(--color-accent)_14%,transparent),transparent_65%)]">
                          <Compass className="h-10 w-10 text-accent/35" />
                        </div>
                      )}
                      <span className="absolute bottom-2 right-2 border border-accent/60 tone-panel-90 px-2 py-0.5 font-label text-[9.5px] font-bold caps-10 text-accent">
                        Select World →
                      </span>
                    </div>
                    <div className="flex flex-col gap-1.5 p-3.5">
                      <span className="truncate font-display text-[15px] font-bold text-ink group-hover:text-accent">
                        {w.name}
                      </span>
                      {w.launch?.premise && (
                        <p className="line-clamp-2 text-[11.5px] leading-snug text-dim">{w.launch.premise}</p>
                      )}
                      {w.tags && w.tags.length > 0 && (
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {w.tags.slice(0, 4).map((tg) => (
                            <span key={tg} className="border border-accent/35 bg-accent/8 px-1.5 py-0.5 font-label text-[9px] font-bold caps-8 text-accent">
                              {tg}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </button>
                )
              })}
            </div>
          )}
        </div>

        <WorldForgeModal
          open={forgeOpen}
          onClose={() => setForgeOpen(false)}
          onCreated={(w) => {
            setForgeOpen(false)
            onSelectWorld(w.id)
          }}
        />
      </div>
    )
  }

  // Step 2: Saves tied strictly to `selectedWorld`
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-bg p-6 font-ui text-ink">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-5">
        {/* Selected World Banner */}
        <div className="relative overflow-hidden border border-l-2 border-accent/55 border-l-accent tone-panel-85">
          {selectedWorld.launch?.coverImage && (
            <div className="pointer-events-none absolute inset-0 opacity-20">
              <AssetMedia id={selectedWorld.launch.coverImage} className="h-full w-full object-cover" />
            </div>
          )}
          <div className="relative flex flex-wrap items-center justify-between gap-4 p-5">
            <div className="flex flex-col gap-1">
              <button
                type="button"
                onClick={() => onSelectWorld(null)}
                className="mb-1 inline-flex w-fit items-center gap-1.5 text-[11px] font-semibold text-dim hover:text-accent cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                All Worlds
              </button>
              <h1 className="font-display text-[20px] font-bold text-ink">{selectedWorld.name}</h1>
              {selectedWorld.launch?.premise && (
                <p className="max-w-2xl text-[12px] leading-relaxed text-dim">{selectedWorld.launch.premise}</p>
              )}
            </div>

            <Button
              size="md"
              variant="primary"
              icon={<Plus className="h-4 w-4" />}
              onClick={onStartNewAdventure}
            >
              Start New Adventure
            </Button>
          </div>
        </div>

        {/* Saves List for This World */}
        <div className="flex flex-col gap-3">
          <span className="font-label text-[10.5px] font-bold caps-12 text-accent">
            Saves in {selectedWorld.name} ({saves.length})
          </span>

          {saves.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 border border-dashed border-line/50 tone-well-40 py-14 text-center">
              <Save className="h-7 w-7 text-accent/50" />
              <span className="font-display text-[14px] font-bold text-ink">No Saves in {selectedWorld.name} Yet</span>
              <span className="text-[12px] text-dim">
                Configure your starting character, party, equipment, and starting location on the map.
              </span>
              <Button size="sm" variant="primary" icon={<Play className="h-3.5 w-3.5" />} onClick={onStartNewAdventure}>
                Begin First Adventure
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 tablet:grid-cols-2">
              {saves.map((s, idx) => (
                <div
                  key={s.id}
                  className={cn(
                    'flex flex-col justify-between gap-3 border border-l-2 p-4 transition-colors',
                    idx === 0
                      ? 'border-accent/60 border-l-accent bg-accent/8'
                      : 'border-line/55 border-l-line tone-panel-80 hover:border-line'
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <div className="flex items-center gap-2">
                        <span className="truncate font-display text-[15px] font-bold text-ink">{s.name}</span>
                        {idx === 0 && (
                          <span className="border border-accent/50 bg-accent/15 px-1.5 py-0.5 font-label text-[9px] font-bold caps-8 text-accent">
                            Latest
                          </span>
                        )}
                      </div>
                      <span className="font-data text-[10.5px] text-dim">
                        Last played {formatTimeAgo(s.updatedAt)}
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1 border border-line/45 tone-well-60 px-2 py-0.5 font-data text-[10px] text-dim">
                      <Users className="h-3 w-3" />
                      {s.characters.length}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <div className="flex items-center gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        icon={<Copy className="h-3 w-3" />}
                        onClick={() => handleCopySave(selectedWorld.id, s)}
                        title="Duplicate save"
                      >
                        Copy
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        icon={<Trash2 className="h-3 w-3 text-alert" />}
                        onClick={() => handleDeleteSave(s)}
                        title="Delete save"
                      >
                        Delete
                      </Button>
                    </div>
                    <Button
                      size="sm"
                      variant="primary"
                      icon={<Play className="h-3.5 w-3.5 fill-current" />}
                      onClick={() => onContinueSave(s.id)}
                    >
                      Play Save
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
