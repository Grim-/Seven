import { useState } from 'react'
import { ArrowRight, Eye, Plus, Trash2, UserPlus } from 'lucide-react'
import { localPlaceMermaid, placeBreadcrumbNames, placePath } from '@shared/maps'
import { encodeZoneComponents, zoneComponentsOf } from '@shared/game/zones'
import { PLACE_TYPE_KEY, type WorldEntity, type WorldEntry } from '@shared/world'
import { engine } from '../../lib/ipc'
import { useLive } from '../../lib/useLive'
import { failed } from '../../lib/notify'
import { Button, Eyebrow, Field, Input, Popover, Segmented, Select, confirmDelete, openMenu } from '../ui'
import { EntityPieces } from '../game/EntityPieces'
import { PlaceScopeProvider } from '../game/worldScope'
import './placeScenePartUi'
import { useWorldPlayer } from '../play/useWorldPlayer'
import { CharacterRow } from '../maps/CharacterRow'
import { characterItems, setWhere } from '../maps/placeActions'
import { usePresence } from '../maps/usePresence'
import { usePlaceRecords, useRegionRecords } from '../maps/usePlaceRecords'
import { EntryPicker } from '../library/EntryPicker'
import { LinkTextarea } from '../data/LinkTextarea'
import { PlaceEvents } from '../worldEvents/PlaceEvents'
import { PlaceStageEditor } from './PlaceStageEditor'
import { PlaceStoryboardsSection } from './PlaceStoryboardsSection'
import { AtlasMapStage } from './ZoneMapStage'
import { parentOf } from '@shared/game/geography'

type PlaceTab = 'stage' | 'details' | 'connections' | 'pieces' | 'map'

function normalizeExits(raw: unknown): WorldEntry[] {
  if (!Array.isArray(raw)) return []
  return raw
    .map((e) => {
      if (typeof e === 'string') return { text: e, ref: null, locked: false }
      if (!e || typeof e !== 'object') return null
      const r = e as { text?: unknown; ref?: unknown; locked?: unknown }
      return {
        text: typeof r.text === 'string' ? r.text : '',
        ref: typeof r.ref === 'string' && r.ref ? r.ref : null,
        locked: r.locked === true
      }
    })
    .filter((e): e is WorldEntry => e !== null && (Boolean(e.text) || Boolean(e.ref)))
}

export function PlaceEditor({
  world,
  placeKey,
  onDeleted
}: {
  world: string
  placeKey: string
  onOpenMap?: (mapId: string) => void
  onDeleted?: () => void
}) {
  const regions = useRegionRecords(world)
  const mapUses = useLive(() => engine('worlds.outlineUses', { id: world }), 'worlds.changed') ?? []
  const places = usePlaceRecords(world, true)
  const hereMap = usePresence(world)
  const player = useWorldPlayer(world)
  const [tab, setTab] = useState<PlaceTab>('stage')
  const [newExitLabel, setNewExitLabel] = useState('')
  const [newExitTarget, setNewExitTarget] = useState('')
  const [targetMapId, setTargetMapId] = useState('')
  const active = places[placeKey]
  if (!active) return null
  const keys = Object.keys(places)
  const parent = parentOf(places, placeKey)
  const destinations = parent ? mapUses.find(u => u.entrances?.[parent])?.entrances?.[parent]?.doors ?? [] : []
  const eligible = parent ? mapUses.filter(u => destinations.some(d => d.destination === u.map)) : mapUses
  const owner = mapUses.find(u => u.entrances?.[placeKey])
  const activeMapUse = owner ?? eligible.find(u => u.map === targetMapId) ?? eligible[0]

  const updateField = (key: string, patch: WorldEntity) => {
    void engine('worlds.put', { id: world, type: PLACE_TYPE_KEY, key, entity: patch }).catch(failed('Could not save place'))
  }

  const handleDelete = (key: string) => {
    const label = String(places[key]?.Name || key)
    confirmDelete(`Delete "${label}"?`, 'Reassign child Places first. Deleting this Place removes its entrance binding.', () =>
      engine('worlds.remove', { id: world, type: PLACE_TYPE_KEY, key }).then(() => onDeleted?.())
    )
  }

  const exits = normalizeExits(active.Exits)
  const here = hereMap[placeKey] ?? []
  const mermaid = localPlaceMermaid(places, placeKey)
  const parentOptions = [
    { value: '', label: 'Top-level place' },
    ...keys
      .filter(k => !placePath(places, k).includes(placeKey))
      .map((k) => ({
        value: k,
        label: placePath(places, k)
          .map((p) => String(places[p]?.Name || p))
          .join(' › ')
      }))
      .sort((a, b) => a.label.localeCompare(b.label))
  ]

  const addExit = () => {
    const label = newExitLabel.trim() || 'door'
    const ref = newExitTarget.trim() || null
    updateField(placeKey, { Exits: [...exits, { text: label, ref, locked: false }] })
    setNewExitLabel('')
    setNewExitTarget('')
  }

  const removeExit = (idx: number) => updateField(placeKey, { Exits: exits.filter((_, i) => i !== idx) })

  const placeComps = zoneComponentsOf(active)
  const tabOptions: { value: PlaceTab; label: string }[] = [
    { value: 'stage', label: 'Stage' },
    { value: 'details', label: `Details${exits.length ? ` (${exits.length} exits)` : ''}` },
    { value: 'connections', label: `People & Events${here.length ? ` (${here.length})` : ''}` },
    { value: 'pieces', label: `Pieces${placeComps.length ? ` (${placeComps.length})` : ''}` },
    ...(activeMapUse ? [{ value: 'map' as const, label: 'Map' }] : [])
  ]
  const activeTab: PlaceTab = tab === 'map' && !activeMapUse ? 'stage' : tab

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden">
      {/* Compact single-row header: Name + Inside + Tabs + Delete */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-line/50 pb-2.5">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <div className="w-52">
            <Input
              value={String(active.Name ?? '')}
              onChange={(e) => updateField(placeKey, { Name: e.target.value })}
              placeholder="Place name"
            />
          </div>
          <div className="w-44">
            <Select
              value={typeof active.Inside === 'string' ? active.Inside : ''}
              options={parentOptions}
              onChange={(v) => updateField(placeKey, { Inside: v || null })}
            />
          </div>
          <span className="font-ui text-[10.5px] text-dim">
            {placeBreadcrumbNames(places, regions, placeKey).join(' › ')} ·{' '}
            <span className="text-secondary-ink">@world:{world}/place/{placeKey}</span>
          </span>
        </div>

        <div className="flex items-center gap-2">
          <Segmented<PlaceTab> value={activeTab} options={tabOptions} onChange={setTab} />
          <Button size="sm" variant="ghost" icon={<Trash2 className="h-3.5 w-3.5" />} onClick={() => handleDelete(placeKey)}>
            Delete
          </Button>
        </div>
      </div>

      {/* TAB 1: STAGE (Side-by-side live preview + controls, zero page scroll) */}
      {activeTab === 'stage' && (
        <PlaceStageEditor
          placeName={String(active.Name || placeKey)}
          place={active}
          onSaveStage={(serialized) => updateField(placeKey, { Stage: serialized })}
        />
      )}

      {/* TAB 2: DETAILS (Compact 2-column grid for Looks, Now, Files, and Exits) */}
      {activeTab === 'details' && (
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-y-auto pr-1 lg:grid-cols-2">
          <div className="flex flex-col gap-3">
            <Field label="Looks (Visual Description)">
              <LinkTextarea
                rolls={false}
                value={String(active.Looks ?? '')}
                onValue={(v) => updateField(placeKey, { Looks: v })}
                rows={4}
                placeholder="Lighting, architecture, materials, atmosphere at a glance..."
              />
            </Field>
            <Field label="Now (Current Scene State)">
              <LinkTextarea
                rolls={false}
                value={String(active.Now ?? '')}
                onValue={(v) => updateField(placeKey, { Now: v })}
                rows={3}
                placeholder="What is happening here right now..."
              />
            </Field>
            <Field label="Files & Linked Assets">
              <LinkTextarea
                rolls={false}
                value={String(active.Files ?? '')}
                onValue={(v) => updateField(placeKey, { Files: v })}
                rows={2}
                placeholder="@page:notes @sheet:innkeeper"
              />
            </Field>
          </div>

          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-2 border border-line/50 tone-surface-60 p-3">
              <Eyebrow>Exits (1-Hop Local Connections)</Eyebrow>
              {exits.length === 0 ? (
                <div className="text-[12px] text-faint">No exits defined yet.</div>
              ) : (
                <div className="flex flex-col gap-1.5">
                  {exits.map((ex, idx) => (
                    <div key={idx} className="flex items-center gap-2 border border-line/40 tone-card-40 px-2 py-1 text-[12px]">
                      <input
                        value={ex.text}
                        onChange={(e) => {
                          const next = [...exits]
                          next[idx] = { ...ex, text: e.target.value }
                          updateField(placeKey, { Exits: next })
                        }}
                        className="min-w-0 flex-1 bg-transparent text-ink outline-none"
                        placeholder="Exit description"
                      />
                      <ArrowRight className="h-3 w-3 shrink-0 text-dim" />
                      <Select
                        value={ex.ref ?? ''}
                        options={[
                          { value: '', label: '— Unlinked —' },
                          ...keys
                            .filter((k) => k !== placeKey)
                            .map((k) => ({ value: k, label: String(places[k]?.Name || k) }))
                        ]}
                        onChange={(v) => {
                          const next = [...exits]
                          next[idx] = { ...ex, ref: v || null }
                          updateField(placeKey, { Exits: next })
                        }}
                        className="w-36"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const next = [...exits]
                          next[idx] = { ...ex, locked: !ex.locked }
                          updateField(placeKey, { Exits: next })
                        }}
                        className={
                          ex.locked
                            ? 'border border-alert/40 bg-alert/15 px-1.5 py-0.5 font-ui text-[9.5px] text-alert'
                            : 'border border-line/40 px-1.5 py-0.5 font-ui text-[9.5px] text-dim hover:text-ink'
                        }
                      >
                        {ex.locked ? 'LOCKED' : 'OPEN'}
                      </button>
                      <button type="button" onClick={() => removeExit(idx)} className="text-dim hover:text-alert">
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
              <div className="mt-1 flex items-center gap-1.5">
                <Input
                  value={newExitLabel}
                  onChange={(e) => setNewExitLabel(e.target.value)}
                  placeholder="New exit (e.g. oak door)"
                  className="flex-1"
                  onKeyDown={(e) => e.key === 'Enter' && addExit()}
                />
                <Select
                  value={newExitTarget}
                  options={[
                    { value: '', label: '— Target —' },
                    ...keys
                      .filter((k) => k !== placeKey)
                      .map((k) => ({ value: k, label: String(places[k]?.Name || k) }))
                  ]}
                  onChange={setNewExitTarget}
                  className="w-36"
                />
                <Button size="sm" variant="secondary" icon={<Plus className="h-3.5 w-3.5" />} onClick={addExit}>
                  Add
                </Button>
              </div>
            </div>

            {mermaid && (
              <div className="flex flex-col gap-1.5 border border-line/40 tone-panel-40 p-2.5">
                <div className="flex items-center gap-1.5">
                  <Eye className="h-3.5 w-3.5 text-secondary-ink" />
                  <Eyebrow>Agent Local Topology (1-Hop)</Eyebrow>
                </div>
                <pre className="overflow-x-auto font-ui text-[11px] text-dim">{mermaid}</pre>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: PEOPLE, EVENTS & STORYBOARDS (Compact 2-column grid) */}
      {activeTab === 'connections' && (
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-y-auto pr-1 lg:grid-cols-2">
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-2 border border-line/50 tone-surface-60 p-3">
              <div className="flex items-center justify-between">
                <Eyebrow>Characters Here ({here.length})</Eyebrow>
                <Popover
                  trigger={
                    <span className="inline-flex items-center gap-1 font-ui text-[10.5px] text-accent hover:text-ink">
                      <UserPlus className="h-3 w-3" /> Place Character
                    </span>
                  }
                  title="Place character here"
                >
                  {(close) => (
                    <EntryPicker
                      kind="sheet"
                      title="Place character here"
                      inline
                      onClose={close}
                      onPick={(hit) => {
                        void setWhere(hit.id, placeKey, world).catch(failed('Could not place character'))
                        close()
                      }}
                    />
                  )}
                </Popover>
              </div>
              {here.length === 0 ? (
                <div className="text-[12px] text-faint">Nobody is currently at this place.</div>
              ) : (
                <div className="flex flex-col gap-1">
                  {here.map((v) => (
                    <CharacterRow
                      key={v.sheet}
                      visitor={v}
                      onMenu={(e) => openMenu(e, v.name, characterItems(v, places, placeKey, world))}
                    />
                  ))}
                </div>
              )}
            </div>

            <PlaceEvents world={world} place={placeKey} />
          </div>

          <PlaceStoryboardsSection
            world={world}
            placeKey={placeKey}
            placeName={String(active.Name || placeKey)}
            player={player}
          />
        </div>
      )}

      {/* TAB 4: PIECES (PlaceScene, PlaceMapPortal, Zone rules, CampSite, CommandTable) */}
      {activeTab === 'pieces' && (
        <div className="min-h-0 flex-1 overflow-y-auto pr-1">
          <PlaceScopeProvider worldId={world} placeKey={placeKey}>
            <EntityPieces
              title={String(active.Name || placeKey)}
              value={placeComps}
              onChange={(next) => updateField(placeKey, { Comps: encodeZoneComponents(next) })}
            />
          </PlaceScopeProvider>
        </div>
      )}

      {/* TAB 5: OPTIONAL MAP PLACEMENT (only shown when a map is attached) */}
      {activeTab === 'map' && activeMapUse && (
        <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto pr-1">
          {!owner && eligible.length > 1 && (
            <div className="max-w-xs">
              <Field label="Map">
                <Select
                  value={activeMapUse.map}
                  options={eligible.map(u => ({ value: u.map, label: u.instance.name }))}
                  onChange={setTargetMapId}
                />
              </Field>
            </div>
          )}
          <AtlasMapStage world={world} use={activeMapUse} inside={parent} target={{ kind: 'place', key: placeKey }} />
        </div>
      )}
    </div>
  )
}
