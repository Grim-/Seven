import { exteriorPlace } from '@shared/game/geography'
import { useState, type MouseEvent, type ReactNode } from 'react'
import {
  ArrowRight,
  ArrowRightLeft,
  Eye,
  Layers,
  MapPin,
  PenLine,
  Plus,
  Trash2,
  UserPlus,
  X
} from 'lucide-react'
import { localPlaceMermaid, placePath, regionPath, type PlaceVisitor, type WorldMapUse } from '@shared/maps'
import { encodeZoneComponents, zoneComponentsOf } from '@shared/game/zones'
import { showName } from '@shared/ids'
import { PLACE_TYPE_KEY, REGION_TYPE_KEY, type WorldEntity, type WorldEntry } from '@shared/world'
import { actorEntry, npcActorId, type WorldNpc } from '@shared/worldNpcs'
import { cn } from '../../lib/cn'
import { engine } from '../../lib/ipc'
import { failed } from '../../lib/notify'
import { useLive } from '../../lib/useLive'
import { entryMenuAt } from '../../views/data/entryMenu'
import {
  BrowsePick,
  Button,
  EmptyState,
  Eyebrow,
  Field,
  InlineTitle,
  NavArrows,
  Popover,
  ShellTabs,
  StatusBadge,
  confirmDelete,
  openMenu,
  type ShellTab
} from '../ui'
import { Chip } from '../chat/References'
import { CopyLinkButton } from '../data/CopyLinkButton'
import { LinkInlineEdit } from '../data/LinkInlineEdit'
import { LinkTextarea } from '../data/LinkTextarea'
import { LinkFaceList } from '../entries/LinkFaces'
import { EntryPicker } from '../library/EntryPicker'
import { CharacterRow } from '../maps/CharacterRow'
import { EntityPieces } from '../game/EntityPieces'
import { Zone } from '@shared/game/components'
import { PlaceScopeProvider, WorldScopeProvider } from '../game/worldScope'
import './placeScenePartUi'
import { characterItems, setWhere } from '../maps/placeActions'
import { placeName } from '../maps/placeShapes'
import { PlaceEvents } from '../worldEvents/PlaceEvents'
import { PlaceStageSummaryCard } from './PlaceStageSummaryCard'
import { PlaceStoryboardsSection } from './PlaceStoryboardsSection'
import { CreateOrBringCastModal } from './cast/CreateOrBringCastModal'
import { WorldPlacePick } from './WorldPlacePick'
import { WorldRegionPick } from './WorldRegionPick'
import { openCopyToWorld } from './CopyToWorldModal'

function PlaceHereSection({
  world,
  placeKey,
  places,
  use,
  visitors
}: {
  world: string
  placeKey: string
  places: Record<string, WorldEntity>
  use: WorldMapUse
  visitors: PlaceVisitor[]
}) {
  const [showCreateModal, setShowCreateModal] = useState(false)
  const worldsList = useLive(() => engine('worlds.list'), 'worlds.changed') ?? []
  const worldMeta = worldsList.find((w) => w.id === world) ?? null
  const worldNpcs: WorldNpc[] =
    useLive(() => engine('npcs.list', { world, layer: 'play' }), ['npcs.changed', 'saves.changed'], [world]) ?? []
  const stationableNpcs = worldNpcs.filter(
    (n) => !n.archetype && !visitors.some((v) => v.sheet === npcActorId(world, n.id))
  )

  return (
    <div className="flex flex-col gap-2 border border-line/50 tone-surface-60 p-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Eyebrow>Cast Here ({visitors.length})</Eyebrow>
        <div className="flex items-center gap-2">
          <Popover
            title="Station an existing World NPC or Character here"
            trigger={
              <span className="inline-flex cursor-pointer items-center gap-1 font-label text-[10px] caps-5 text-secondary-ink hover:text-ink">
                <UserPlus className="h-3 w-3" /> Station Existing
              </span>
            }
          >
            {(close) => (
              <div className="flex w-72 flex-col gap-2">
                {stationableNpcs.length > 0 && (
                  <div className="flex flex-col gap-1 border-b border-line/40 pb-2">
                    <span className="font-label text-[9.5px] caps-5 text-dim">World NPCs</span>
                    <BrowsePick
                      value={null}
                      placeholder="Search World NPCs…"
                      options={stationableNpcs.map((n) => ({
                        value: npcActorId(world, n.id),
                        label: showName(n.title),
                        group: 'World NPCs'
                      }))}
                      onChange={(actorId) => {
                        if (!actorId) return
                        void setWhere(actorId, placeKey, world).catch(failed('Could not station NPC'))
                        close()
                      }}
                    />
                  </div>
                )}
                <EntryPicker
                  kind="sheet"
                  title="Station standalone character"
                  inline
                  onClose={close}
                  onPick={(hit) => {
                    void setWhere(hit.id, placeKey, world).catch(failed('Could not station character'))
                    close()
                  }}
                />
              </div>
            )}
          </Popover>

          {worldMeta && (
            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="inline-flex cursor-pointer items-center gap-1 font-label text-[10px] caps-5 text-accent hover:text-ink"
            >
              <Plus className="h-3 w-3" /> Create / Stamp
            </button>
          )}
        </div>
      </div>

      {visitors.length === 0 ? (
        <div className="text-[11.5px] text-faint">Nobody is stationed here right now.</div>
      ) : (
        <div className="flex flex-col gap-1.5">
          {visitors.map((v) => {
            const entry = actorEntry(v.sheet)
            return (
              <div key={v.sheet} className="flex flex-col gap-1 border border-line/40 tone-well-40 p-1.5">
                <CharacterRow
                  visitor={v}
                  onRemove={() => void setWhere(v.sheet, null, world).catch(failed('Could not remove character'))}
                  onMenu={(e) => openMenu(e, v.name, characterItems(v, places, placeKey, world))}
                />
                <div className="flex flex-wrap items-center gap-1.5 px-1">
                  <Chip kind={entry.kind} refText={entry.id} />
                  {v.line && <span className="truncate text-[10.5px] text-dim">{v.line}</span>}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {showCreateModal && worldMeta && (
        <CreateOrBringCastModal
          world={worldMeta}
          uses={[use]}
          initialPlace={placeKey}
          onClose={() => setShowCreateModal(false)}
          onAdded={() => setShowCreateModal(false)}
        />
      )}
    </div>
  )
}

export interface AtlasTarget {
  kind: 'place' | 'region'
  key: string
}

type PlaceTabId = 'scene' | 'object' | 'exits' | 'here' | 'actions' | 'pieces'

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

interface RegionInspectorProps {
  world: string
  regionKey: string
  regions: Record<string, WorldEntity>
  places: Record<string, WorldEntity>
  use: WorldMapUse
  onNavigate: (target: AtlasTarget) => void
  onRedrawZone: () => void
  onStartCreateRegion: (parentKey: string) => void
  onStartCreatePlace: (regionKey: string, insideKey: string | null) => void
  onDeleted: () => void
}

function RegionInspectorBody({
  world,
  regionKey,
  regions,
  places,
  use,
  onNavigate,
  onRedrawZone,
  onStartCreateRegion,
  onStartCreatePlace,
  onDeleted
}: RegionInspectorProps) {
  const [tab, setTab] = useState<'overview' | 'places' | 'pieces'>('overview')
  const active = regions[regionKey]
  if (!active) return <EmptyState title="Region removed">This region no longer exists.</EmptyState>

  const updateRegion = (patch: WorldEntity) => {
    void engine('worlds.put', { id: world, type: REGION_TYPE_KEY, key: regionKey, entity: patch }).catch(failed('Could not save region'))
  }

  const parentKey = typeof active.Parent === 'string' && active.Parent && active.Parent in regions ? active.Parent : null
  const ancestors = regionPath(regions, regionKey).slice(0, -1)
  const subregions = Object.keys(regions)
    .filter((k) => k !== regionKey && regions[k]?.Parent === regionKey)
    .sort((a, b) => placeName(regions, a).localeCompare(placeName(regions, b)))
  const childPlaces = Object.keys(places)
    .filter((k) => places[k]?.Region === regionKey)
    .sort((a, b) => placeName(places, a).localeCompare(placeName(places, b)))
  const count = Object.values(use.cellRegions ?? {}).filter(owner => owner === regionKey).length
  const comps = zoneComponentsOf(active)

  return (
    <div className="flex flex-col font-ui">
      <div className="border-b border-line/60 px-2.5 pt-2">
        <ShellTabs
          value={tab}
          options={[
            { value: 'overview', label: 'Overview' },
            { value: 'places', label: 'Places', count: childPlaces.length + subregions.length },
            { value: 'pieces', label: 'Pieces', count: comps.length }
          ]}
          onChange={setTab}
        />
      </div>

      <div className="flex flex-col gap-3.5 p-3">
        {tab === 'overview' && (
          <>
            {ancestors.length > 0 && (
              <div className="flex flex-wrap items-center gap-1">
                {ancestors.map((rk, i) => (
                  <span key={rk} className="inline-flex items-center gap-1">
                    {i > 0 && <span className="text-faint">›</span>}
                    <Chip kind="world" refText={`${world}/region/${rk}`} onOpen={() => onNavigate({ kind: 'region', key: rk })} />
                  </span>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 border border-line/60 tone-well-50 px-2.5 py-2">
              <div className="flex items-center gap-2">
                <StatusBadge tone={count ? 'ok' : 'warn'}>{count} cells</StatusBadge>
                <Button size="sm" variant="secondary" icon={<PenLine />} onClick={onRedrawZone}>
                  Edit territory
                </Button>
              </div>
              <div className="flex items-center gap-1.5">
                <Button size="sm" variant="secondary" icon={<Layers />} onClick={() => onStartCreateRegion(regionKey)}>
                  + Subregion
                </Button>
                <Button size="sm" variant="primary" icon={<MapPin />} onClick={() => onStartCreatePlace(regionKey, null)}>
                  + Place Here
                </Button>
              </div>
            </div>

            <Field label="Parent Region">
              <div className="flex flex-col gap-1.5">
                {parentKey && (
                  <div className="flex items-center gap-1.5">
                    <Chip
                      kind="world"
                      refText={`${world}/region/${parentKey}`}
                      onOpen={() => onNavigate({ kind: 'region', key: parentKey })}
                      onRemove={() => updateRegion({ Parent: null })}
                    />
                  </div>
                )}
                <WorldRegionPick
                  world={world}
                  value={parentKey}
                  excludeKey={regionKey}
                  placeholder="Top-level region"
                  onChange={(next) => updateRegion({ Parent: next })}
                />
              </div>
            </Field>

            <Field label="Summary">
              <LinkTextarea
                rolls={false}
                rows={4}
                value={String(active.Summary ?? '')}
                onValue={(Summary) => updateRegion({ Summary })}
                placeholder="Atmosphere, ruling factions, hazards — type @ to link any entry…"
              />
            </Field>

            <div className="flex justify-end border-t border-line/40 pt-2">
              <Button
                size="sm"
                variant="ghost"
                icon={<Trash2 className="text-alert" />}
                onClick={() =>
                  confirmDelete(
                    `Delete region "${placeName(regions, regionKey)}"?`,
                    `Release its cells on every map. Keep all Places and NPCs. Subregions moving to its parent: ${subregions.map(k => placeName(regions, k)).join(', ') || 'none'}. Places here: ${childPlaces.map(k => placeName(places, k)).join(', ') || 'none'}.`,
                    () => engine('worlds.remove', { id: world, type: REGION_TYPE_KEY, key: regionKey }),
                    onDeleted
                  )
                }
              >
                Delete Region
              </Button>
            </div>
          </>
        )}

        {tab === 'places' && (
          <>
            {subregions.length > 0 && (
              <div className="flex flex-col gap-1.5 border border-line/50 tone-surface-60 p-2.5">
                <Eyebrow>Subregions ({subregions.length})</Eyebrow>
                <div className="flex flex-wrap gap-1.5">
                  {subregions.map((sk) => (
                    <Chip key={sk} kind="world" refText={`${world}/region/${sk}`} onOpen={() => onNavigate({ kind: 'region', key: sk })} />
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-col gap-2 border border-line/50 tone-surface-60 p-2.5">
              <div className="flex items-center justify-between">
                <Eyebrow>Places in {placeName(regions, regionKey)} ({childPlaces.length})</Eyebrow>
                <Button size="sm" variant="ghost" icon={<Plus />} onClick={() => onStartCreatePlace(regionKey, null)}>
                  New Place
                </Button>
              </div>
              {childPlaces.length === 0 ? (
                <div className="text-[11.5px] text-faint">No places in this region yet. Use + Place Here to add one.</div>
              ) : (
                <div className="flex flex-col gap-1.5">
                  {childPlaces.map((pk) => {
                    const doors = use.entrances?.[pk]?.doors
                    return (
                      <div
                        key={pk}
                        onClick={() => onNavigate({ kind: 'place', key: pk })}
                        onContextMenu={(e) => entryMenuAt(e, 'world', `${world}/place/${pk}`, placeName(places, pk), [])}
                        className="flex cursor-pointer items-center justify-between gap-2 border border-line/40 tone-card-60 px-2.5 py-1.5 transition-colors hover:border-accent"
                      >
                        <Chip kind="world" refText={`${world}/place/${pk}`} onOpen={() => onNavigate({ kind: 'place', key: pk })} />
                        <span className="shrink-0 font-data text-[10px] text-dim">
                          {doors ? doors.length + ' entrances' : 'On another map or unbound'}
                        </span>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </>
        )}

        {tab === 'pieces' && (
          <WorldScopeProvider worldId={world}>
            <EntityPieces
              title={placeName(regions, regionKey)}
              host={Zone.type}
              value={comps}
              onChange={(next) => updateRegion({ Comps: encodeZoneComponents(next) })}
            />
          </WorldScopeProvider>
        )}
      </div>
    </div>
  )
}

interface PlaceInspectorProps {
  world: string
  placeKey: string
  places: Record<string, WorldEntity>
  regions: Record<string, WorldEntity>
  here: Record<string, PlaceVisitor[]>
  player: string | null
  use: WorldMapUse
  entrances: ReactNode
  boundObject?: ReactNode
  onNavigate: (target: AtlasTarget) => void
  onStartCreatePlace: (regionKey: string, insideKey: string | null) => void
  onDeleted: () => void
}

function PlaceInspectorBody({
  world,
  placeKey,
  places,
  regions,
  here,
  player,
  use,
  entrances,
  boundObject,
  onNavigate,
  onStartCreatePlace,
  onDeleted
}: PlaceInspectorProps) {
  const [tab, setTab] = useState<PlaceTabId>('scene')
  const [newExitLabel, setNewExitLabel] = useState('')
  const [newExitTarget, setNewExitTarget] = useState<string | null>(null)

  const active = places[placeKey]
  if (!active) return <EmptyState title="Place removed">This place no longer exists.</EmptyState>

  const updateField = (patch: WorldEntity) => {
    void engine('worlds.put', { id: world, type: PLACE_TYPE_KEY, key: placeKey, entity: patch }).catch(failed('Could not save place'))
  }

  const regionKey = typeof active.Region === 'string' && active.Region && active.Region in regions ? active.Region : null
  const parentPlaceKey = typeof active.Inside === 'string' && active.Inside && active.Inside in places ? active.Inside : null
  const childPlaces = Object.keys(places)
    .filter((k) => k !== placeKey && places[k]?.Inside === placeKey)
    .sort((a, b) => placeName(places, a).localeCompare(placeName(places, b)))

  const regionTrail = regionKey ? regionPath(regions, regionKey) : []
  const placeTrail = placePath(places, placeKey).slice(0, -1)


  const exits = normalizeExits(active.Exits)
  const visitors = here[placeKey] ?? []
  const mermaid = localPlaceMermaid(places, placeKey)
  const filesText = typeof active.Files === 'string' ? active.Files : ''

  const addExit = () => {
    const text = newExitLabel.trim() || 'passage'
    updateField({ Exits: [...exits, { text, ref: newExitTarget, locked: false }] })
    setNewExitLabel('')
    setNewExitTarget(null)
  }

  const tabs: (ShellTab<PlaceTabId> & { render: () => ReactNode })[] = [
    {
      value: 'scene',
      label: 'Scene',
      render: () => (
        <div className="flex flex-col gap-3">
          <PlaceStageSummaryCard
            worldId={world}
            placeKey={placeKey}
            placeName={String(active.Name || placeKey)}
            looksHint={String(active.Looks ?? '')}
          />
          {entrances}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <Field label="Region / Area">
              <div className="flex flex-col gap-1.5">
                {regionKey && (
                  <div>
                    <Chip
                      kind="world"
                      refText={`${world}/region/${regionKey}`}
                      onOpen={() => onNavigate({ kind: 'region', key: regionKey })}
                    />
                  </div>
                )}
                {!regionKey && <span className="text-dim">Unclaimed</span>}
              </div>
            </Field>

            <Field label="Inside (Parent Place)">
              <div className="flex flex-col gap-1.5">
                {parentPlaceKey && (
                  <div>
                    <Chip
                      kind="world"
                      refText={`${world}/place/${parentPlaceKey}`}
                      onOpen={() => onNavigate({ kind: 'place', key: parentPlaceKey })}
                      onRemove={() => updateField({ Inside: null })}
                    />
                  </div>
                )}
                <WorldPlacePick
                  world={world}
                  value={parentPlaceKey}
                  placeholder="No parent"
                  onChange={(next) => {
                    try {
                      exteriorPlace({ ...places, [placeKey]: { ...active, Inside: next } }, placeKey)
                    } catch (error) {
                      failed('Invalid Place parent')(error)
                      return
                    }
                    updateField({ Inside: next })
                  }}
                />
              </div>
            </Field>
          </div>

          {/* CHILD PLACES / ROOMS NESTED INSIDE THIS PLACE */}
          {childPlaces.length > 0 && (
            <div className="flex flex-col gap-1.5 border border-line/50 tone-surface-60 p-2.5">
              <div className="flex items-center justify-between">
                <Eyebrow>Places Inside ({childPlaces.length})</Eyebrow>
                <Button size="sm" variant="ghost" icon={<Plus />} onClick={() => onStartCreatePlace(regionKey ?? '', placeKey)}>
                  Room Inside
                </Button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {childPlaces.map((ck) => (
                  <Chip key={ck} kind="world" refText={`${world}/place/${ck}`} onOpen={() => onNavigate({ kind: 'place', key: ck })} />
                ))}
              </div>
            </div>
          )}

          <Field label="Looks (Visual Description)">
            <LinkTextarea
              rolls={false}
              rows={3}
              value={String(active.Looks ?? '')}
              onValue={(Looks) => updateField({ Looks })}
              placeholder="Lighting, layout, materials, atmosphere — type @ to reference entries…"
            />
          </Field>

          <Field label="Now (Live Scene State)">
            <LinkTextarea
              rolls={false}
              rows={2}
              value={String(active.Now ?? '')}
              onValue={(Now) => updateField({ Now })}
              placeholder="What is happening here right now — type @ to reference characters or events…"
            />
          </Field>

          <div className="flex flex-col gap-2 border border-line/50 tone-surface-60 p-2.5">
            <div className="flex items-center justify-between">
              <Eyebrow>Linked Lore, Pages &amp; Sheets</Eyebrow>
              <Popover
                title="Link an entry to this place"
                trigger={
                  <span className="inline-flex cursor-pointer items-center gap-1 font-label text-[10px] caps-5 text-accent hover:text-ink">
                    <Plus className="h-3 w-3" /> Link Entry
                  </span>
                }
              >
                {(close) => (
                  <EntryPicker
                    kind={null}
                    title="Link entry"
                    inline
                    onClose={close}
                    onPick={(hit) => {
                      const ref = `@${hit.kind}:${hit.id}`
                      updateField({ Files: filesText.trim() ? `${filesText.trim()} ${ref}` : ref })
                      close()
                    }}
                  />
                )}
              </Popover>
            </div>
            <LinkTextarea
              rolls={false}
              rows={2}
              value={filesText}
              onValue={(Files) => updateField({ Files })}
              placeholder="@page:notes @sheet:innkeeper"
            />
            <LinkFaceList text={filesText} />
          </div>
        </div>
      )
    },
    ...(boundObject
      ? [
          {
            value: 'object' as PlaceTabId,
            label: 'Object',
            render: () => <div className="-m-3 flex min-h-0 flex-1 flex-col">{boundObject}</div>
          }
        ]
      : []),
    {
      value: 'exits',
      label: 'Exits',
      count: exits.length,
      render: () => (
        <div className="flex flex-col gap-3">
          <Eyebrow>1-Hop Local Connections</Eyebrow>
          {exits.length === 0 ? (
            <div className="border border-line/40 tone-well-40 p-3 text-[11.5px] text-faint">
              No local exits yet. Link adjacent rooms, doors, or roads below so agents navigate 1-hop without clairvoyance.
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {exits.map((ex, idx) => (
                <div key={idx} className="flex flex-col gap-2 border border-line/50 tone-card-60 p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0 flex-1 font-semibold text-ink">
                      <LinkInlineEdit
                        value={ex.text}
                        placeholder="Exit description (e.g. Ironbound oak door)"
                        onSave={(text) => {
                          const next = [...exits]
                          next[idx] = { ...ex, text }
                          updateField({ Exits: next })
                        }}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const next = [...exits]
                        next[idx] = { ...ex, locked: !ex.locked }
                        updateField({ Exits: next })
                      }}
                      className={cn(
                        'shrink-0 border px-1.5 py-0.5 font-label text-[9.5px] font-bold caps-5 cursor-pointer',
                        ex.locked ? 'border-alert/50 bg-alert/15 text-alert' : 'border-ok/40 bg-ok/10 text-ok'
                      )}
                    >
                      {ex.locked ? 'Locked' : 'Open'}
                    </button>
                    <button
                      type="button"
                      title="Remove exit"
                      onClick={() => updateField({ Exits: exits.filter((_, i) => i !== idx) })}
                      className="text-dim hover:text-alert cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <ArrowRight className="h-3.5 w-3.5 shrink-0 text-secondary-ink" />
                    {ex.ref && ex.ref in places && (
                      <Chip
                        kind="world"
                        refText={`${world}/place/${ex.ref}`}
                        onOpen={() => onNavigate({ kind: 'place', key: ex.ref! })}
                        onRemove={() => {
                          const next = [...exits]
                          next[idx] = { ...ex, ref: null }
                          updateField({ Exits: next })
                        }}
                      />
                    )}
                    <div className="min-w-40 flex-1">
                      <WorldPlacePick
                        world={world}
                        value={ex.ref}
                        placeholder="Link destination place…"
                        onChange={(ref) => {
                          const next = [...exits]
                          next[idx] = { ...ex, ref }
                          updateField({ Exits: next })
                        }}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* ADD EXIT BUILDER */}
          <div className="flex flex-col gap-2 border border-line/50 tone-well-40 p-2.5">
            <Eyebrow>Add 1-Hop Exit</Eyebrow>
            <LinkTextarea
              rolls={false}
              rows={1}
              value={newExitLabel}
              onValue={setNewExitLabel}
              placeholder="Doorway, stair, road, or passage…"
              className="min-h-0 resize-none"
            />
            <div className="flex items-center gap-2">
              <WorldPlacePick
                world={world}
                value={newExitTarget}
                placeholder="Destination place…"
                onChange={setNewExitTarget}
                className="flex-1"
              />
              <Button size="sm" variant="primary" icon={<Plus />} onClick={addExit}>
                Add Exit
              </Button>
            </div>
          </div>

          {mermaid && (
            <div className="flex flex-col gap-1.5 border border-line/40 tone-panel-50 p-2.5">
              <div className="flex items-center gap-1.5">
                <Eye className="h-3.5 w-3.5 text-secondary-ink" />
                <Eyebrow>Local 1-Hop Topology</Eyebrow>
              </div>
              <pre className="overflow-x-auto font-mono text-[10.5px] text-dim">{mermaid}</pre>
            </div>
          )}
        </div>
      )
    },
    {
      value: 'here',
      label: 'Here',
      count: visitors.length,
      render: () => (
        <div className="flex flex-col gap-3.5">
          <PlaceHereSection
            world={world}
            placeKey={placeKey}
            places={places}
            use={use}
            visitors={visitors}
          />

          <PlaceEvents world={world} place={placeKey} />
        </div>
      )
    },
    {
      value: 'actions',
      label: 'Storyboards',
      render: () => (
        <PlaceStoryboardsSection
          world={world}
          placeKey={placeKey}
          placeName={String(active.Name || placeKey)}
          mode="editor"
          player={player}
        />
      )
    },
    {
      value: 'pieces',
      label: 'Pieces',
      count: zoneComponentsOf(active).length || undefined,
      render: () => (
        <PlaceScopeProvider worldId={world} placeKey={placeKey}>
          <EntityPieces
            title={String(active.Name || placeKey)}
            value={zoneComponentsOf(active)}
            onChange={(next) => updateField({ Comps: encodeZoneComponents(next) })}
          />
        </PlaceScopeProvider>
      )
    }
  ]

  const visibleTabs = use.entrances?.[placeKey] ? tabs : tabs.filter(t => t.value !== 'exits')
  const currentTab = visibleTabs.find(t => t.value === tab) ?? visibleTabs[0]

  return (
    <div className="flex min-h-0 flex-1 flex-col font-ui">
      <div className="flex flex-col gap-2 border-b border-line/50 tone-panel-60 px-3 py-2">
        {(regionTrail.length > 0 || placeTrail.length > 0) && (
          <div className="flex flex-wrap items-center gap-1">
            {regionTrail.map((rk, i) => (
              <span key={`r:${rk}`} className="inline-flex items-center gap-1">
                {i > 0 && <span className="text-faint">›</span>}
                <Chip kind="world" refText={`${world}/region/${rk}`} onOpen={() => onNavigate({ kind: 'region', key: rk })} />
              </span>
            ))}
            {placeTrail.map((pk, i) => (
              <span key={`p:${pk}`} className="inline-flex items-center gap-1">
                {(regionTrail.length > 0 || i > 0) && <span className="text-faint">›</span>}
                <Chip kind="world" refText={`${world}/place/${pk}`} onOpen={() => onNavigate({ kind: 'place', key: pk })} />
              </span>
            ))}
          </div>
        )}

        <div className="flex items-center gap-1">
          <Button
              size="sm"
              variant="ghost"
              icon={<Plus />}
              title="Add a Place inside this Place"
              onClick={() => onStartCreatePlace(regionKey ?? '', placeKey)}
            >
              Room
            </Button>
        </div>
      </div>

      <ShellTabs value={currentTab.value} options={visibleTabs} onChange={setTab} className="px-2 pt-1 tone-panel-40" />

      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {currentTab.render()}
        <div className="mt-4 flex justify-end border-t border-line/40 pt-2.5">
          <Button
            size="sm"
            variant="ghost"
            icon={<Trash2 className="text-alert" />}
            onClick={() =>
              confirmDelete(
                `Delete place "${placeName(places, placeKey)}"?`,
                'Unbind its entrance and remove the Place. Reassign child Places first.',
                () => engine('worlds.remove', { id: world, type: PLACE_TYPE_KEY, key: placeKey }),
                onDeleted
              )
            }
          >
            Delete Place
          </Button>
        </div>
      </div>
    </div>
  )
}

export function AtlasInspector({
  world,
  target,
  places,
  regions,
  here,
  player,
  use,
  back,
  forward,
  entrances,
  boundObject,
  onRedrawZone,
  onNavigate,
  onStartCreateRegion,
  onStartCreatePlace,
  onClose
}: {
  world: string
  target: AtlasTarget
  places: Record<string, WorldEntity>
  regions: Record<string, WorldEntity>
  here: Record<string, PlaceVisitor[]>
  player: string | null
  use: WorldMapUse
  back: (() => void) | null
  forward: (() => void) | null
  entrances: ReactNode
  /** When the Place is bound to a Map Object on this map, renders its settings inside the Object tab. */
  boundObject?: ReactNode
  onRedrawZone: () => void
  onNavigate: (target: AtlasTarget) => void
  onStartCreateRegion: (parentKey: string) => void
  onStartCreatePlace: (regionKey: string, insideKey: string | null) => void
  onClose: () => void
}) {
  const isRegion = target.kind === 'region'
  const record = isRegion ? regions[target.key] : places[target.key]
  const title = record ? String(record.Name || target.key) : target.key
  const entryPath = isRegion ? `${world}/region/${target.key}` : `${world}/place/${target.key}`
  const typeKey = isRegion ? REGION_TYPE_KEY : PLACE_TYPE_KEY

  const handleContextMenu = (e: MouseEvent) => {
    entryMenuAt(e, 'world', entryPath, title, [])
  }

  return (
    <div className="relative flex h-full min-h-0 w-full flex-1 flex-col overflow-hidden tone-panel-95">
      {/* INSPECTOR HEADER BAR */}
      <div
        onContextMenu={handleContextMenu}
        className="flex shrink-0 items-center justify-between gap-2 border-b border-line/60 tone-sidebar-80 px-2.5 py-2"
      >
        <div className="flex min-w-0 flex-1 items-center gap-1.5">
          <NavArrows back={back} forward={forward} />
          <span className="font-label text-[9.5px] font-bold caps-8 text-accent">
            {isRegion ? 'Region' : 'Place'}
          </span>
          <div className="min-w-0 flex-1 truncate text-[14px] font-semibold text-ink">
            <InlineTitle
              value={title}
              onSave={(next) => {
                if (next.trim()) {
                  void engine('worlds.put', { id: world, type: typeKey, key: target.key, entity: { Name: next.trim() } }).catch(
                    failed('Could not rename')
                  )
                }
              }}
            />
          </div>
          <CopyLinkButton kind="world" id={entryPath} />
        </div>

        <div className="flex shrink-0 items-center gap-0.5">
          <Button
            size="sm"
            variant="ghost"
            icon={<ArrowRightLeft />}
            title={`Copy "${title}" to another world`}
            onClick={() => openCopyToWorld({ entries: [{ ref: entryPath, title }], sourceWorld: world })}
          />
          <Button size="sm" variant="ghost" icon={<X />} title="Close inspector (Esc)" onClick={onClose} />
        </div>
      </div>

      {/* INDEPENDENTLY SCROLLING BODY (NEVER TRAPS MAP WHEEL ZOOM) */}
      <div className="relative min-h-0 flex-1 overflow-y-auto">
        {isRegion ? (
          <RegionInspectorBody
            world={world}
            regionKey={target.key}
            regions={regions}
            places={places}
            use={use}
            onNavigate={onNavigate}
            onRedrawZone={onRedrawZone}
            onStartCreateRegion={onStartCreateRegion}
            onStartCreatePlace={onStartCreatePlace}
            onDeleted={onClose}
          />
        ) : (
          <PlaceInspectorBody
            key={target.key}
            world={world}
            placeKey={target.key}
            places={places}
            regions={regions}
            here={here}
            player={player}
            use={use}
            entrances={entrances}
            boundObject={boundObject}
            onNavigate={onNavigate}
            onStartCreatePlace={onStartCreatePlace}
            onDeleted={onClose}
          />
        )}
      </div>
    </div>
  )
}
