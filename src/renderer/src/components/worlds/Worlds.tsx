import { useEffect, useMemo, useState, type MouseEvent } from 'react'
import {
  ArrowLeft,
  ArrowRightLeft,
  BookOpen,
  Flag,
  Play,
  Plus,
  Sliders,
  Tag,
  Trash2,
  Unlink,
  Users,
  Workflow
} from 'lucide-react'
import { PLACE_TYPE_KEY, REGION_TYPE_KEY, inspectSchema, type WorldMeta, type WorldSchema } from '@shared/world'
import { NPC_SEGMENT, type WorldNpc } from '@shared/worldNpcs'
import { EVENT_SEGMENT } from '@shared/game/worldEvents'
import { engine } from '../../lib/ipc'
import { openEntry } from '../../lib/library'
import { toast } from '../../store/toasts'
import { errorText } from '../../lib/format'
import { cn } from '../../lib/cn'
import {
  AddressTools,
  BrowsePick,
  Button,
  EmptyState,
  Popover,
  SaveState,
  Segmented,
  TagInput,
  confirmDelete,
  openMenu,
  useAddressPane,
  useAutosavedState
} from '../ui'
import { CanvasStudio, type CanvasStudioSlateDef } from '../canvasEditor'
import { useOpenWorld } from './openWorld'
import { CharacterAvatar } from '../chat/CharacterAvatar'
import { Chip } from '../chat/References'
import { CopyLinkButton } from '../data/CopyLinkButton'
import { WorldBoard } from './Board'
import { SchemaEditor } from './SchemaEditor'
import { WorldOpening } from './WorldOpening'
import { WorldPlacesTab } from './WorldPlacesTab'
import { StoryboardGraphEditor } from './StoryboardGraphEditor'
import { WorldCastStage } from './cast/WorldCastStage'
import { WorldFactions } from './WorldFactions'
import { openBringFromWorld } from './CopyToWorldModal'
import { useWorlds } from './useWorlds'
export { useWorlds }
import { WorldFlags } from './WorldFlags'
import { WorldTriggers } from './WorldTriggers'
import { WorldRecords } from './Records'
import { WorldKnowledgeList } from './WorldKnowledgeList'
import { WorldForgeModal } from './WorldForgeModal'
import { WorldHome } from './WorldHome'
import { parentOf } from '@shared/game/geography'
import type { AtlasTarget } from './AtlasInspector'
import { WorldEventsTab } from '../worldEvents/WorldEventsTab'
import { WorldMapView } from '../maps/WorldMapView'
import { useAtlasMaps } from '../maps/useMap'
import { usePlaceRecords } from '../maps/usePlaceRecords'
import { EntryPicker } from '../library/EntryPicker'
import { useWorldEvents } from '../worldEvents/useWorldEvents'
import { useApp } from '../../store/app'
import { useTools } from '../../store/tools'
import { useLive } from '../../lib/useLive'
import { checkConversions } from '../../store/conversions'
import { setWhere } from '../maps/placeActions'
import { failed } from '../../lib/notify'
import { entryMenuAt } from '../../views/data/entryMenu'

type CastPlacesSubTab = 'cast' | 'places'
type WorldLoreSubTab = 'events' | 'factions' | 'lore' | 'board'
type OpeningRulesSubTab = 'opening' | 'flags' | 'triggers' | 'schema' | 'records'

const ATLAS_SEGMENTS = new Set<string>([REGION_TYPE_KEY, 'region', PLACE_TYPE_KEY, 'place'])
const KNOWN_SEGMENTS = new Set<string>([
  REGION_TYPE_KEY,
  'region',
  PLACE_TYPE_KEY,
  'place',
  EVENT_SEGMENT,
  'faction',
  NPC_SEGMENT,
  'knowledge'
])

function SchemaJson({ world }: { world: WorldMeta }) {
  const valid = (t: string) => {
    try {
      return !inspectSchema(JSON.parse(t) as WorldSchema).errors.length
    } catch {
      return false
    }
  }
  const autosave = useAutosavedState<string>(
    '',
    (t) => engine('worlds.saveSchema', { id: world.id, schema: JSON.parse(t) as WorldSchema }),
    { when: valid }
  )
  const text = autosave.value
  useEffect(() => {
    void engine('worlds.schema', { id: world.id })
      .then((s) => autosave.reset(JSON.stringify(s, null, 2)))
      .catch(failed('Could not read the schema'))
  }, [world.id])
  const parsed = useMemo(() => {
    try {
      return { schema: JSON.parse(text) as WorldSchema, error: null }
    } catch (err) {
      return { schema: null, error: err instanceof Error ? err.message : String(err) }
    }
  }, [text])
  const check = parsed.schema
    ? inspectSchema(parsed.schema)
    : { errors: [parsed.error ?? 'Not valid JSON'], warnings: [] }
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <textarea
        value={text}
        onChange={(e) => autosave.set(e.target.value)}
        spellCheck={false}
        className="min-h-64 flex-1 resize-none border border-line/60 tone-panel-60 p-3 font-mono text-[12px] leading-relaxed text-ink"
      />
      <div className="flex max-h-40 flex-col gap-0.5 overflow-y-auto font-ui text-[11.5px]">
        {check.errors.map((e) => (
          <div key={e} className="text-alert">
            ✕ {e}
          </div>
        ))}
        {check.warnings.map((w) => (
          <div key={w} className="text-accent-soft">
            ! {w}
          </div>
        ))}
        {!check.errors.length && !check.warnings.length && <div className="text-ok">✓ No problems</div>}
      </div>
      <div className="flex justify-end">
        <SaveState status={autosave.status} error={autosave.error} blocked={check.errors[0] ?? null} />
      </div>
    </div>
  )
}

function WorldWorkspace({
  worlds,
  world,
  first,
  firstType,
  firstKey,
  onBackToHome,
  onSelectWorld,
  onCreateWorld,
  onDeleteWorld
}: {
  worlds: WorldMeta[]
  world: WorldMeta
  first: string
  firstType?: string
  firstKey?: string
  onBackToHome: () => void
  onSelectWorld: (id: string) => void
  onCreateWorld: () => void
  onDeleteWorld: (w: WorldMeta) => void
}) {
  const playEnabled = useTools((s) => s.list.some((m) => m.id === 'play' && m.state === 'on'))
  const inAddressPane = useAddressPane()

  const isCustomRecordRoute = Boolean(firstType && !KNOWN_SEGMENTS.has(firstType))

  const [castPlacesTab, setCastPlacesTab] = useState<CastPlacesSubTab>('cast')
  const [worldLoreTab, setWorldLoreTab] = useState<WorldLoreSubTab>(() => {
    if (firstType === 'faction') return 'factions'
    if (firstType === 'knowledge') return 'lore'
    return 'events'
  })
  const [openingRulesTab, setOpeningRulesTab] = useState<OpeningRulesSubTab>(() =>
    isCustomRecordRoute ? 'records' : 'opening'
  )
  const [schemaMode, setSchemaMode] = useState<'visual' | 'json'>('visual')
  const [boardsOpen, setBoardsOpen] = useState(false)
  const [controlledSlates, setControlledSlates] = useState<Record<string, boolean>>((): Record<string, boolean> => {
    if (!firstType || ATLAS_SEGMENTS.has(firstType)) return {}
    if (firstType === NPC_SEGMENT) return { cast_places: true }
    if (firstType === EVENT_SEGMENT || firstType === 'faction' || firstType === 'knowledge') return { world_lore: true }
    if (isCustomRecordRoute) return { opening_rules: true }
    return {}
  })

  const [schema, setSchema] = useState<WorldSchema | null>(null)
  const [route, setRoute] = useState<{ map: string; inside: string | null; target: AtlasTarget | null } | null>(null)
  const [shownMapId, setShownMapId] = useState<string | null>(null)
  const [pendingStampNpc, setPendingStampNpc] = useState<WorldNpc | null>(null)

  const atlas = useAtlasMaps(world.id)
  const mapUses = atlas?.uses ?? []
  const places = usePlaceRecords(world.id, undefined, 'template')
  const events = useWorldEvents(world.id)
  const factions = useLive(() => engine('factions.list'), 'factions.changed') ?? []
  const worldFactions = useMemo(() => factions.filter((f) => f.worldId === world.id), [factions, world.id])

  useEffect(() => {
    void engine('worlds.schema', { id: world.id })
      .then(setSchema)
      .catch((err) => {
        setSchema(null)
        failed('Could not read the world')(err)
      })
  }, [world.id, world.updatedAt])

  const initialAtlasTarget = useMemo<AtlasTarget | null>(() => {
    if (world.id !== first || !firstKey) return null
    if (firstType === REGION_TYPE_KEY || firstType === 'region') return { kind: 'region', key: firstKey }
    if (firstType === PLACE_TYPE_KEY || firstType === 'place') return { kind: 'place', key: firstKey }
    return null
  }, [world.id, first, firstType, firstKey])

  const mapForInitialTarget = useMemo(() => {
    if (!initialAtlasTarget) return null
    if (initialAtlasTarget.kind === 'region') {
      return mapUses.find((u) => Object.values(u.cellRegions ?? {}).includes(initialAtlasTarget.key))?.map ?? null
    }
    return mapUses.find((u) => Boolean(u.entrances?.[initialAtlasTarget.key]))?.map ?? null
  }, [initialAtlasTarget, mapUses])

  const activeMapId =
    (shownMapId ? mapUses.find((u) => u.map === shownMapId)?.map : null) ??
    mapForInitialTarget ??
    mapUses[0]?.map ??
    null

  const mapNameOf = (id: string) => mapUses.find((u) => u.map === id)?.instance.name ?? id
  const placeCount = Object.keys(places).length

  const useMap = (map: string) =>
    void engine('worlds.useMap', { id: world.id, map })
      .then(() => {
        setShownMapId(map)
        setBoardsOpen(false)
      })
      .catch(failed('Could not use the map'))

  const dropMap = (map: string) =>
    confirmDelete(
      `Remove ${mapNameOf(map)} from this world?`,
      'This removes the world copy and its local edits. The template stays in Map Studio.',
      () => engine('worlds.dropMap', { id: world.id, map }),
      undefined,
      'Remove from World'
    )

  const onStart = (place: string) => {
    const player = world.player
    if (!player) return toast.info('No active player', 'Choose a character in the World header first.')
    void setWhere(player, place, world.id)
      .then(() => {
        if (playEnabled) {
          toast.success('Starting location set', 'Character is ready. Entering Play mode…')
          useApp.getState().setView('play')
        } else {
          toast.success('Starting location set', 'Character starting place updated.')
        }
      })
      .catch(failed('Could not start there'))
  }

  const launchStampOnMap = (npc?: WorldNpc | null) => {
    if (!activeMapId) {
      toast.info('Attach a Map First', 'Link a map in Atlas before stamping on it.')
    }
    setPendingStampNpc(npc ?? null)
    setControlledSlates((prev) => ({ ...prev, cast_places: false }))
    setBoardsOpen(false)
  }

  const openWorldAlmanac = () => {
    void engine('almanacs.list')
      .then(async (list) => {
        const existing = list.find((a) => a.worldId === world.id)
        if (existing) {
          openEntry('almanac', existing.id)
          return
        }
        const created = await engine('almanacs.save', {
          almanac: {
            title: `${world.name} Almanac`,
            worldId: world.id,
            currentTime: world.launch?.startingTime ?? 8 * 3600
          }
        })
        await engine('almanacs.snapshot', { id: created.id }).catch(() => null)
        openEntry('almanac', created.id)
      })
      .catch(failed('Could not open world almanac'))
  }

  const mapTabMenu = (e: MouseEvent, mapId: string) =>
    openMenu(e, mapNameOf(mapId), [
      ...[false, true].map((reset) => {
        const label = reset ? 'Reset map to template' : 'Update map from template'
        return {
          label,
          danger: reset,
          onSelect: () =>
            confirmDelete(
              label + '?',
              reset
                ? 'Replace this world’s map layers, terrain, triggers and spawners. Conflicting Place and Region links prevent reset.'
                : 'Refresh unchanged template layers and add new ones. Keep locally edited layers and world bindings.',
              async () => {
                try {
                  await engine('worlds.refreshMap', { id: world.id, map: mapId, reset })
                } catch (err) {
                  toast.error(label + ' failed', world.name + ' · ' + mapNameOf(mapId) + ' · ' + errorText(err))
                }
              },
              undefined,
              label
            )
        }
      }),
      { label: 'Remove from World', icon: <Unlink />, danger: true, onSelect: () => dropMap(mapId) }
    ])

  const atlasMapPicker = (
    <div className="flex flex-wrap items-center gap-1.5">
      {atlas && atlas.errors.length > 0 && mapUses.length > 0 && (
        <div role="alert" className="text-xs text-ink">
          Unavailable attachments · {atlas.errors.join(' · ')}
        </div>
      )}
      {mapUses.map((u) => {
        const isCurrent = u.map === activeMapId
        return (
          <button
            key={u.map}
            type="button"
            onClick={() => {
              setRoute(null)
              setShownMapId(u.map)
            }}
            onContextMenu={(e) => mapTabMenu(e, u.map)}
            className={cn(
              'flex h-6 cursor-pointer items-center gap-1.5 border px-2 font-label text-[10px] font-bold caps-5 transition-colors',
              isCurrent
                ? 'border-secondary-ink/70 bg-secondary/15 text-secondary-ink'
                : 'border-line/50 tone-well-50 text-dim hover:border-accent hover:text-ink'
            )}
            title={`${mapNameOf(u.map)} · Right-click for map actions`}
          >
            <span className="max-w-32 truncate">{mapNameOf(u.map)}</span>
          </button>
        )
      })}
      {atlas && !atlas.errors.length && (
        <Popover
          title="Use a map from Map Studio"
          trigger={
            <span className="inline-flex h-6 cursor-pointer items-center gap-1 border border-line/60 tone-well-50 px-2 font-label text-[10px] font-bold caps-5 text-accent hover:border-accent hover:text-ink">
              <Plus className="h-3 w-3" /> Use Map
            </span>
          }
        >
          {(close) => (
            <EntryPicker
              kind="map"
              title="Use a map"
              inline
              onClose={close}
              onPick={(hit) => {
                useMap(hit.id)
                close()
              }}
            />
          )}
        </Popover>
      )}
    </div>
  )

  const worldContextControls = (
    <div
      onContextMenu={(e) => entryMenuAt(e, 'world', world.id, world.name, [])}
      className="flex flex-wrap items-center gap-2 font-ui"
    >
      <Button size="sm" variant="ghost" icon={<ArrowLeft />} onClick={onBackToHome} title="Back to World Studio">
        Worlds
      </Button>

      <div className="w-40">
        <BrowsePick
          value={world.id}
          options={worlds.map((w) => ({
            value: w.id,
            label: w.name,
            group: 'Worlds'
          }))}
          placeholder="Select world"
          clearable={false}
          onChange={(next) => {
            if (next) onSelectWorld(next)
          }}
        />
      </div>

      <Button size="sm" variant="ghost" icon={<Plus />} onClick={onCreateWorld} title="Create new world">
        World
      </Button>

      {worlds.length > 1 && (
        <Button
          size="sm"
          variant="ghost"
          icon={<ArrowRightLeft />}
          onClick={() => openBringFromWorld({ targetWorld: world.id })}
          title="Copy factions, regions, places, lore, events, NPCs, or custom records from another world"
        >
          From world…
        </Button>
      )}

      <CopyLinkButton kind="world" id={world.id} />

      <div className="flex items-center gap-1.5 border border-line/60 tone-well-50 px-2 py-0.5">
        <CharacterAvatar sheetId={world.player} size={20} />
        <span className="font-label text-[9.5px] font-bold caps-5 text-dim">You:</span>
        {world.player ? (
          <Chip
            kind="sheet"
            refText={world.player}
            onRemove={() =>
              void engine('worlds.setPlayer', { id: world.id, sheet: null }).catch(failed('Could not clear player'))
            }
          />
        ) : null}
        <Popover
          title="Choose your active character in this world"
          trigger={
            <span className="cursor-pointer font-label text-[10px] caps-5 text-accent hover:text-ink">
              {world.player ? 'Switch' : 'Choose…'}
            </span>
          }
        >
          {(close) => (
            <EntryPicker
              kind="sheet"
              title="Select Player Character"
              inline
              onClose={close}
              onPick={(hit) => {
                void engine('worlds.setPlayer', { id: world.id, sheet: hit.id }).catch(failed('Could not set player'))
                close()
              }}
            />
          )}
        </Popover>
      </div>

      <Popover
        title="World tags"
        className="w-72 p-3"
        trigger={
          <span className="inline-flex h-7 cursor-pointer items-center gap-1 border border-line/60 tone-well-50 px-2 font-label text-[10px] caps-5 text-dim hover:border-accent hover:text-ink">
            <Tag className="h-3 w-3 text-accent" />
            <span>{world.tags.length > 0 ? world.tags.map((t) => `#${t}`).join(' ') : 'Tags'}</span>
          </span>
        }
      >
        <TagInput
          value={world.tags}
          onChange={(tags) => void engine('worlds.setTags', { id: world.id, tags }).catch(failed('Could not save tags'))}
        />
      </Popover>
    </div>
  )

  const headerRightActions = (
    <div className="flex flex-wrap items-center gap-1.5">
      <Button
        size="sm"
        variant={boardsOpen ? 'primary' : 'secondary'}
        icon={<Workflow className="h-3.5 w-3.5" />}
        onClick={() => setBoardsOpen((v) => !v)}
        title="Open this world's Storyboards & Logic Boards"
      >
        Boards
      </Button>

      <Button
        size="sm"
        variant="ghost"
        icon={<BookOpen className="h-3.5 w-3.5" />}
        onClick={openWorldAlmanac}
        title="Open this world's Almanac (Chronicle & Player World Codex)"
      >
        Almanac
      </Button>

      {playEnabled && (
        <Button
          size="sm"
          variant="primary"
          icon={<Play className="h-3.5 w-3.5" />}
          onClick={() => useApp.getState().setView('play')}
          title="Enter Play mode"
        >
          Play
        </Button>
      )}

      <Button
        size="sm"
        variant="ghost"
        icon={<Trash2 className="h-3.5 w-3.5 text-alert" />}
        onClick={() => onDeleteWorld(world)}
        title="Delete world"
      />
    </div>
  )

  const slates = useMemo<CanvasStudioSlateDef[]>(
    () => [
      {
        id: 'cast_places',
        label: 'Cast & Places',
        tag: 'WORLD',
        icon: <Users />,
        badge: placeCount || undefined,
        defaultDock: 'left',
        defaultWidth: 520,
        defaultHeight: 620,
        render: () => (
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-bg">
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-line/40 tone-panel-40 px-3 py-2">
              <Segmented<CastPlacesSubTab>
                value={castPlacesTab}
                onChange={setCastPlacesTab}
                options={[
                  { value: 'cast', label: 'Cast & Archetypes' },
                  { value: 'places', label: `Places (${placeCount})` }
                ]}
              />
            </div>
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
              {castPlacesTab === 'cast' ? (
                <WorldCastStage
                  key={`${world.id}:editor`}
                  world={world}
                  mode="editor"
                  initialNpcKey={world.id === first && firstType === NPC_SEGMENT ? firstKey : undefined}
                  onStampOnMap={launchStampOnMap}
                />
              ) : (
                <WorldPlacesTab key={world.id} world={world} />
              )}
            </div>
          </div>
        )
      },
      {
        id: 'world_lore',
        label: 'Factions & Lore',
        tag: 'WORLD',
        icon: <Flag />,
        badge: events.length + worldFactions.length || undefined,
        defaultDock: 'right',
        defaultWidth: 560,
        defaultHeight: 640,
        render: () => (
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-bg">
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-line/40 tone-panel-40 px-3 py-2">
              <Segmented<WorldLoreSubTab>
                value={worldLoreTab}
                onChange={setWorldLoreTab}
                options={[
                  { value: 'events', label: `Events (${events.length})` },
                  { value: 'factions', label: `Factions (${worldFactions.length})` },
                  { value: 'lore', label: 'Lore' },
                  { value: 'board', label: 'Board' }
                ]}
              />
            </div>
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
              {worldLoreTab === 'events' && (
                <WorldEventsTab
                  key={world.id}
                  world={world}
                  initialKey={world.id === first && firstType === EVENT_SEGMENT ? firstKey : undefined}
                />
              )}
              {worldLoreTab === 'factions' && <WorldFactions key={`${world.id}:editor`} world={world} mode="editor" />}
              {worldLoreTab === 'lore' && <WorldKnowledgeList key={`${world.id}:editor`} world={world} mode="editor" />}
              {worldLoreTab === 'board' && <WorldBoard key={world.id} worldId={world.id} mode="editor" />}
            </div>
          </div>
        )
      },
      {
        id: 'opening_rules',
        label: 'Opening & Rules',
        tag: 'WORLD',
        icon: <Sliders />,
        defaultDock: 'right',
        defaultWidth: 540,
        defaultHeight: 640,
        render: () => (
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-bg">
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-line/40 tone-panel-40 px-3 py-2">
              <Segmented<OpeningRulesSubTab>
                value={openingRulesTab}
                onChange={setOpeningRulesTab}
                options={[
                  { value: 'opening', label: 'Opening' },
                  { value: 'flags', label: 'Flags' },
                  { value: 'triggers', label: 'Triggers' },
                  { value: 'schema', label: 'Schema' },
                  { value: 'records', label: 'Records' }
                ]}
              />
            </div>
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
              {openingRulesTab === 'opening' && <WorldOpening key={world.id} world={world} />}
              {openingRulesTab === 'flags' && (
                <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-4">
                  <WorldFlags key={world.id} world={world} />
                </div>
              )}
              {openingRulesTab === 'triggers' && (
                <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-4">
                  <WorldTriggers key={world.id} world={world} />
                </div>
              )}
              {openingRulesTab === 'schema' && (
                <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="type-title text-ink">World Data Schema</span>
                    <Segmented
                      value={schemaMode}
                      onChange={setSchemaMode}
                      options={[
                        { value: 'visual', label: 'Visual' },
                        { value: 'json', label: 'JSON' }
                      ]}
                    />
                  </div>
                  {schemaMode === 'visual' ? (
                    <SchemaEditor key={world.id} worldId={world.id} />
                  ) : (
                    <SchemaJson key={world.id} world={world} />
                  )}
                </div>
              )}
              {openingRulesTab === 'records' && (
                <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-4">
                  {schema ? (
                    <WorldRecords
                      key={world.id}
                      worldId={world.id}
                      schema={schema}
                      initialType={world.id === first ? firstType : undefined}
                      initialKey={world.id === first ? firstKey : undefined}
                    />
                  ) : (
                    <EmptyState title="No schema yet">Define custom data types in Schema first.</EmptyState>
                  )}
                </div>
              )}
            </div>
          </div>
        )
      }
    ],
    [
      world,
      first,
      firstType,
      firstKey,
      placeCount,
      events.length,
      worldFactions.length,
      castPlacesTab,
      worldLoreTab,
      openingRulesTab,
      schemaMode,
      schema
    ]
  )

  const renderAtlas = () =>
    !atlas ? (
      <div role="status" className="p-3 text-dim">
        Loading world maps…
      </div>
    ) : !activeMapId && atlas.errors.length ? (
      <EmptyState title="Could not load world maps">
        <div role="alert" className="whitespace-pre-wrap">
          {atlas.errors.join('\n')}
        </div>
      </EmptyState>
    ) : activeMapId ? (
      <WorldMapView
        atlas={atlas}
        key={`${world.id}/${activeMapId}/editor`}
        world={world.id}
        mapId={activeMapId}
        mode="editor"
        initialTarget={route?.map === activeMapId ? route.target : initialAtlasTarget}
        inside={
          route?.map === activeMapId
            ? route.inside
            : initialAtlasTarget?.kind === 'place'
              ? parentOf(places, initialAtlasTarget.key)
              : null
        }
        onMap={(map, inside, target) => {
          setRoute({ map, inside, target })
          setShownMapId(map)
        }}
        initialStampNpc={pendingStampNpc}
        onConsumeStamp={() => setPendingStampNpc(null)}
        onStart={onStart}
      />
    ) : (
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center p-6">
        <EmptyState title="Link a Map to Open the Atlas">
          Attach a map from Map Studio to paint Regions, place entrances and stamp NPCs directly onto it.
          <div className="mt-3 flex justify-center">
            <Popover
              title="Use a map from Map Studio"
              trigger={
                <Button size="sm" variant="primary" icon={<Plus />}>
                  Use a map
                </Button>
              }
            >
              {(close) => (
                <EntryPicker
                  kind="map"
                  title="Use a map"
                  inline
                  onClose={close}
                  onPick={(hit) => {
                    useMap(hit.id)
                    close()
                  }}
                />
              )}
            </Popover>
          </div>
        </EmptyState>
      </div>
    )

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-bg">
      {inAddressPane && <AddressTools order={10}>{worldContextControls}</AddressTools>}
      <CanvasStudio
        studioId={`world:${world.id}`}
        headerLeft={!inAddressPane ? worldContextControls : atlasMapPicker}
        headerCenter={!inAddressPane ? atlasMapPicker : undefined}
        headerRight={headerRightActions}
        slates={slates}
        controlledOpenSlates={controlledSlates}
        onToggleSlate={(slateId, next) =>
          setControlledSlates((prev) => ({ ...prev, [slateId]: next }))
        }
        subView={
          boardsOpen
            ? {
                id: 'boards',
                title: `${world.name} — Storyboards & Logic Boards`,
                backLabel: 'Back to Atlas',
                onClose: () => setBoardsOpen(false),
                render: () => <StoryboardGraphEditor key={world.id} worldId={world.id} />
              }
            : null
        }
      >
        {renderAtlas()}
      </CanvasStudio>
    </div>
  )
}

export function WorldsPanel({ initial = null }: { initial?: string | null }) {
  const list = useWorlds()
  useEffect(() => {
    checkConversions('world-events')
    checkConversions('factions')
    checkConversions('world-npcs')
    checkConversions('decisions-storyboards')
    checkConversions('trigger-actions-storyboards')
    checkConversions('map-triggers-storyboards')
    checkConversions('inline-play-storyboards')
  }, [])
  const [first, firstType, firstKey] = (initial ?? '').split('/')
  const [selected, setSelected] = useState<string | null>(first || null)
  const [forgeOpen, setForgeOpen] = useState(false)
  const world = selected ? (list.find((w) => w.id === selected) ?? null) : null

  const setOpenWorld = useOpenWorld((s) => s.setOpenWorld)
  useEffect(() => {
    setOpenWorld(world ? { id: world.id, title: world.name } : null)
    return () => setOpenWorld(null)
  }, [world?.id, world?.name, setOpenWorld])

  const create = () => setForgeOpen(true)

  const remove = (w: WorldMeta) =>
    void engine('saves.list', { world: w.id })
      .then((res) => {
        const n = res.saves.length
        confirmDelete(
          `Delete ${w.name}?`,
          `Every record goes with it${n ? `, and its ${n === 1 ? 'save' : `${n} saves`}: their characters leave first, taking their state onto their sheets` : ''}. Any linked Almanac keeps its frozen Chronicle and Codex snapshot.`,
          () => {
            if (selected === w.id) setSelected(null)
            return engine('worlds.delete', { id: w.id })
          }
        )
      })
      .catch(failed('Could not read its saves'))

  if (!world) {
    return (
      <>
        <WorldHome
          worlds={list}
          onOpenWorld={(id) => setSelected(id)}
          onCreateWorld={create}
          onDeleteWorld={remove}
        />
        <WorldForgeModal
          open={forgeOpen}
          onClose={() => setForgeOpen(false)}
          onCreated={(w) => {
            setForgeOpen(false)
            setSelected(w.id)
          }}
        />
      </>
    )
  }

  return (
    <>
      <WorldWorkspace
        key={`${world.id}:${initial ?? ''}`}
        worlds={list}
        world={world}
        first={first}
        firstType={firstType}
        firstKey={firstKey}
        onBackToHome={() => setSelected(null)}
        onSelectWorld={setSelected}
        onCreateWorld={create}
        onDeleteWorld={remove}
      />
      <WorldForgeModal
        open={forgeOpen}
        onClose={() => setForgeOpen(false)}
        onCreated={(w) => {
          setForgeOpen(false)
          setSelected(w.id)
        }}
      />
    </>
  )
}
