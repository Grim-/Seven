import { useEffect, useMemo, useState } from 'react'
import { Layers, MapPin, Plus } from 'lucide-react'
import { readPlaceStage } from '@shared/stageSet'
import { PLACE_TYPE_KEY, worldId as toWorldKey, type WorldEntity, type WorldMeta } from '@shared/world'
import { engine } from '../../lib/ipc'
import { useLive } from '../../lib/useLive'
import { failed } from '../../lib/notify'
import { noteFailure } from '../../store/problems'
import { cn } from '../../lib/cn'
import { AssetMedia } from '../pictures/AssetMedia'
import { Button, EmptyState, SearchBox, askText } from '../ui'
import { PlaceEditor } from './PlaceEditor'

/**
 * Direct Places & Place Stages manager inside the World Editor.
 * Lets creators create, browse, and dress Places (backdrop, camera, VFX, audio, interactive props)
 * without needing to attach or open a Map/Atlas first.
 */
export function WorldPlacesTab({
  world,
  initialPlaceKey = null
}: {
  world: WorldMeta
  initialPlaceKey?: string | null
}) {
  const places =
    useLive<Record<string, WorldEntity>>(
      () =>
        engine('worlds.records', { id: world.id, type: PLACE_TYPE_KEY }).catch(
          noteFailure('worlds', 'Could not load places', () => ({}))
        ),
      'worlds.changed',
      [world.id]
    ) ?? {}

  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<string | null>(initialPlaceKey)

  const entries = useMemo(() => {
    const q = query.trim().toLowerCase()
    return Object.entries(places)
      .map(([key, entity]) => ({
        key,
        entity,
        name: String(entity.Name || key),
        stage: readPlaceStage(entity)
      }))
      .filter((item) => !q || item.name.toLowerCase().includes(q) || item.key.toLowerCase().includes(q))
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [places, query])

  useEffect(() => {
    if (initialPlaceKey && places[initialPlaceKey]) {
      setSelected(initialPlaceKey)
    }
  }, [initialPlaceKey, places])

  const activeKey = selected && places[selected] ? selected : (entries[0]?.key ?? null)

  const createPlace = () => {
    askText('New Place', 'Place name (e.g. The Rusty Flagon, Neon Alley)', '', async (rawName) => {
      const name = rawName.trim()
      if (!name) return
      const base = toWorldKey(name) || 'place'
      let key = base
      let n = 2
      while (places[key]) key = `${base}_${n++}`
      await engine('worlds.put', {
        id: world.id,
        type: PLACE_TYPE_KEY,
        key,
        entity: { Name: name }
      }).catch(failed('Could not create place'))
      setSelected(key)
    })
  }

  return (
    <div className="flex min-h-0 flex-1 overflow-hidden">
      {/* Left rail: Place list + quick create */}
      <aside className="flex w-64 shrink-0 flex-col border-r border-line/50 tone-sidebar-60">
        <div className="flex items-center gap-1.5 border-b border-line/45 p-2">
          <div className="min-w-0 flex-1">
            <SearchBox value={query} onChange={setQuery} placeholder="Filter places…" />
          </div>
          <Button size="sm" variant="primary" icon={<Plus className="h-3.5 w-3.5" />} onClick={createPlace}>
            New
          </Button>
        </div>

        <div className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto p-1.5">
          {entries.length === 0 ? (
            <div className="p-3 text-[11.5px] text-faint">
              {Object.keys(places).length === 0
                ? 'No places yet. Click New to create a Place & Stage (no map required).'
                : 'No places match your filter.'}
            </div>
          ) : (
            entries.map((item) => {
              const isSelected = item.key === activeKey
              const hasStage = Boolean(item.stage)
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setSelected(item.key)}
                  className={cn(
                    'flex items-center gap-2 border px-2 py-1.5 text-left transition-colors cursor-pointer',
                    isSelected
                      ? 'border-accent/70 bg-accent/12 text-ink'
                      : 'border-transparent text-dim hover:border-line/40 hover:bg-ink/[0.03] hover:text-ink'
                  )}
                >
                  <div className="flex h-8 w-12 shrink-0 items-center justify-center overflow-hidden border border-line/50 bg-bg">
                    {item.stage?.backdrop ? (
                      <AssetMedia id={item.stage.backdrop} className="h-full w-full object-cover" />
                    ) : (
                      <MapPin className="h-3.5 w-3.5 text-faint" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-ui text-[12px] font-medium text-ink">{item.name}</div>
                    <div className="flex items-center gap-1 font-ui text-[10px] text-dim">
                      <span className="truncate">@{item.key}</span>
                      {hasStage && (
                        <span className="inline-flex items-center gap-0.5 text-accent" title="Has Place Stage">
                          <Layers className="h-2.5 w-2.5" />
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              )
            })
          )}
        </div>
      </aside>

      {/* Main pane: full-height tabbed PlaceEditor (zero outer scroll wall) */}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden p-3">
        {activeKey ? (
          <PlaceEditor
            key={`${world.id}:${activeKey}`}
            world={world.id}
            placeKey={activeKey}
            onDeleted={() => setSelected(null)}
          />
        ) : (
          <EmptyState
            title="Create your first Place"
            action={
              <Button variant="primary" icon={<Plus className="h-3.5 w-3.5" />} onClick={createPlace}>
                New Place
              </Button>
            }
          >
            Places hold a reusable Stage (backdrop, camera, VFX, audio, interactive props) that works across Chat, Storyboards, and Play View — no map needed.
          </EmptyState>
        )}
      </div>
    </div>
  )
}
