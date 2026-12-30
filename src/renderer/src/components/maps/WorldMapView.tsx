import { PlaceDoors } from './PlaceDoors'
import { PassageEditor, PassagePickBar, withReturnPassageObject } from './PassageEditor'
import { PointPreview } from './pointPreview'
import { PassagePiece } from '@shared/game/components/world/Passage'
import { useGameCatalog } from '../game/useGameCatalog'
import { WorldMapThumb } from '../worlds/WorldMapPick'
import { EntranceOverlay, type EntranceCanvas } from './EntrancePointPicker'
import { useEffect, useMemo, useRef, useState, type ComponentProps, type MouseEvent, type MutableRefObject, type ReactNode } from 'react'
import { useStore } from 'zustand'
import {
  CanvasStoreContext,
  createCanvasStore,
  type CanvasLayerState
} from '../canvasEditor'
import {
  Box,
  Cable,
  Layers3,
  Undo2,
  ChevronDown,
  ChevronRight,
  DoorOpen,
  FolderOpen,
  Layers,
  MapPin,
  Maximize2,
  PanelLeftClose,
  PenLine,
  Plus,
  RotateCw,
  Skull,
  Sparkles,
  Stamp,
  Trash2,
  Unlink,
  UserPlus,
  Users,
  Workflow,
  Zap
} from 'lucide-react'
import {
  changeLayer,
  forgetMapThing,
  layerOn,
  mapThingKey,
  mapThingOf,
  PLACE_THING,
  PROP_THING,
  REGION_THING,
  SPAWNER_THING,
  TOKEN_THING,
  TRIGGER_THING,
  type Wire,
  mapCenter, mapObjects, newCreatureSpawner, objectCenter, objectSpot, placeContext,
  moveLayer,
  placeId,
  placeTree,
  regionTree,
  type ConditionGating,
  type MapData,
  type MapSpace,
  type MapSpot,
  type ObjectLayerData,
  type PlaceNode,
  type PlaceVisitor,
  type AtlasCreationRecord,
  type WorldMapUse,
  wholeMap
} from '@shared/maps'
import { movedForm, type Point } from '@shared/shapes'
import { parentOf, type PlaceEntrance } from '@shared/game/geography'
import { PLACE_TYPE_KEY, REGION_TYPE_KEY, recordKey, type WorldEntity } from '@shared/world'
import { monsterToSheetInput } from '@shared/game/creatures'
import type { WorldNpc } from '@shared/worldNpcs'
import { showName } from '@shared/ids'
import type { ComponentDef } from '@shared/game/core'
import { triggerBadgeLabel } from '@shared/game/triggers'
import type { MapCellEdit } from '@shared/game/cells/mapCellEdits'
import { doorMarks } from '@shared/game/doorMarks'
import { cellEditStep, regionsStep, trimStep, type UseCellStep } from '@shared/game/cells/useCellSteps'
import { useTerrainSource } from './useTerrainSource'
import { resolveRegionAt } from '@shared/game/zones'
import { WireCard, wireLabel, outputs } from '../worlds/mapLayers/WireCard'
import { triggerFlagsIn, triggerSignalDef } from '@shared/game/triggers'
import {
  Button,
  EmptyState,
  LoadingScreen,
  Modal,
  Popover,
  SearchBar,
  askText,
  confirmDelete,
  openMenu,
  type MenuItem
} from '../ui'
import type { HeldMap, WorldMapOutline } from '@shared/mapLayers'
import { engine } from '../../lib/ipc'
import { useLibraryData, useLive } from '../../lib/useLive'
import { failed } from '../../lib/notify'
import { toast } from '../../store/toasts'
import { cn } from '../../lib/cn'
import { entryMenuAt } from '../../views/data/entryMenu'
import type { MapInsides } from './MapCanvas'
import { LiveMapCanvas } from './studio/LiveMapCanvas'
import { ChunkGridOverlay } from './studio/ChunkGridOverlay'
import { MapRecipeSlate } from './studio/MapRecipeSlate'
import { MapBusyOverlay } from './studio/MapBusyOverlay'
import { MapOverviewEditor } from './studio/MapOverviewEditor'
import { MapSizeSlate } from './studio/MapSizeSlate'
import { StudioMapGenerator } from './studio/StudioMapGenerator'
import { DraftSaveState, StudioMapReadout } from './studio/StudioMapReadout'
import { useStudioMap } from './studio/useStudioMap'
import { placeInsides, type PlaceInside } from '@shared/game/placeInsides'
import type { StoredMapObject } from '@shared/game/mapObjects'
import type { CharacterSheet } from '@shared/types'
import { BuildPaletteDock } from './BuildPaletteDock'
import { ToolOptionsSlate, useCanvasToolController } from '../canvasEditor'
import type { AtlasToolContext, PendingRegion, PlaceEntranceTarget } from './tools/AtlasTool'
import { WORLD_STUDIO_TOOLS, placedProp, stampSize, type AnyMapTool } from './tools/MapTool'
import { pickObjectLayer } from './addImageLayer'
import { placedPropActions, type PlacedPropOps } from './placedPropActions'
import { ANY_STATE, deleteKeys, keySpec, registerKeybinds, SAVE_KEY, undoKeys, useKeyActions, type KeyAction } from '../../store/keybinds'
import { useCollisionTypes } from '../game/useCollisionTypes'
import { mergeToolPalettes } from './tools/toolPalette'
import { useCompendiumList } from '../dnd/useCompendiumList'
import { swallowNextContextMenu } from '../../lib/contextMenuSwallow'
import type { CellChange } from '@shared/game/cellEdits'
import { cellLosses } from '@shared/game/cellLosses'
import { MapCellsDrawing } from './cells/MapCellsDrawing'
import { cellMenuItems, WORLD_LOSS_NOTE } from './tools/cellTools'
import { GraphCanvasSlate, GraphSlateStackProvider } from '../nodeGraph'
import { placeName } from './placeShapes'
import { usePlacesWithRegions, usePlaceData, useRegionRecords, type PlaceData, type WorldLayer } from './usePlaceRecords'
import { useOpenedOnce } from '../../lib/useOpenedOnce'
import { useMapPictures } from './useMapPictures'
import { characterItems, placeItems, setWhere } from './placeActions'
import { useMapTokens } from './useMapTokens'
import { useEscapeLayer } from '../../lib/escape'
import { useViewPlace } from '../../lib/viewPlace'
import { useHeldMap, useHeldWorldMaps, useWorldMapOutlines, type WorldOutlines } from './useMap'

const NO_OUTLINES: WorldMapOutline[] = []
import { MAP_USE_LENS, useHeldDraft } from './useHeldDraft'
import { useUnsavedMap } from './useUnsavedMap'
import { OnLiveMap } from './HeldLayers'
import { MapLayerSwitcher } from './MapLayerSwitcher'
import { changeMapSpace, changeSpaceLayers, mapLayerHolding, mapSpace, mapSpaces, thingsInSpaces, withMapSpace } from '@shared/mapLayers/completeMap'
import { grownToPoint, worldMapGrown } from '@shared/mapLayers/grownToHold'
import { useWorldPlayer } from '../play/useWorldPlayer'
import { AddPredefinedObjectPanel } from './AddPredefinedObjectModal'
import { newTrigger } from '@shared/game/triggers'
import { WorldObjectInspector } from './WorldObjectInspector'
import { WorldTriggerInspector } from './WorldTriggerInspector'
import { WorldCharacterInspector } from './WorldCharacterInspector'
import { SpawnerInspector } from './SpawnerInspector'
import { PlaceSpawnerPanel } from './PlaceSpawnerModal'
import { SheetPortrait } from '../data/SheetPortrait'
import { FlagSelect } from '../game/FlagSelect'
import type { MapObjectHandlers } from './mapObjects'
import { assignFaction } from '../factions/FactionSelect'
import { AtlasInspector, type AtlasTarget } from '../worlds/AtlasInspector'
import { askRemoveWorldMap } from '../worlds/removeMap'
import { AtlasTopToolbar, StampPickerPanel, type StampBrush } from './AtlasToolDock'
import { TilesetManagerPanel } from './TilesetManagerModal'
import { LayerTree } from '../worlds/mapLayers/LayerTree'
import { wiringTabs } from '../worlds/mapLayers/ThingWiring'
import { useMapOrganise } from '../worlds/mapLayers/useMapOrganise'
import { layerFlags } from '../worlds/mapLayers/layerOps'
import { dragProps } from '../worlds/mapLayers/thingDrag'
import { groupActions, linkableThing, removeThings } from './things'

/** The key state a selected region puts World Studio in. */
const REGION_KEY_STATE = 'selected:region'
const EDIT_TERRITORY_KEY = 'world.editTerritory'
registerKeybinds([{ id: EDIT_TERRITORY_KEY, group: 'canvas-tools', label: 'Edit the selected region’s territory', hint: 'With a region selected in World Studio.', defaultSpec: keySpec('G') }])

export type AtlasCreation = (
  | { place: { key: string; name: string }; region?: never }
  | { region: { key: string; name: string; parent?: string }; place?: never }
) & { onCreated: (key: string) => void }

type OutlinerFilter = 'all' | 'zones' | 'cast' | 'items' | 'groups'

function OutlinerSection({
  title,
  count,
  icon,
  open,
  onToggle,
  actions,
  children
}: {
  title: string
  count: number
  icon: ReactNode
  open: boolean
  onToggle: () => void
  actions?: ReactNode
  children: ReactNode
}) {
  return (
    <div className="border-b border-line/30 last:border-b-0">
      <div className="group/sec flex h-7 items-center gap-1 px-1.5 tone-well-40 hover:tone-well-60 transition-colors">
        <button
          type="button"
          onClick={onToggle}
          className="flex min-w-0 flex-1 items-center gap-1.5 text-left cursor-pointer"
        >
          {open ? (
            <ChevronDown className="h-3 w-3 shrink-0 text-faint" />
          ) : (
            <ChevronRight className="h-3 w-3 shrink-0 text-faint" />
          )}
          <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center text-dim [&>svg]:h-3 [&>svg]:w-3">
            {icon}
          </span>
          <span className="truncate font-label text-[10px] font-bold caps-8 text-dim group-hover/sec:text-ink">
            {title}
          </span>
          <span className="shrink-0 font-data text-[9.5px] text-faint">{count}</span>
        </button>
        {actions && (
          <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover/sec:opacity-100 focus-within:opacity-100">
            {actions}
          </div>
        )}
      </div>
      {open && <div className="py-0.5">{children}</div>}
    </div>
  )
}

function matchesFilter(name: string, key: string, q: string): boolean {
  return !q || name.toLowerCase().includes(q) || key.toLowerCase().includes(q)
}

function SpatialPlaceSubtree({
  nodes,
  here,
  activeTarget,
  filterText,
  depth,
  onPickPlace,
  onPlaceMenu
}: {
  nodes: PlaceNode[]
  here: Record<string, PlaceVisitor[]>
  activeTarget: AtlasTarget | null
  filterText: string
  depth: number
  onPickPlace: (key: string) => void
  onPlaceMenu: (e: MouseEvent, key: string) => void
}) {
  const [closed, setClosed] = useState<Record<string, boolean>>({})
  const hasVisible = (node: PlaceNode): boolean =>
    matchesFilter(node.name, node.key, filterText) || node.children.some(hasVisible)

  return (
    <>
      {nodes.filter(hasVisible).map((n) => {
        const isOpen = !closed[n.key]
        const isSelected = activeTarget?.kind === 'place' && activeTarget.key === n.key
        const visitorCount = (here[n.key] ?? []).length
        return (
          <div key={n.key}>
            <div
              onClick={() => onPickPlace(n.key)}
              onContextMenu={(e) => onPlaceMenu(e, n.key)}
              style={{ paddingLeft: `${8 + depth * 13}px` }}
              className={cn(
                'flex cursor-pointer items-center gap-1.5 border-l-2 py-1 pr-2 text-[12px] transition-colors',
                isSelected
                  ? 'border-l-accent bg-accent/12 font-semibold text-ink'
                  : 'border-l-transparent text-dim hover:tone-card-40 hover:text-ink'
              )}
            >
              {n.children.length > 0 ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    setClosed((s) => ({ ...s, [n.key]: !s[n.key] }))
                  }}
                  className="flex h-3.5 w-3.5 shrink-0 items-center justify-center text-faint hover:text-ink cursor-pointer"
                >
                  {isOpen ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
                </button>
              ) : (
                <MapPin className={cn('h-3 w-3 shrink-0', isSelected ? 'text-accent' : 'text-accent-soft')} />
              )}
              <span className="min-w-0 flex-1 truncate">{n.name}</span>
              {visitorCount > 0 ? (
                <span className="shrink-0 font-data text-[9.5px] text-ok">{visitorCount}</span>
              ) : !n.shaped ? (
                <span className="shrink-0 font-label text-[9px] caps-5 text-warn">Unbound</span>
              ) : null}
            </div>
            {isOpen && n.children.length > 0 && (
              <SpatialPlaceSubtree
                nodes={n.children}
                here={here}
                activeTarget={activeTarget}
                filterText={filterText}
                depth={depth + 1}
                onPickPlace={onPickPlace}
                onPlaceMenu={onPlaceMenu}
              />
            )}
          </div>
        )
      })}
    </>
  )
}

function SpatialRegionSubtree({
  nodes,
  places,
  bindings,
  here,
  activeTarget,
  filterText,
  showRegions,
  showPlaces,
  depth,
  onPickRegion,
  onRegionMenu,
  onPickPlace,
  onPlaceMenu,
  onAddPlaceInRegion
}: {
  nodes: PlaceNode[]
  places: Record<string, WorldEntity>
  bindings: Record<string, PlaceEntrance>
  here: Record<string, PlaceVisitor[]>
  activeTarget: AtlasTarget | null
  filterText: string
  showRegions: boolean
  showPlaces: boolean
  depth: number
  onPickRegion: (key: string) => void
  onRegionMenu: (e: MouseEvent, key: string) => void
  onPickPlace: (key: string) => void
  onPlaceMenu: (e: MouseEvent, key: string) => void
  onAddPlaceInRegion?: (regionKey: string) => void
}) {
  const [closed, setClosed] = useState<Record<string, boolean>>({})

  return (
    <>
      {nodes.map((rNode) => {
        const directPlaces = Object.fromEntries(
          Object.entries(places).filter(([, p]) => {
            const inside = typeof p.Inside === 'string' ? p.Inside : ''
            const parentInSameRegion = Boolean(inside && places[inside]?.Region === rNode.key)
            return p.Region === rNode.key && !parentInSameRegion
          })
        )
        const allRegionPlaces = Object.fromEntries(Object.entries(places).filter(([, p]) => p.Region === rNode.key))
        const pNodes = placeTree(allRegionPlaces, bindings).filter((pn) => pn.key in directPlaces || !(places[pn.key]?.Inside as string))
        const matchesSelf = matchesFilter(rNode.name, rNode.key, filterText)
        const hasPlaceMatch = Object.entries(allRegionPlaces).some(([pk, pv]) => matchesFilter(String(pv.Name || pk), pk, filterText))
        if (filterText && !matchesSelf && !hasPlaceMatch && rNode.children.length === 0) return null

        const isOpen = !closed[rNode.key]
        const isSelected = activeTarget?.kind === 'region' && activeTarget.key === rNode.key

        return (
          <div key={rNode.key} className="mb-1">
            {showRegions && (
              <div
                {...(onAddPlaceInRegion ? dragProps({ things: [mapThingKey(REGION_THING, rNode.key)] }) : {})}
                onClick={() => onPickRegion(rNode.key)}
                onContextMenu={(e) => onRegionMenu(e, rNode.key)}
                style={{ paddingLeft: `${8 + depth * 12}px` }}
                className={cn(
                  'group/reg flex cursor-pointer items-center gap-1.5 border-l-2 py-1.5 pr-2 text-[11.5px] transition-colors',
                  isSelected
                    ? 'border-l-secondary-ink bg-secondary/15 font-bold text-secondary-ink'
                    : 'border-l-transparent text-ink/90 hover:tone-card-40'
                )}
              >
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    setClosed((s) => ({ ...s, [rNode.key]: !s[rNode.key] }))
                  }}
                  className="flex h-3.5 w-3.5 shrink-0 items-center justify-center text-faint hover:text-ink cursor-pointer"
                >
                  {isOpen ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
                </button>
                <Layers className="h-3 w-3 shrink-0 text-secondary-ink" />
                <span className="min-w-0 flex-1 truncate caps-5 font-semibold">{rNode.name}</span>
                {!rNode.shaped && <span className="shrink-0 font-label text-[8.5px] caps-5 text-warn">Unpainted</span>}
                {onAddPlaceInRegion && <button
                  type="button"
                  title={`New Place inside ${rNode.name}`}
                  onClick={(e) => {
                    e.stopPropagation()
                    onAddPlaceInRegion(rNode.key)
                  }}
                  className="shrink-0 p-0.5 text-faint opacity-0 group-hover/reg:opacity-100 hover:text-accent cursor-pointer"
                >
                  <Plus className="h-3 w-3" />
                </button>}
              </div>
            )}

            {isOpen && (
              <>
                {rNode.children.length > 0 && (
                  <SpatialRegionSubtree
                    nodes={rNode.children}
                    places={places}
                    bindings={bindings}
                    here={here}
                    activeTarget={activeTarget}
                    filterText={filterText}
                    showRegions={showRegions}
                    showPlaces={showPlaces}
                    depth={depth + 1}
                    onPickRegion={onPickRegion}
                    onRegionMenu={onRegionMenu}
                    onPickPlace={onPickPlace}
                    onPlaceMenu={onPlaceMenu}
                    onAddPlaceInRegion={onAddPlaceInRegion}
                  />
                )}
                {showPlaces && pNodes.length > 0 && (
                  <SpatialPlaceSubtree
                    nodes={pNodes}
                    here={here}
                    activeTarget={activeTarget}
                    filterText={filterText}
                    depth={showRegions ? depth + 1 : depth}
                    onPickPlace={onPickPlace}
                    onPlaceMenu={onPlaceMenu}
                  />
                )}
              </>
            )}
          </div>
        )
      })}
    </>
  )
}

function PlacesOnMap({
  world,
  held,
  source, uses,
  data,
  initialTarget = null,
  initialStampNpc = null,
  onConsumeStamp,
  inside, onMap, creation,
  onStart,
  flushRef,
  workKey
}: {
  world: string
  /** The map, held a chunk at a time. */
  held: HeldMap
  /** How the world uses the map, with only its outline. */
  source: WorldMapUse
  uses: WorldMapUse[]
  data: PlaceData
  initialTarget?: AtlasTarget | null
  initialStampNpc?: WorldNpc | null
  onConsumeStamp?: () => void
  inside: string | null
  onMap: (map: string, inside: string | null, target: AtlasTarget | null) => void
  creation?: AtlasCreation
  onStart?: (place: string) => void
  flushRef?: MutableRefObject<(() => Promise<void>) | null>
  /** Names its unsaved changes for its host, which asks about them before showing something else (`leaveKey`). */
  workKey?: string
}) {
  const terrain = useTerrainSource()
  const { places: records, here } = data
  const regions = useRegionRecords(world, 'template')
  const saved = useHeldDraft(source, held, MAP_USE_LENS, (use, edit) => engine('worlds.saveMapParts', { id: world, use, edit }))
  const { draft, latest, flush: flushDraft } = saved
  const leaveMap = useUnsavedMap(saved, { name: draft.instance.name, partOf: [{ kind: 'world', id: world }, { kind: 'world_map', id: `${world}/${source.map}` }] }, workKey)
  useEffect(() => {
    if (!flushRef) return
    flushRef.current = flushDraft
    return () => {
      if (flushRef.current === flushDraft) flushRef.current = null
    }
  }, [flushRef, flushDraft])
  const mapDraft = draft.instance
  const viewPlace = `world.${world}.${mapDraft.id}`
  // The space worked on opens on the Place asked for.
  const [opening] = useState<MapSpot | null>(() => {
    const key = initialTarget?.kind === 'place' ? initialTarget.key : ''
    const entry = source.entrances?.[key]
    const object = entry && mapObjects(source.instance.layers).find(o => o.id === entry.object)
    return object && mapLayerHolding(source.instance.layers, object.id) ? objectSpot(source.instance, object) : null
  })
  const cellLossesOf = async (change: CellChange) =>
    cellLosses([{ world, worldName: 'This world', cellRegions: draft.cellRegions, regionName: (key) => placeName(regions, key) }], change)
  // Everything World Studio shares with Map Studio; here it edits the world's own copy of the map, with how the world uses it.
  const studio = useStudioMap<WorldMapUse>({
    saved,
    held,
    lens: MAP_USE_LENS,
    place: viewPlace,
    opening,
    target: { kind: 'world', world, map: draft.map },
    // Its map layers grow to hold what a change put, or stood, past their edge.
    grown: worldMapGrown,
    // Regions follow the cells they were on.
    follow: regionsStep
  })
  const { space, spaceId, latestSpace, inSpace, begin, live, change, commit, history: edits } = studio
  const changeSpace = (edit: (s: MapSpace) => MapSpace) => change((u) => inSpace(u, edit))
  const commitSpace = (edit: (s: MapSpace) => MapSpace, label?: string) => commit((u) => inSpace(u, edit), label)
  /** This map as held now (chunks read since it was last edited in it), for what draws over it and for its tools. */
  const liveInstance = () => latest().instance
  /** A change to the map; one made from the map as the draft has it now (a function) is made again if it reaches parts not loaded yet. */
  const changeMap = (update: MapData | ((map: MapData) => MapData)) =>
    typeof update === 'function' ? change((u) => ({ ...u, instance: update(u.instance) })) : change({ ...draft, instance: update })
  const allUses = useMemo(() => uses.map(u => u.map === draft.map ? draft : u), [uses, draft])
  const bindings = Object.assign({}, ...allUses.map(u => u.entrances)) as Record<string, PlaceEntrance>
  const boundPlaces = useMemo(() => new Set(Object.keys(bindings)), [bindings])
  const sourceFor = (key: string) => allUses.find(u => u.entrances?.[key])
  const saveAtlasChange = (next: WorldMapUse, create?: AtlasCreationRecord, label = 'Edit') =>
    studio.saveStep(
      next,
      async (value, edit) => {
        const { use, versions } = await engine('worlds.saveMapParts', { id: world, use: value, edit, create })
        return { value: use, versions }
      },
      label
    )
  const goMap = (id: string, parent: string | null, target: AtlasTarget | null = null) => leaveMap(() => onMap(id, parent, target))
  const owners = useMemo(() => draft.cellRegions ?? {}, [draft.cellRegions])
  const painted = useMemo(() => new Set(Object.values(owners)), [owners])
  const places = usePlacesWithRegions(world, records, 'template')

  // Collapsible & Resizable Left Atlas Outliner
  const [treeOpen, setTreeOpen] = useViewPlace<boolean>('worldAtlasTreeOpen', false)
  const [catalogOpen, setCatalogOpen] = useViewPlace<boolean>('worldAtlasCatalogOpen', false)
  const [toolSlateReopen, setToolSlateReopen] = useState(0)
  const [outlinerFilter, setOutlinerFilter] = useState<OutlinerFilter>('all')
  const [filterQuery, setFilterQuery] = useState('')
  const [sectionClosed, setSectionClosed] = useState<Record<string, boolean>>({ groups: true })
  const toggleSection = (key: string) => setSectionClosed((prev) => ({ ...prev, [key]: !prev[key] }))

  // Isolated per-world CanvasEditor store (powers CanvasLayerList visibility & locks)
  const canvasStore = useMemo(
    () =>
      createCanvasStore({
        editorId: `world-atlas.${world}`,
        initialLayers: [
          { id: 'tokens', label: 'Tokens', visible: true, locked: false, opacity: 1, order: 7, color: 'var(--color-ok)' },
          { id: 'spawners', label: 'Spawners', visible: true, locked: false, opacity: 1, order: 6, color: 'var(--color-alert)' },
          { id: 'triggers', label: 'Triggers', visible: true, locked: false, opacity: 1, order: 5, color: 'var(--color-accent)' },
          { id: 'props', label: 'Props', visible: true, locked: false, opacity: 1, order: 4, color: 'var(--color-secondary-ink)' },
          { id: 'places', label: 'Places', visible: true, locked: false, opacity: 1, order: 2, color: 'var(--color-accent-soft)' },
          { id: 'regions', label: 'Regions', visible: true, locked: false, opacity: 1, order: 1, color: 'var(--color-tint-purple)' }
        ] satisfies CanvasLayerState[]
      }),
    [world]
  )
  const canvasLayers = useStore(canvasStore, (s) => s.layers)

  const layerStateById = useMemo(() => {
    const map: Record<string, CanvasLayerState> = {}
    for (const l of canvasLayers) map[l.id] = l
    return map
  }, [canvasLayers])

  const layerVis = {
    regions: layerStateById.regions?.visible ?? true,
    places: layerStateById.places?.visible ?? true,
    tokens: layerStateById.tokens?.visible ?? true,
    triggers: layerStateById.triggers?.visible ?? true,
    spawners: layerStateById.spawners?.visible ?? true,
    props: layerStateById.props?.visible ?? true
  }
  const layerLocked = {
    regions: layerStateById.regions?.locked ?? false,
    places: layerStateById.places?.locked ?? false,
    tokens: layerStateById.tokens?.locked ?? false,
    triggers: layerStateById.triggers?.locked ?? false,
    spawners: layerStateById.spawners?.locked ?? false,
    props: layerStateById.props?.locked ?? false
  }

  // Selection & Click-Through Navigation History
  const [history, setHistory] = useState<AtlasTarget[]>(() => (initialTarget ? [initialTarget] : []))
  const [historyIdx, setHistoryIdx] = useState<number>(() => (initialTarget ? 0 : -1))
  const activeTarget = historyIdx >= 0 && historyIdx < history.length ? history[historyIdx] : null

  const selected = activeTarget?.kind === 'place' ? activeTarget.key : null
  const selectedRegion = activeTarget?.kind === 'region' ? activeTarget.key : null

  const [selectedTriggerId, setSelectedTriggerId] = useState<string | null>(null)
  const [selectedSpawnerId, setSelectedSpawnerId] = useState<string | null>(null)
  const [selectedObjectId, setSelectedObjectId] = useState<string | null>(null)
  const [selectedCharacterSheet, setSelectedCharacterSheet] = useState<string | null>(null)
  const panTo = (at: Point) => {
    if (spaceId) studio.lookAt({ layer: spaceId, at })
  }

  useEffect(() => {
    if (!initialTarget) return
    setHistory([initialTarget])
    setHistoryIdx(0)
  }, [initialTarget?.kind, initialTarget?.key])

  // Inspector Slate visibility

  // Creation & Drawing States
  const [addObjectAt, setAddObjectAt] = useState<Point | null>(null)
  const [addSpawnerAt, setAddSpawnerAt] = useState<Point | null>(null)

  const player = useWorldPlayer(world)
  const [wire, setWire] = useState<Wire | null>(null)
  const [gatingOpen, setGatingOpen] = useState(false)
  const stampQueueRef = useRef<Promise<void>>(Promise.resolve())

  const executeStamp = async (at: Point, brush: StampBrush, spotLayer: string, placeKey: string | null): Promise<{ npcIds: string[]; actorCount: number; label: string }> => {
    const spot = { layer: spotLayer, at }
    if (brush.source === 'world-npc') {
      const res = await engine('npcs.stamp', {
        world,
        target: brush.id,
        source: 'world-npc',
        count: brush.count,
        faction: brush.faction,
        disposition: brush.disposition,
        map: source.map,
        at: spot,
        place: placeKey
      })
      return { npcIds: res.npcIds, actorCount: res.actorIds.length, label: brush.name }
    }
    const { entry } = await engine('dnd.get', { kind: 'monster', id: brush.id })
    const sheetInput = monsterToSheetInput({
      monster: entry,
      customName: entry.name,
      factionId: brush.faction
    })
    const tempTpl = await engine('npcs.save', {
      world,
      npc: {
        title: sheetInput.title,
        fields: sheetInput.fields,
        values: sheetInput.values,
        dnd: sheetInput.dnd,
        faction: sheetInput.faction,
        disposition: brush.disposition,
        archetype: true
      }
    })
    try {
      const res = await engine('npcs.stamp', {
        world,
        target: tempTpl.id,
        source: 'world-npc',
        count: brush.count,
        name: entry.name,
        faction: brush.faction,
        disposition: brush.disposition,
        map: source.map,
        at: spot,
        place: placeKey
      })
      return { npcIds: res.npcIds, actorCount: res.actorIds.length, label: entry.name }
    } finally {
      await engine('npcs.delete', { world, id: tempTpl.id })
    }
  }

  const stampAtPoint = (at: Point, brush: StampBrush): Promise<void> => {
    if (!spaceId) return Promise.reject(new Error(`${showName(mapDraft.name)} has no map layer to stamp on.`))
    const spotLayer = spaceId
    const placeKey = inside
    const snapshotBrush = { ...brush }
    const job = stampQueueRef.current.then(async () => {
      try {
        const first = await executeStamp(at, snapshotBrush, spotLayer, placeKey)
        let activeNpcIds = first.npcIds
        toast.success(
          'Stamped on Map',
          `${first.label} ×${first.actorCount}${placeKey ? ` at ${placeName(places, placeKey)}` : ` (${at.x}, ${at.y})`}`
        )
        saved.change((u) => ({ ...u, instance: grownToPoint(u.instance, spotLayer, at) }))
        studio.record({
          label: `Stamp ${first.label}`,
          undo: async () => {
            try {
              for (const npcId of activeNpcIds) await engine('npcs.delete', { world, id: npcId, saveOnly: true })
            } catch (err) {
              failed(`Could not undo stamp ${first.label}`)(err)
            }
          },
          execute: async () => {
            try {
              const redone = await executeStamp(at, snapshotBrush, spotLayer, placeKey)
              activeNpcIds = redone.npcIds
            } catch (err) {
              failed(`Could not redo stamp ${first.label}`)(err)
            }
          }
        })
      } catch (err) {
        failed('Could not stamp on map')(err)
      }
    })
    stampQueueRef.current = job
    return job
  }

  const [entranceCanvas, setEntranceCanvas] = useState<EntranceCanvas | null>(null)
  const [passagePick, setPassagePick] = useState<{
    objectId: string
    sourceName: string
    sourceMapId: string
    sourceLayerId: string
    targetMapId: string
    targetLayerId: string
    twoWay: boolean
  } | null>(null)
  useEscapeLayer(Boolean(passagePick), () => setPassagePick(null))
  const gameCatalog = useGameCatalog()
  const canvasZoom = useRef(1)
  const { setZoom } = studio
  const [entranceZoom, setEntranceZoom] = useState<number | null>(null)
  const liveFlags = useLive(() => engine('worlds.flags', { id: world }), 'worlds.changed')
  const flags = liveFlags ?? {}
  const entranceFlags = useMemo(() => liveFlags ?? {}, [liveFlags])
  const org = useMapOrganise()
  const [showVoronoi, setShowVoronoi] = useState(true)
  const libraryObjects: StoredMapObject[] = useLive(() => engine('mapObjects.list'), 'mapObjects.changed') ?? []
  const templateNpcs: WorldNpc[] = useLive(() => engine('npcs.list', { world, layer: 'template' }), 'npcs.changed', [world]) ?? []
  const sheets: CharacterSheet[] = useLibraryData(() => engine('sheets.list'), 'sheets') ?? []
  const { refs: monsters } = useCompendiumList('monster')

  /**
   * A change applied as one undo step: the regions on the cells it replaces go, and come back on undo. It and its undo
   * each change only what differs between the map it was made on (`before`) and the map it makes, so chunks loaded since stay.
   */
  const runCellStep = (label: string, step: UseCellStep, before: WorldMapUse) => {
    const after = step.done(before)
    saved.change(step.done, before)
    studio.record({ label, execute: () => saved.change(step.done, before), undo: () => saved.change(step.undone, after) })
  }
  const applyCellEdit = (edit: MapCellEdit, label: string) => {
    const before = latest()
    runCellStep(label, cellEditStep(before, edit), before)
  }

  const atlasCtx: AtlasToolContext = {
    ...studio.toolHost,
    applyCellEdit,
    lossesOf: cellLossesOf,
    lossNote: WORLD_LOSS_NOTE,
    terrainSource: terrain,
    world,
    inside,
    boundPlaces,
    get map() {
      return latestSpace()
    },
    get use() {
      return latest()
    },
    layerClass: 'z-[25]',
    regions,
    places,
    selectedRegion,
    selectedPlace: selected,
    libraryObjects,
    monsters,
    templateNpcs,
    sheets,
    showVoronoi,
    canPaintRegions: layerVis.regions && !layerLocked.regions,
    canPlaceEntrances: layerVis.places && !layerLocked.places && !layerLocked.props,
    toggleVoronoi: () => setShowVoronoi((v) => !v),
    selectRegion: (key) => selectRegion(key),
    selectPlace: (key) => select(key),
    panTo,
    regionEnabled: (key) => enabled(key),
    startCreateRegion: (parent, onNamed) => startCreateRegion(parent, onNamed),
    applyRegionOwners: (nextOwners, label, pending) => applyRegionOwners(nextOwners, label, pending),
    startCreatePlace: (regionKey, insideKey) => startCreatePlace(regionKey, insideKey),
    placeEntranceObject: (target, placement) => placeObject(target, placedProp(placement)),
    stamp: (brush, at) => {
      stampAtPoint(at, brush).catch(failed('Could not stamp on map'))
    },
    placeProps: (placements, more) => {
      const created = placements.map(placedProp)
      const last = created[created.length - 1]
      if (!last) return []
      const keys = created.map((o) => mapThingKey(PROP_THING, o.id))
      if (!more) begin()
      live((u) => keys.reduce((use, key) => org.claim(use, key), inSpace(u, (s) => changeSpaceLayers(s, (list) => [...list, ...created]))))
      if (!more) {
        navigateTarget(null)
        setSelectedObjectId(last.id)
        org.setSelection([mapThingKey(PROP_THING, last.id)])
      }
      return keys
    },
    placeSpawners: (list, more) => {
      const created = list.map((s) => newCreatureSpawner(s.monster, s.at))
      const last = created[created.length - 1]
      if (!last) return []
      const keys = created.map((s) => mapThingKey(SPAWNER_THING, s.id))
      if (!more) begin()
      live((u) => keys.reduce((use, key) => org.claim(use, key), inSpace(u, (s) => ({ ...s, spawners: [...(s.spawners ?? []), ...created] }))))
      if (!more) {
        navigateTarget(null)
        setSelectedSpawnerId(last.id)
        org.setSelection([mapThingKey(SPAWNER_THING, last.id)])
      }
      return keys
    },
    removeThings: (keys, more) => {
      const gone = keys.filter((k) => !fixedThing(k))
      if (!more) begin('Delete')
      if (!gone.length) return
      live((u) => gone.reduce((next, key) => forgetMapThing(next, key), inSpace(u, (s) => removeThings(s, gone))))
      setSelectedObjectId(null)
      setSelectedSpawnerId(null)
      setSelectedTriggerId(null)
    },
    addCustomProp: () =>
      void pickObjectLayer(mapCenter(latestSpace()))
        .then((made) => {
          if (!made) return
          commit((u) => org.claim(inSpace(u, (s) => changeSpaceLayers(s, (list) => [...list, made])), mapThingKey(PROP_THING, made.id)), 'Add prop')
          setSelectedObjectId(made.id)
          org.setSelection([mapThingKey(PROP_THING, made.id)])
        })
        .catch(failed('Could not add the custom prop')),
    askObjectAt: setAddObjectAt,
    askSpawnerAt: setAddSpawnerAt,
    addTrigger: (shape) => {
      const trigger = newTrigger(shape, { name: 'Trigger Zone', fires: 'enter' })
      commit((u) => org.claim(inSpace(u, (s) => ({ ...s, triggers: [...(s.triggers ?? []), trigger] })), mapThingKey(TRIGGER_THING, trigger.id)), 'Add trigger')
      navigateTarget(null)
      setSelectedTriggerId(trigger.id)
      org.setSelection([mapThingKey(TRIGGER_THING, trigger.id)])
    },
    pickTrigger: (id) => {
      if (layerLocked.triggers || !layerVis.triggers) return
      navigateTarget(null)
      setSelectedTriggerId(id)
      org.setSelection([mapThingKey(TRIGGER_THING, id)])
    },
    openWire: (from, to) => startWire(from, to),
    placeCharacterSheet: (sheetId, at) => people.placeSheetAt(sheetId, at),
    stationCharacter: (at) => people.putHere(at).onSelect?.(),
    pickTool: (id, opts) => tools.selectTool(id, opts),
    isActive: (id) => tools.activeToolId === id,
    trim: {
      ...studio.trimHost,
      fixed: async () => {
        const { space: layer } = latestSpace()
        const parties = await engine('saves.partyMarks', { world, map: draft.map, layer })
        return [...doorMarks(allUses, draft.map, layer, (key) => placeName(places, key)), ...parties]
      },
      standing: () => people.tokens.map((t) => ({ name: t.visitor.name, at: t.at })),
      cut: (area) => {
        const before = latest()
        runCellStep('Trim map', trimStep(before, latestSpace().space, area), before)
      }
    },
    generate: studio.generateHost,
    done: () => tools.disarm(),
    letGo: () => {
      swallowNextContextMenu()
      letGoOnCanvas()
    }
  }
  const tools = useCanvasToolController<AtlasToolContext, AnyMapTool>(WORLD_STUDIO_TOOLS, atlasCtx, {
    keysEnabled: true,
    keyAgainLeaves: true,
    place: viewPlace,
    onPick: () => {
      entranceCanvas?.close()
    }
  })
  studio.bindTilesetListener((ts) => tools.updateOptions((tool, opts) => tool.tilesetPicked(ts, opts)))
  const activeTool = tools.activeTool
  const activeToolProps = activeTool ? tools.propsOf(activeTool) : null
  const regionsShown = showVoronoi && layerVis.regions
  const cellLook = activeTool?.cellLook ?? 'clear'
  const stampHeld = activeTool && activeToolProps ? activeTool.stampPlacement(activeToolProps.opts) : null
  const [catalogCat, setCatalogCat] = useState<string | null>(null)
  const catalogSections = mergeToolPalettes(tools.tools.flatMap((tool) => tool.palette(tools.propsOf(tool)) ?? []))
  const shownCatalog = catalogSections.find((s) => s.category.id === catalogCat) ?? catalogSections[0] ?? null

  /** Hands a stamp brush to the tool that stamps, arming it or only remembering it. */
  const takeBrush = (brush: StampBrush, arm: boolean) => {
    for (const tool of tools.tools) {
      const patch = tool.takeBrush(brush)
      if (!patch) continue
      if (arm) tools.selectTool(tool.id, patch)
      else tools.setOptionsOf(tool, patch)
      return
    }
  }
  const currentBrush = tools.tools.map((t) => t.brushOf(tools.optionsOf(t))).find(Boolean) ?? null

  useEffect(() => {
    if (!initialStampNpc) return
    takeBrush(
      {
        source: 'world-npc',
        id: initialStampNpc.id,
        name: showName(initialStampNpc.title),
        count: 1,
        faction: initialStampNpc.faction,
        disposition: initialStampNpc.disposition ?? 'neutral'
      },
      true
    )
    onConsumeStamp?.()
  }, [initialStampNpc, tools.tools])

  const enabled = (key: string) => layerOn(draft, mapThingKey(REGION_THING, key), flags)
  const visibleOwners = useMemo(() => Object.fromEntries(Object.entries(owners).filter(([, key]) => enabled(key))),
    [owners, draft.layerOf, draft.layers, flags])
  const regionAt = (point: Point) => spaceId && resolveRegionAt({ layer: spaceId, at: point }, { ...draft, cellRegions: visibleOwners }, regions, undefined, null, wholeMap(liveInstance()))


  const clearOtherSelections = () => {
    setSelectedTriggerId(null)
    setSelectedSpawnerId(null)
    setSelectedObjectId(null)
    setSelectedCharacterSheet(null)
  }

  const navigateTarget = (next: AtlasTarget | null) => {
    clearOtherSelections()
    if (!next) {
      setHistoryIdx(-1)
      return
    }
    if (next.kind === 'place') {
      const owner = sourceFor(next.key)
      const parent = parentOf(places, next.key)
      if (owner && (owner.map !== draft.map || parent !== inside)) {
        goMap(owner.map, parent, next)
        return
      }
      if (owner) {
        const object = mapObjects(owner.instance.layers).find(o => o.id === owner.entrances?.[next.key]?.object)
        if (object && mapLayerHolding(owner.instance.layers, object.id)) studio.lookAt(objectSpot(owner.instance, object))
      }
    }
    if (activeTarget && activeTarget.kind === next.kind && activeTarget.key === next.key) return
    const sliced = history.slice(0, historyIdx + 1)
    setHistory([...sliced, next])
    setHistoryIdx(sliced.length)
  }

  const select = (key: string | null) => navigateTarget(key ? { kind: 'place', key } : null)
  const selectRegion = (key: string | null) => navigateTarget(key ? { kind: 'region', key } : null)

  const canBack = historyIdx > 0
  const canForward = historyIdx >= 0 && historyIdx < history.length - 1
  const goBack = canBack ? () => { clearOtherSelections(); setHistoryIdx((i) => i - 1) } : null
  const goForward = canForward ? () => { clearOtherSelections(); setHistoryIdx((i) => i + 1) } : null

  const open = Boolean(selected && places[selected])
  const regionOpen = Boolean(selectedRegion && regions[selectedRegion])

  useEscapeLayer(
    open || regionOpen ||
      tools.busy ||
      Boolean(selectedTriggerId) ||
      Boolean(selectedSpawnerId) ||
      Boolean(selectedObjectId) ||
      Boolean(selectedCharacterSheet),
    () => {
      if (entranceCanvas) return entranceCanvas.close()
      if (tools.busy) {
        tools.disarm()
        return
      }
      navigateTarget(null)
    }
  )

  const setLayerGating = (layerId: string, gating: ConditionGating | null) => {
    const next = { ...(draft.layerGating ?? {}) }
    if (!gating || (!gating.needsFlag && !gating.hiddenIfFlag)) delete next[layerId]
    else next[layerId] = gating
    change({ ...draft, layerGating: next })
  }


  useEffect(() => {
    if (!creation?.region) return
    const { key, name, parent = '' } = creation.region
    setShowVoronoi(true)
    tools.selectTool('region', { region: key, pending: { key, name, parent }, mode: 'claim' })
  }, [creation?.region?.key])

  const applyRegionOwners = async (nextOwners: Record<string, string>, label: string, pending?: PendingRegion | null) => {
    if (layerLocked.regions || !layerVis.regions) throw new Error('Show and unlock the Regions layer first.')
    if (pending) {
      if (!Object.values(nextOwners).includes(pending.key)) throw new Error('Paint at least one cell to create a Region.')
      if (regions[pending.key]) throw new Error('This Region ID is already in use.')
      const next = org.claim(latest(), mapThingKey(REGION_THING, pending.key))
      if (!layerOn(next, mapThingKey(REGION_THING, pending.key), flags)) throw new Error('Select an active map layer first.')
      await saveAtlasChange(
        { ...next, cellRegions: nextOwners },
        { type: REGION_TYPE_KEY, key: pending.key, name: pending.name, parent: pending.parent },
        label
      )
      setShowVoronoi(true)
      if (creation?.region?.key === pending.key) creation.onCreated(pending.key)
      selectRegion(pending.key)
      return
    }
    setShowVoronoi(true)
    studio.commit((u) => ({ ...u, cellRegions: nextOwners }), label)
  }

  const editTerritory = (key: string) => {
    if (!layerVis.regions || layerLocked.regions || !enabled(key)) {
      toast.info('Region unavailable', 'Show and unlock the Region layer before editing.')
      return
    }
    setShowVoronoi(true)
    tools.selectTool('region', { region: key, pending: null })
  }

  const startCreateRegion = (parent = '', onNamed?: (pending: PendingRegion) => void) => {
    if (!layerVis.regions || layerLocked.regions) {
      toast.info('Region unavailable', 'Show and unlock the Region layer before editing.')
      return
    }
    askText('New Region', 'Region name', '', async (raw) => {
      const name = raw.trim()
      const key = recordKey(name)
      if (!name || !key) return
      if (regions[key]) {
        toast.info('Region already exists', 'Select Edit territory on the existing Region or use another name.')
        return
      }
      if (!layerOn(org.claim(latest(), mapThingKey(REGION_THING, key)), mapThingKey(REGION_THING, key), flags)) {
        toast.info('Region unavailable', 'Select an active map layer first.')
        return
      }
      const pending: PendingRegion = { key, name, parent }
      setShowVoronoi(true)
      if (onNamed) onNamed(pending)
      else tools.selectTool('region', { region: key, pending, mode: 'claim' })
    })
  }

  useEffect(() => {
    if (!creation?.place) return
    tools.selectTool('place', {
      targetMode: 'new',
      placeKey: creation.place.key,
      placeName: creation.place.name,
      parent: inside
    })
  }, [creation?.place?.key])

  const canPlace = layerVis.places && !layerLocked.places && !layerLocked.props
  const startCreatePlace = (_regionKey = '', insideKey: string | null = null) => {
    if (insideKey && insideKey !== inside) {
      const doors = bindings[insideKey]?.doors ?? []
      if (doors.length === 1) goMap(doors[0].destination, insideKey)
      else {
        select(insideKey)
        toast.info('Choose an interior', 'Open the destination of an entrance before placing a child.')
      }
      return
    }
    if (!canPlace) {
      toast.info('Place unavailable', 'Show Places and unlock Places and Props.')
      return
    }
    tools.selectTool('place', { targetMode: 'new', placeKey: null, placeName: '', parent: inside })
  }
  const placeObject = async (pending: PlaceEntranceTarget, object: ObjectLayerData, gating?: ConditionGating) => {
    if (!canPlace) throw new Error('Unlock Places and Props first.')
    const { key, name, parent, existing } = pending
    if (bindings[key]) throw new Error('This Place already has a map object.')
    const cur = latest()
    const next = org.claim(
      {
        ...cur,
        instance: spaceId ? changeMapSpace(cur.instance, spaceId, (s) => changeSpaceLayers(s, (list) => [...list, object])) : cur.instance,
        propGating: gating ? { ...cur.propGating, [object.id]: gating } : cur.propGating,
        entrances: {
          ...cur.entrances,
          [key]: { object: object.id, collision: object.collision ?? '', doors: [] }
        }
      },
      mapThingKey(PLACE_THING, key)
    )
    await saveAtlasChange(next, existing ? undefined : { type: PLACE_TYPE_KEY, key, name, parent }, `Place ${name}`)
    select(key)
    if (creation?.place?.key === key) creation.onCreated(key)
  }
  const makeObjectAPlace = (object: ObjectLayerData) => {
    if (!canPlace) {
      toast.info('Unlock Places and Props first.')
      return
    }
    askText('Make this a Place', 'Place name', object.name || 'New Place', async (raw) => {
      const name = raw.trim()
      const key = recordKey(name)
      if (!key || Object.hasOwn(records, key)) {
        toast.info('Choose a unique Place name')
        return
      }
      const next = org.claim(
        {
          ...draft,
          entrances: {
            ...draft.entrances,
            [key]: { object: object.id, collision: object.collision ?? '', doors: [] }
          }
        },
        mapThingKey(PLACE_THING, key)
      )
      await saveAtlasChange(next, { type: PLACE_TYPE_KEY, key, name, parent: inside })
      setSelectedObjectId(null)
      select(key)
    })
  }
  const inspectPhysicalObject = (objectId: string) => {
    navigateTarget(null)
    setSelectedObjectId(objectId)
  }
  const saveDoors = async (key: string, entry: PlaceEntrance | null) => {
    if (!canPlace) throw new Error('Unlock Places and Props first.')
    const entrances = { ...draft.entrances }
    if (entry) entrances[key] = entry
    else delete entrances[key]
    const next = { ...draft, entrances }
    await saveAtlasChange(entry && !draft.entrances?.[key] ? org.claim(next, mapThingKey(PLACE_THING, key)) : next)
  }
  const doorsFor = (object: ObjectLayerData, fromPlace = false) => (
    <PlaceDoors
      key={object.id}
      world={world}
      map={mapDraft}
      use={draft}
      uses={allUses}
      heldOf={heldOf}
      object={object}
      places={places}
      inside={inside}
      locked={!canPlace}
      flags={entranceFlags}
      showCanvas={setEntranceCanvas}
      onChangeObject={handleUpdateObject}
      onInspectPlace={fromPlace ? undefined : (pk) => { setSelectedObjectId(null); select(pk) }}
      onInspectObject={fromPlace ? inspectPhysicalObject : undefined}
      onMakePlace={boundByObject.has(object.id) ? undefined : () => makeObjectAPlace(object)}
      openMap={(id, key) => goMap(id, key)}
      change={saveDoors}
    />
  )
  const startPassagePick = (object: ObjectLayerData) => {
    const existing = (object.comps ?? []).find((c) => c.type === PassagePiece.type)
    const srcLayer = mapLayerHolding(mapDraft.layers, object.id)?.id ?? spaceId ?? ''
    const initMapId =
      existing?.mode === 'map' && typeof existing.map === 'string' && allUses.some((u) => u.map === existing.map)
        ? existing.map
        : draft.map
    const initUse = initMapId === draft.map ? { ...draft, instance: mapDraft } : allUses.find((u) => u.map === initMapId)
    const initSpaces = initUse ? mapSpaces(initUse.instance) : []
    const initLayerId =
      typeof existing?.layer === 'string' && initSpaces.some((s) => s.id === existing.layer)
        ? existing.layer
        : (initMapId === draft.map ? (initSpaces.find((s) => s.id !== srcLayer)?.id ?? srcLayer) : (initSpaces[0]?.id ?? ''))
    setPassagePick({
      objectId: object.id,
      sourceName: object.name,
      sourceMapId: draft.map,
      sourceLayerId: srcLayer,
      targetMapId: initMapId,
      targetLayerId: initLayerId,
      twoWay: true
    })
  }

  const commitPassagePick = (arrival: Point | null) => {
    if (!passagePick) return
    const src = mapObjects(mapDraft.layers).find((o) => o.id === passagePick.objectId)
    if (!src) return setPassagePick(null)
    const sameMap = passagePick.targetMapId === passagePick.sourceMapId
    const targetUse = sameMap ? { ...draft, instance: mapDraft } : allUses.find((u) => u.map === passagePick.targetMapId)
    const targetSpace = targetUse ? mapSpaces(targetUse.instance).find((s) => s.id === passagePick.targetLayerId) : undefined
    const targetTitle = sameMap ? (targetSpace?.name ?? 'Floor') : (targetUse?.instance.name ?? passagePick.targetMapId)
    const prev = (src.comps ?? []).find((c) => c.type === PassagePiece.type)
    const nextDef = {
      ...(prev ?? { type: PassagePiece.type }),
      type: PassagePiece.type,
      mode: sameMap ? 'layer' : 'map',
      map: sameMap ? '' : passagePick.targetMapId,
      layer: passagePick.targetLayerId,
      place: '',
      world: '',
      arrivalX: arrival ? Math.round(arrival.x) : -1,
      arrivalY: arrival ? Math.round(arrival.y) : -1,
      label: prev?.label ? String(prev.label) : `Go to ${targetTitle}`
    }
    const nextComps = prev
      ? (src.comps ?? []).map((c) => (c === prev ? nextDef : c))
      : [...(src.comps ?? []), nextDef]
    const updatedSrc: ObjectLayerData = { ...src, comps: nextComps }
    if (sameMap && arrival && passagePick.twoWay && passagePick.targetLayerId !== passagePick.sourceLayerId) {
      changeMap((m) => {
        const withSrc = { ...m, layers: changeLayer(m.layers, updatedSrc.id, () => updatedSrc) }
        return withReturnPassageObject(withSrc, updatedSrc, passagePick.targetLayerId, arrival, passagePick.sourceLayerId)
      })
      toast.info('2-way passage linked', `Linked ${src.name} ⇄ ${targetTitle}.`)
    } else {
      handleUpdateObject(updatedSrc)
      toast.info('Passage linked', `Linked ${src.name} → ${targetTitle}.`)
    }
    setPassagePick(null)
  }

  const passageFor = (object: ObjectLayerData, fromPlace = false) => {
    const pk = boundByObject.get(object.id)
    const entry = pk ? draft.entrances?.[pk] : undefined
    const firstDoor = entry?.doors[0]
    return (
      <PassageEditor
        key={object.id}
        object={object}
        map={mapDraft}
        held={held}
        world={world}
        uses={allUses}
        places={places}
        flags={entranceFlags}
        onStartCanvasPick={() => startPassagePick(object)}
        onMakePlace={pk ? undefined : () => makeObjectAPlace(object)}
        placeDoors={doorsFor(object, fromPlace)}
        boundPlace={
          pk
            ? {
                key: pk,
                name: placeName(places, pk),
                doorCount: entry?.doors.length ?? 0,
                firstMapId: firstDoor?.destination,
                firstLayerId: firstDoor?.destinationLayer,
                onOpenMap: firstDoor ? () => goMap(firstDoor.destination, pk) : undefined
              }
            : undefined
        }
        onChange={handleUpdateObject}
      />
    )
  }
  const entranceEditor = () => {
    if (!selected) return null
    const entry = bindings[selected]
    const object = entry && mapObjects(mapDraft.layers).find(o => o.id === entry.object)
    if (object) return passageFor(object, true)
    const parent = parentOf(places, selected)
    return <div className="flex flex-col gap-2 text-sm">
      <span className="text-warn">{entry ? 'Missing Place object' : 'No map object placed'}</span>
      {parent && !bindings[parent] && <span className="text-warn">Parent has no entrance</span>}
      <Button size="sm" disabled={!canPlace || parent !== inside}
        onClick={() => tools.selectTool('place', { targetMode: 'existing', placeKey: selected, placeName: placeName(places, selected), parent })}>
        Place object
      </Button>
    </div>
  }

  // Object & Spawner & Trigger Handlers
  const selectedTrigger = (space?.triggers ?? []).find((t) => t.id === selectedTriggerId) ?? null
  const selectedSpawner = (space?.spawners ?? []).find((s) => s.id === selectedSpawnerId) ?? null
  const selectedObject = mapObjects(mapDraft.layers).find((o) => o.id === selectedObjectId) ?? null

  const relevantFlags = useMemo(() => {
    const set = new Set<string>()
    for (const g of Object.values(draft.layerGating ?? {})) {
      if (g.needsFlag) set.add(g.needsFlag)
      if (g.hiddenIfFlag) set.add(g.hiddenIfFlag)
    }
    for (const g of Object.values(draft.propGating ?? {})) {
      if (g.needsFlag) set.add(g.needsFlag)
      if (g.hiddenIfFlag) set.add(g.hiddenIfFlag)
    }
    for (const f of layerFlags(draft)) set.add(f)
    for (const t of thingsInSpaces(mapDraft, 'triggers')) {
      for (const f of triggerFlagsIn(t)) set.add(f)
    }
    return [...set]
  }, [draft.layerGating, draft.propGating, mapDraft.layers, draft.layers])

  const boundByObject = new Map(Object.entries(draft.entrances ?? {}).map(([key, e]) => [e.object, key]))
  const lockedObject = (id: string) => layerLocked.props || (boundByObject.has(id) && layerLocked.places)
  const displayMap = useMemo(() => {
    const contextual = placeContext(draft, records, inside, flags)
    if (layerVis.places && layerVis.props) return contextual
    let layers = contextual.layers
    for (const o of mapObjects(layers)) {
      if (!(boundByObject.has(o.id) ? layerVis.places : layerVis.props)) layers = changeLayer(layers, o.id, () => null)
    }
    return { ...contextual, layers }
  }, [draft, records, inside, layerVis.places, layerVis.props, flags])
  /** The space on the canvas, as the Place in view shows it. */
  const shownCanvas = useMemo(() => (spaceId ? mapSpace(displayMap, spaceId) : null), [displayMap, spaceId])
  // The maps inside places entered from here, drawn over their entrances when zoomed in.
  const outlines = useWorldMapOutlines(world)
  const otherHeld = useHeldWorldMaps(world, outlines?.outlines ?? NO_OUTLINES)
  const passagePickUse = useMemo(
    () =>
      passagePick
        ? passagePick.targetMapId === draft.map
          ? { ...draft, instance: mapDraft }
          : allUses.find((u) => u.map === passagePick.targetMapId) ?? null
        : null,
    [passagePick, draft, mapDraft, allUses]
  )
  const passagePreview = useMemo(() => {
    if (!passagePick || !passagePickUse || !gameCatalog) return null
    const targetHeld = passagePick.targetMapId === draft.map ? held : otherHeld(passagePick.targetMapId)
    if (!targetHeld || !mapSpaces(passagePickUse.instance).some((s) => s.id === passagePick.targetLayerId)) return null
    return new PointPreview(mapSpace(passagePickUse.instance, passagePick.targetLayerId), targetHeld, gameCatalog)
  }, [passagePick, passagePickUse, gameCatalog, draft.map, held, otherHeld])
  const passageCanvas = useMemo<EntranceCanvas | null>(() => {
    if (!passagePick || !passagePickUse || !passagePreview) return null
    return {
      preview: passagePreview,
      spaces: {
        map: passagePickUse.instance,
        pick: (layer) => setPassagePick((cur) => (cur ? { ...cur, targetLayerId: layer.id } : null))
      },
      change: (pt) => {
        if (!passagePreview.valid(pt)) {
          toast.info('Blocked ground', 'Click an open walkable spot to place the arrival pin.')
          return
        }
        commitPassagePick(pt)
      },
      close: () => setPassagePick(null)
    }
  }, [passagePick, passagePickUse, passagePreview])
  const activeEntranceCanvas = passageCanvas ?? entranceCanvas
  const entrancePlace = activeEntranceCanvas ? `world.${world}.${activeEntranceCanvas.preview.map.id}.door.${activeEntranceCanvas.preview.map.space}` : ''
  /** Each of the world's maps held a chunk at a time: this one as it is edited, the others as stored. */
  const heldOf = (id: string) => (id === draft.map ? held : otherHeld(id))
  const insideList = useMemo(
    () => placeInsides(draft.entrances ?? {}, displayMap.layers, outlines?.outlines ?? []),
    [draft.entrances, displayMap.layers, outlines]
  )
  const goInside = (within: PlaceInside) => goMap(within.door.destination, within.place)
  const insides: MapInsides = { world, list: insideList }
  const handleUpdateObject = (next: ObjectLayerData) => {
    if (lockedObject(next.id)) return
    changeMap((m) => ({ ...m, layers: changeLayer(m.layers, next.id, () => next) }))
  }

  const handleDeleteObject = (id: string) => {
    if (lockedObject(id)) return
    if (boundByObject.has(id)) return toast.info('Unbind the Place before deleting its object')
    if (selectedObjectId === id) setSelectedObjectId(null)
    begin('Delete')
    live((u) => forgetMapThing({ ...u, instance: { ...u.instance, layers: changeLayer(u.instance.layers, id, () => null) } }, mapThingKey(PROP_THING, id)))
  }

  const duplicateObject = (o: ObjectLayerData) => {
    const clone: ObjectLayerData = {
      ...structuredClone(o),
      id: crypto.randomUUID(),
      name: `${o.name || 'Object'} (Copy)`,
      offset: { x: o.offset.x + 32, y: o.offset.y + 32 }
    }
    change((u) => org.claim(inSpace(u, (s) => changeSpaceLayers(s, (list) => [...list, clone])), mapThingKey(PROP_THING, clone.id)))
    setSelectedObjectId(clone.id)
  }

  const collisionTypes = useCollisionTypes()
  /** What World Studio does to a placed prop: its panel and its right-click menu both use these. */
  const propOps = (o: ObjectLayerData): PlacedPropOps => ({
    onChange: handleUpdateObject,
    onDuplicate: boundByObject.has(o.id) ? undefined : () => duplicateObject(o),
    onBringToFront: () => changeMap((m) => ({ ...m, layers: moveLayer(m.layers, o.id, m.layers.length - 1) })),
    onSendToBack: () => changeMap((m) => ({ ...m, layers: moveLayer(m.layers, o.id, 0) })),
    onDelete: () => confirmDelete(`Delete ${o.name}?`, 'This removes it from the map.', async () => handleDeleteObject(o.id)),
    collisionElsewhere: boundByObject.has(o.id)
  })
  /** Props that stay put: locked, or the object a Place is bound to. */
  const fixedThing = (key: string) => {
    const { id } = mapThingOf(key)
    return key === mapThingKey(PROP_THING, id) && (lockedObject(id) || boundByObject.has(id))
  }
  const moveGroup = (keys: string[], by: Point, done: boolean | 'cancel') => studio.moveGroup(keys.filter((k) => !fixedThing(k)), by, done)
  const removeGroup = (keys: string[]) => {
    const gone = keys.filter((k) => !fixedThing(k))
    if (!gone.length) return
    confirmDelete(`Delete ${gone.length}?`, 'This removes them from the map.', async () => {
      begin('Delete')
      live((u) => gone.reduce((next, key) => forgetMapThing(next, key), inSpace(u, (s) => removeThings(s, gone))))
      org.setSelection([])
      setSelectedObjectId(null)
    })
  }

  const handleUpdatePropGating = (id: string, gating: ConditionGating | null) => {
    change((u) => {
      const next = { ...(u.propGating ?? {}) }
      if (!gating || (!gating.needsFlag && !gating.hiddenIfFlag)) delete next[id]
      else next[id] = gating
      return { ...u, propGating: next }
    })
  }

  const worldObjectHandlers: MapObjectHandlers = {
      locked: lockedObject,
      selected: selectedObjectId ?? (selected ? draft.entrances?.[selected]?.object : undefined),
      onPick: (o) => {
        const key = boundByObject.get(o.id)
        if (key && !layerLocked.places) return select(key)
        if (lockedObject(o.id)) return
        navigateTarget(null)
        setSelectedObjectId(o.id)
      },
      onMenu: (o, e) => {
        if (lockedObject(o.id)) return
        const key = boundByObject.get(o.id)
        const within = insideList.find((i) => i.object === o.id)
        openMenu(e, o.name, [
          ...(key ? [{ label: 'Inspect ' + placeName(places, key), onSelect: () => select(key) }, ...actionsFor(key)] : []),
          ...(!key && canPlace
            ? [
                {
                  label: 'Make this a Place…',
                  icon: <MapPin className="h-4 w-4 text-accent" />,
                  onSelect: () => makeObjectAPlace(o)
                }
              ]
            : []),
          ...(within ? [{ label: 'Go inside ' + placeName(places, within.place), icon: <DoorOpen className="h-4 w-4 text-accent" />, onSelect: () => goInside(within) }] : []),
          {
            label: 'Inspect / Configure Object',
            icon: <Box className="h-4 w-4 text-secondary-ink" />,
            onSelect: () => {
              navigateTarget(null)
              setSelectedObjectId(o.id)
            }
          },
          linkMenuItem(mapThingKey(PROP_THING, o.id)),
          ...placedPropActions(o, propOps(o), collisionTypes)
        ])
      },
      onChange: (id, patch) => {
        if (lockedObject(id)) return
        commit((u) => ({ ...u, instance: { ...u.instance, layers: changeLayer(u.instance.layers, id, (l) => ({ ...l, ...patch })) } }), 'Edit prop')
      }
  }

  const actionsFor = (key: string): MenuItem[] =>
    placeItems({
      world,
      placeKey: key,
      places,
      here: here[key] ?? [],
      player,
      onStart: player && onStart ? () => onStart(key) : null,
      onNewInside: () => startCreatePlace('', key),
      onEntrances: () => select(key),
      onDeleted: () => {
        if (selected === key) navigateTarget(null)
      }
    })

  const placeMenu = (e: MouseEvent, key: string) =>
    entryMenuAt(e, 'place', placeId(world, key), placeName(places, key), [
      { label: 'Inspect Place', icon: <FolderOpen />, onSelect: () => select(key) },
      ...actionsFor(key)
    ])

  const regionMenu = (e: MouseEvent, key: string) => {
    if (layerLocked.regions || !layerVis.regions) return
    const label = placeName(regions, key)
    entryMenuAt(e, 'world', `${world}/region/${key}`, label, [
      { label: 'Inspect Region', icon: <FolderOpen />, onSelect: () => selectRegion(key) },
      { label: 'Edit territory', icon: <PenLine />, onSelect: () => editTerritory(key) },
      { label: `New Subregion inside ${label}`, icon: <Layers />, onSelect: () => startCreateRegion(key) },
      { label: `New Place in ${label}`, icon: <MapPin />, onSelect: () => startCreatePlace(key, null) },
      {
        label: 'Delete Region',
        icon: <Trash2 />,
        danger: true,
        onSelect: () =>
          confirmDelete(`Delete region "${label}"?`, `Release all painted cells across maps. Places and NPCs remain. Subregions moving to the parent: ${Object.keys(regions).filter(id => regions[id].Parent === key).map(id => placeName(regions, id)).join(', ') || 'none'}. Places here: ${Object.keys(places).filter(id => places[id].Region === key).map(id => placeName(places, id)).join(', ') || 'none'}.`, () =>
            engine('worlds.remove', { id: world, type: REGION_TYPE_KEY, key }).then(() => {
              if (selectedRegion === key) navigateTarget(null)
            })
          )
      }
    ])
  }

  const characterMenu = (e: MouseEvent, v: PlaceVisitor, at: string) =>
    openMenu(e, v.name, characterItems(v, places, at, world))

  const people = useMapTokens({
    world,
    use: draft,
    space: spaceId,
    places,
    editing: true, inside,
    player,
    save: (next) => commit(Object.keys(draft.stand).filter((k) => !(k in next.stand)).reduce((u, k) => forgetMapThing(u, mapThingKey(TOKEN_THING, k)), next), 'Move character'),
    onSelect: (sheet) => {
      navigateTarget(null)
      setSelectedCharacterSheet(sheet)
      const st = draft.stand[sheet]
      if (st) studio.lookAt(st)
    }
  })

  const selectedToken = useMemo(
    () => people.tokens.find((t) => t.visitor.sheet === selectedCharacterSheet) ?? null,
    [people.tokens, selectedCharacterSheet]
  )

  const thingNames = useMemo(() => {
    const names: Record<string, { label: string }> = {}
    for (const k of Object.keys(draft.entrances ?? {})) names[mapThingKey(PLACE_THING, k)] = { label: placeName(places, k) }
    for (const k of painted) names[mapThingKey(REGION_THING, k)] = { label: placeName(regions, k) }
    for (const t of thingsInSpaces(mapDraft, 'triggers')) names[mapThingKey(TRIGGER_THING, t.id)] = { label: t.name }
    for (const s of thingsInSpaces(mapDraft, 'spawners')) names[mapThingKey(SPAWNER_THING, s.id)] = { label: s.name }
    for (const o of mapObjects(mapDraft.layers)) names[mapThingKey(PROP_THING, o.id)] = { label: o.name }
    for (const t of people.tokens) names[mapThingKey(TOKEN_THING, t.visitor.token)] = { label: showName(t.visitor.name) }
    return names
  }, [draft.entrances, painted, mapDraft.layers, people.tokens, places, regions])
  const nameOf = (key: string) => thingNames[key]?.label ?? key
  const pieceSources = useMemo(
    () =>
      new Map<string, ComponentDef[]>([
        ...mapObjects(mapDraft.layers).map((o): [string, ComponentDef[]] => [mapThingKey(PROP_THING, o.id), o.comps ?? []]),
        ...thingsInSpaces(mapDraft, 'triggers').map((t): [string, ComponentDef[]] => [mapThingKey(TRIGGER_THING, t.id), [triggerSignalDef(t)]])
      ]),
    [mapDraft.layers]
  )
  const piecesOf = (key: string) => pieceSources.get(key) ?? []
  const startWire = (from: string, to: string) => {
    setWire({ id: crypto.randomUUID(), from, to, signal: outputs(piecesOf(from))[0]?.signal ?? '', act: { type: 'signal', signal: '' } })
  }
  const saveWire = (next: Wire) =>
    commitSpace((s) => {
      const links = s.links ?? []
      return { ...s, links: links.some((l) => l.id === next.id) ? links.map((l) => (l.id === next.id ? next : l)) : [...links, next] }
    }, 'Save wire')
  const unlinkWire = (id: string) =>
    commitSpace((s) => ({ ...s, links: (s.links ?? []).filter((l) => l.id !== id) }), 'Remove wire')
  const linkFocus = [...org.selection, ...(selectedObjectId ? [mapThingKey(PROP_THING, selectedObjectId)] : []), ...(selectedTriggerId ? [mapThingKey(TRIGGER_THING, selectedTriggerId)] : [])]
  const linkTo = (from: string) => tools.selectTool('link', { from })
  const linkMenuItem = (key: string): MenuItem => ({ label: 'Link to…', icon: <Cable className="h-4 w-4 text-accent" />, onSelect: () => linkTo(key) })
  const handleSelectionChange = (keys: string[]) => {
    org.setSelection(keys)
    if (keys.length === 1 && keys[0]) {
      const { type, id } = mapThingOf(keys[0])
      if (type === PLACE_THING) {
        select(id)
        return
      }
      if (type === REGION_THING) {
        selectRegion(id)
        return
      }
      setHistoryIdx(-1)
      setSelectedObjectId(type === PROP_THING ? id : null)
      setSelectedSpawnerId(type === SPAWNER_THING ? id : null)
      setSelectedTriggerId(type === TRIGGER_THING ? id : null)
      setSelectedCharacterSheet(type === TOKEN_THING ? id : null)
    } else if (keys.length > 1) {
      setHistoryIdx(-1)
      clearOtherSelections()
    }
  }
  const selectionMenu = (e: MouseEvent, keys: string[]) =>
    openMenu(e, `${keys.length} selected`, [
      ...(keys.length === 2 && keys.every(linkableThing) ? [{ label: `Link ${nameOf(keys[0])} → ${nameOf(keys[1])}`, icon: <Cable />, onSelect: () => startWire(keys[0], keys[1]) }] : []),
      ...(keys.some((k) => draft.layerOf?.[k])
        ? [{ label: 'Remove from layer', icon: <Undo2 />, onSelect: () => change((u) => ({ ...u, layerOf: Object.fromEntries(Object.entries(u.layerOf ?? {}).filter(([k]) => !keys.includes(k))) })) }]
        : []),
      ...groupActions(keys, { onDelete: removeGroup, onClear: () => org.setSelection([]) })
    ])
  const linkMenu = (e: MouseEvent, link: Wire) =>
    openMenu(e, `${nameOf(link.from)} → ${nameOf(link.to)}`, [{ label: 'Edit wire', icon: <Cable />, onSelect: () => setWire(link) }, { label: 'Remove link', icon: <Trash2 />, danger: true, onSelect: () => unlinkWire(link.id) }])
  const linkPropsFor = (key: string) => ({
    thing: key,
    links: space?.links ?? [],
    name: nameOf,
    piecesOf,
    onStartLink: () => linkTo(key),
    onEdit: setWire,
    onUnlink: unlinkWire
  })
  const wiring = (key: string, comps: ComponentDef[], onComps: (next: ComponentDef[]) => void) =>
    wiringTabs({
      ...linkPropsFor(key),
      comps,
      onComps
    })

  const selectedPlaceKeyForToken = inside

  const selectedRegionKeyForToken = useMemo(() => {
    if (!selectedToken) return null
    return regionAt(selectedToken.at)
  }, [selectedToken, visibleOwners, draft, mapDraft, regions])

  const tokenLocationLabel = (at: Point): { text: string; tone: 'place' | 'region' | 'wilderness' } => {
    const pKey = inside
    if (pKey) return { text: placeName(places, pKey), tone: 'place' }
    const rKey = regionAt(at)
    if (rKey) return { text: placeName(regions, rKey), tone: 'region' }
    return { text: 'Wilderness', tone: 'wilderness' }
  }

  const mapMenu = (e: MouseEvent, at: Point) =>
    openMenu(e, showName(mapDraft.name), [
      {
        label: 'Stamp NPC / Creature here…',
        icon: <Stamp className="h-4 w-4 text-accent" />,
        inlineTitle: `Stamp at (${Math.round(at.x)}, ${Math.round(at.y)})`,
        inlinePanel: (close) => (
          <StampPickerPanel
            worldId={world}
            value={currentBrush}
            onPick={(brush) => {
              takeBrush(brush, false)
              stampAtPoint(at, brush).catch(failed('Could not stamp on map'))
              close()
            }}
            actionHint="Click any entry to stamp immediately here"
          />
        )
      },
      {
        label: 'Create',
        icon: <Layers className="h-4 w-4 text-accent-soft" />,
        children: [
          { label: 'Paint new Region…', icon: <Layers />, onSelect: () => startCreateRegion() },
          { label: 'New Place here…', icon: <MapPin />, onSelect: () => startCreatePlace('', null) },
          ...(selected
            ? [{ label: `New Room inside ${placeName(places, selected)}…`, icon: <Plus />, onSelect: () => startCreatePlace('', selected) }]
            : [])
        ]
      },
      {
        label: 'Place on Map',
        icon: <Plus className="h-4 w-4 text-secondary-ink" />,
        children: [
          people.putHere(at),
          people.spawnCreatureHere(at),
          { label: '', separator: true },
          { label: 'Prop / Predefined Object…', icon: <Box className="h-4 w-4 text-secondary-ink" />, onSelect: () => setAddObjectAt(at) },
          { label: 'Draw Trigger Zone', icon: <Zap className="h-4 w-4 text-accent" />, hint: 'T', onSelect: () => tools.selectTool('trigger') },
          { label: 'Creature Spawner…', icon: <Skull className="h-4 w-4 text-alert" />, onSelect: () => setAddSpawnerAt(at) }
        ]
      },
      ...(space ? cellMenuItems(space, tools, at) : []),
      { label: '', separator: true },
      { label: 'Run Map Mutator…', icon: <Sparkles />, onSelect: () => studio.setMutateOpen(true) },
      { label: 'Generate…', icon: <Sparkles />, onSelect: () => studio.setGenerateOpen(true) },
      { label: 'Graph editor', icon: <Workflow />, onSelect: () => studio.openGenerator() },
      { label: 'Map size & grid…', icon: <Maximize2 />, onSelect: () => studio.setSizeOpen(true) },
      {
        label: 'Map',
        icon: <FolderOpen className="h-4 w-4 text-dim" />,
        children: [
          {
            label: `Remove ${showName(mapDraft.name)} from World`,
            icon: <Unlink className="h-4 w-4 text-alert" />,
            danger: true,
            onSelect: () => askRemoveWorldMap(world, source.map, showName(mapDraft.name))
          }
        ]
      }
    ])

  const hasActiveCanvasMode = Boolean(entranceCanvas) || tools.busy

  /** Ends a World Studio mode that isn't a tool (picking an entrance); false when none is on. */
  const endEditorMode = (): boolean => {
    if (entranceCanvas) {
      entranceCanvas.close()
      return true
    }
    return false
  }

  /** Right-click on the canvas: ends the mode that's on, else the active tool lets go of what it holds. */
  const letGoOnCanvas = () => {
    if (!endEditorMode()) tools.letGo()
  }

  /** World Studio's keys: the tools', Delete for what is selected, and G editing a selected region's territory (that state's own G). */
  const regionKeys: KeyAction[] =
    selectedRegion
      ? [{ id: EDIT_TERRITORY_KEY, state: REGION_KEY_STATE, overridesAny: true, run: () => editTerritory(selectedRegion) }]
      : []
  useKeyActions(
    [
      ...tools.keys,
      ...regionKeys,
      ...undoKeys(edits),
      { id: SAVE_KEY, state: ANY_STATE, run: () => void flushDraft() },
      ...deleteKeys(
        org.selection.length > 1
          ? () => removeGroup(org.selection)
          : selectedObject && !lockedObject(selectedObject.id)
            ? propOps(selectedObject).onDelete
            : selectedTrigger
              ? () => {
                  setSelectedTriggerId(null)
                  commit((u) => forgetMapThing(inSpace(u, (s) => ({ ...s, triggers: (s.triggers ?? []).filter((t) => t.id !== selectedTrigger.id) })), mapThingKey(TRIGGER_THING, selectedTrigger.id)), 'Delete trigger')
                }
              : selectedSpawner
                ? () => {
                    setSelectedSpawnerId(null)
                    commit((u) => forgetMapThing(inSpace(u, (s) => ({ ...s, spawners: (s.spawners ?? []).filter((one) => one.id !== selectedSpawner.id) })), mapThingKey(SPAWNER_THING, selectedSpawner.id)), 'Delete spawner')
                  }
                : null
      )
    ],
    [tools.keyState, ...(selectedRegion ? [REGION_KEY_STATE] : [])]
  )

  const toolLayer = !activeTool || !activeToolProps ? null : <OnLiveMap>{() => activeTool.canvas(activeToolProps)}</OnLiveMap>
  const overlay = toolLayer

  const qLower = filterQuery.trim().toLowerCase()

  const unassignedPlaces = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(places).filter(([, p]) => {
          const r = typeof p.Region === 'string' ? p.Region : ''
          return !r || !(r in regions)
        })
      ),
    [places, regions]
  )

  const filteredTokens = useMemo(
    () =>
      people.tokens.filter((t) => {
        if (!qLower) return true
        const loc = tokenLocationLabel(t.at)
        return (
          t.visitor.name.toLowerCase().includes(qLower) ||
          t.visitor.sheet.toLowerCase().includes(qLower) ||
          loc.text.toLowerCase().includes(qLower)
        )
      }),
    [people.tokens, qLower, draft.entrances, visibleOwners, mapDraft, places, regions]
  )

  const allMapProps = useMemo(() => mapObjects(shownCanvas?.layers ?? []), [shownCanvas?.layers])
  const filteredProps = useMemo(
    () =>
      allMapProps.filter(
        (o) => !qLower || o.name.toLowerCase().includes(qLower) || (o.collision ?? '').toLowerCase().includes(qLower)
      ),
    [allMapProps, qLower]
  )

  const filteredTriggers = useMemo(
    () =>
      (space?.triggers ?? []).filter(
        (t) =>
          !qLower ||
          t.name.toLowerCase().includes(qLower) ||
          triggerBadgeLabel(t).toLowerCase().includes(qLower) ||
          t.targets.some((tgt) =>
            (tgt.kind === 'board' ? tgt.boardId : tgt.kind === 'signal' ? tgt.signal : tgt.targetKey)
              .toLowerCase()
              .includes(qLower)
          )
      ),
    [space?.triggers, qLower]
  )

  const filteredSpawners = useMemo(
    () =>
      (space?.spawners ?? []).filter(
        (s) => !qLower || s.name.toLowerCase().includes(qLower) || s.monsterId.toLowerCase().includes(qLower)
      ),
    [space?.spawners, qLower]
  )

  const zoneCount = Object.keys(regions).length + Object.keys(places).length
  const outlinerTabs: { id: OutlinerFilter; label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'zones', label: 'Zones' },
    { id: 'cast', label: 'Cast' },
    { id: 'items', label: 'Items' },
    { id: 'groups', label: 'Groups' }
  ]
  const activeFilter: OutlinerFilter = outlinerTabs.some((t) => t.id === outlinerFilter) ? outlinerFilter : 'all'

  const showZonesSection = activeFilter === 'all' || activeFilter === 'zones'
  const showCastSection = activeFilter === 'all' || activeFilter === 'cast'
  const showItemsSection = activeFilter === 'all' || activeFilter === 'items'
  const showGroupsSection = activeFilter === 'all' || activeFilter === 'groups'

  return (
    <CanvasStoreContext.Provider value={canvasStore}>
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden tone-panel-40">
      <div className="relative flex min-h-0 min-w-0 flex-1 overflow-hidden">
        <MapBusyOverlay mapId={mapDraft.id} mapName={mapDraft.name} />
        <StudioMapGenerator studio={studio} tools={tools} tileset={studio.terrainCatalog.tileset} onCleared={() => navigateTarget(null)} />
        <GraphSlateStackProvider>
          <ToolOptionsSlate
            key={tools.activeTool?.id ?? ''}
            tool={tools.activeTool}
            props={tools.activeTool ? tools.propsOf(tools.activeTool) : null}
            reopenCount={toolSlateReopen}
          />
          <AtlasTopToolbar
            studio={studio}
            saving={<DraftSaveState saving={saved.saving} />}
            backToPlace={inside ? { label: placeName(places, inside), mapName: mapDraft.name, onBack: () => select(inside) } : null}
            outlinerOpen={treeOpen}
            onToggleOutliner={() => setTreeOpen(!treeOpen)}
            catalogOpen={catalogOpen}
            onToggleCatalog={() => setCatalogOpen(!catalogOpen)}
            tools={tools}
            onReopenToolSlate={() => setToolSlateReopen((n) => n + 1)}
            onEditTerritory={selectedRegion ? () => editTerritory(selectedRegion) : undefined}
            showVoronoi={showVoronoi}
            onToggleVoronoi={() => setShowVoronoi((v) => !v)}
            onOpenGating={() => setGatingOpen(true)}
            relevantFlags={relevantFlags}
            flags={flags}
            onToggleFlag={(flagKey) =>
              void engine('worlds.setFlag', { id: world, key: flagKey, value: !flags[flagKey] }).catch(
                failed('Could not toggle flag')
              )
            }
          />
          <GraphCanvasSlate
            open={treeOpen}
            storageKey="seven.worldAtlas.slate.outliner.v2"
            defaultDock="left"
            title="Atlas Outliner"
            shortTitle="Outliner"
            tag="ATLAS"
            defaultWidth={300}
            defaultHeight={540}
            minWidth={240}
            anchor="left"
            zIndex={42}
            onClose={() => setTreeOpen(false)}
          >
            <div className="flex h-full min-h-0 flex-1 flex-col bg-bg font-ui select-none">
              <div className="flex h-9 shrink-0 items-center gap-1 border-b border-line/45 tone-panel-50 px-1.5">
                <SearchBar
                  value={filterQuery}
                  onChange={setFilterQuery}
                  placeholder="Filter atlas…"
                  className="min-w-0 flex-1"
                />

                <Popover
                  align="end"
                  side="bottom"
                  className="w-48 p-1"
                  title="Add to Atlas"
                  trigger={
                    <span className="flex h-6 w-6 items-center justify-center border border-line/45 tone-well-50 text-dim hover:border-accent hover:text-accent cursor-pointer">
                      <Plus className="h-3.5 w-3.5" />
                    </span>
                  }
                >
                  {(close) => (
                    <div className="flex flex-col font-ui text-[11.5px] select-none">
                      <button
                        type="button"
                        onClick={() => {
                          close()
                          startCreateRegion()
                        }}
                        className="flex items-center gap-2 px-2 py-1.5 text-left text-ink hover:bg-accent/12 cursor-pointer"
                      >
                        <Layers className="h-3.5 w-3.5 text-secondary-ink" />
                        <span>Paint Region</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          close()
                          startCreatePlace()
                        }}
                        className="flex items-center gap-2 px-2 py-1.5 text-left text-ink hover:bg-accent/12 cursor-pointer"
                      >
                        <MapPin className="h-3.5 w-3.5 text-accent" />
                        <span>Add Place</span>
                      </button>
                      <div className="my-1 border-t border-line/35" />
                      <button
                        type="button"
                        onClick={() => {
                          close()
                          tools.selectTool('character')
                        }}
                        className="flex items-center gap-2 px-2 py-1.5 text-left text-dim hover:bg-accent/12 hover:text-ink cursor-pointer"
                      >
                        <UserPlus className="h-3.5 w-3.5" />
                        <span>Place Actor</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          close()
                          tools.selectTool('prop')
                        }}
                        className="flex items-center gap-2 px-2 py-1.5 text-left text-dim hover:bg-accent/12 hover:text-ink cursor-pointer"
                      >
                        <Box className="h-3.5 w-3.5" />
                        <span>Place Prop</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          close()
                          tools.selectTool('trigger')
                        }}
                        className="flex items-center gap-2 px-2 py-1.5 text-left text-dim hover:bg-accent/12 hover:text-ink cursor-pointer"
                      >
                        <Zap className="h-3.5 w-3.5" />
                        <span>Place Trigger</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          close()
                          tools.selectTool('spawner')
                        }}
                        className="flex items-center gap-2 px-2 py-1.5 text-left text-dim hover:bg-accent/12 hover:text-ink cursor-pointer"
                      >
                        <Skull className="h-3.5 w-3.5" />
                        <span>Place Spawner</span>
                      </button>
                    </div>
                  )}
                </Popover>

              <button
                type="button"
                onClick={() => setTreeOpen(false)}
                title="Collapse Outliner"
                className="flex h-6 w-6 shrink-0 items-center justify-center text-dim hover:text-ink cursor-pointer"
              >
                <PanelLeftClose className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* SLIM READABLE FILTER STRIP */}
            <div className="flex shrink-0 items-center border-b border-line/40 tone-well-40 px-1">
              {outlinerTabs.map((t) => {
                const active = activeFilter === t.id
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setOutlinerFilter(t.id)}
                    className={cn(
                      'flex-1 py-1 text-center text-[10.5px] font-semibold transition-colors cursor-pointer',
                      active
                        ? 'text-accent shadow-[inset_0_-2px_0_var(--color-accent)]'
                        : 'text-dim hover:text-ink'
                    )}
                  >
                    {t.label}
                  </button>
                )
              })}
            </div>

            {/* UNIFIED SCROLLABLE SCENE HIERARCHY */}
            <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
              {showZonesSection && (
                <OutlinerSection
                  title="Regions & Places"
                  count={zoneCount}
                  icon={<MapPin className="text-accent-soft" />}
                  open={!sectionClosed.zones || Boolean(qLower) || activeFilter === 'zones'}
                  onToggle={() => toggleSection('zones')}
                  actions={
                      <>
                        <button
                          type="button"
                          title="New Region"
                          onClick={() => startCreateRegion()}
                          className="flex h-5 items-center gap-0.5 px-1 text-[10px] font-semibold text-dim hover:text-secondary-ink cursor-pointer"
                        >
                          <Plus className="h-2.5 w-2.5" />
                          <span>Reg</span>
                        </button>
                        <button
                          type="button"
                          title="New Place"
                          onClick={() => startCreatePlace()}
                          className="flex h-5 items-center gap-0.5 px-1 text-[10px] font-semibold text-dim hover:text-accent cursor-pointer"
                        >
                          <Plus className="h-2.5 w-2.5" />
                          <span>Place</span>
                        </button>
                      </>
                  }
                >
                  {zoneCount === 0 ? (
                    <div className="px-3 py-2 text-[11px] text-faint">
                      No regions or places yet. Use Region or Place above.
                    </div>
                  ) : (
                    <>
                      <SpatialRegionSubtree
                        nodes={regionTree(regions, painted)}
                        places={places}
                        bindings={bindings}
                        here={here}
                        activeTarget={activeTarget}
                        filterText={qLower}
                        showRegions={true}
                        showPlaces={true}
                        depth={0}
                        onPickRegion={selectRegion}
                        onRegionMenu={regionMenu}
                        onPickPlace={select}
                        onPlaceMenu={placeMenu}
                        onAddPlaceInRegion={rKey => startCreatePlace(rKey, null)}
                      />

                      {Object.keys(unassignedPlaces).length > 0 && (
                        <div className="mt-0.5 border-t border-line/25 pt-0.5">
                          {Object.keys(regions).length > 0 && (
                            <div className="px-2.5 py-0.5 font-label text-[9px] font-bold caps-8 text-faint">
                              Unassigned
                            </div>
                          )}
                          <SpatialPlaceSubtree
                            nodes={placeTree(unassignedPlaces, bindings)}
                            here={here}
                            activeTarget={activeTarget}
                            filterText={qLower}
                            depth={0}
                            onPickPlace={select}
                            onPlaceMenu={placeMenu}
                          />
                        </div>
                      )}
                    </>
                  )}
                </OutlinerSection>
              )}

              {showCastSection && (!qLower || filteredTokens.length > 0 || activeFilter === 'cast') && (
                <OutlinerSection
                  title="Characters"
                  count={filteredTokens.length}
                  icon={<Users className="text-ok" />}
                  open={!sectionClosed.cast || Boolean(qLower) || activeFilter === 'cast'}
                  onToggle={() => toggleSection('cast')}
                  actions={
                      <button
                        type="button"
                        title="Click map to place Actor"
                        onClick={() => tools.selectTool('character')}
                        className="flex h-5 w-5 items-center justify-center text-dim hover:text-accent cursor-pointer"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                  }
                >
                  {filteredTokens.length === 0 ? (
                    <div className="px-3 py-1.5 text-[11px] text-faint">No characters on this map.</div>
                  ) : (
                    filteredTokens.map((t) => {
                      const isSel = selectedCharacterSheet === t.visitor.sheet
                      const isPlayer = player === t.visitor.sheet
                      const hp = t.visitor.dnd?.hp ? `${t.visitor.dnd.hp.cur}/${t.visitor.dnd.hp.max}` : null
                      const loc = tokenLocationLabel(t.at)
                      return (
                        <button
                          key={t.visitor.sheet}
                          type="button"
                          {...dragProps({ things: [mapThingKey(TOKEN_THING, t.visitor.token)] })}
                          onClick={() => {
                            navigateTarget(null)
                            setSelectedCharacterSheet(t.visitor.sheet)
                            panTo(t.at)
                          }}
                          className={cn(
                            'flex w-full items-center gap-2 border-l-2 px-2 py-1 text-left transition-colors cursor-pointer',
                            isSel
                              ? 'border-l-accent bg-accent/14 text-ink'
                              : 'border-l-transparent text-dim hover:tone-card-40 hover:text-ink'
                          )}
                        >
                          <SheetPortrait
                            image={t.visitor.image}
                            className={cn('h-6 w-6 shrink-0 border', isPlayer ? 'border-accent' : 'border-line/40')}
                          />
                          <div className="flex min-w-0 flex-1 flex-col leading-tight">
                            <span className="truncate text-[11.5px] font-semibold text-ink">{t.visitor.name}</span>
                            <span className="truncate text-[10px] text-faint">
                              <span
                                className={cn(
                                  loc.tone === 'place'
                                    ? 'text-accent-soft'
                                    : loc.tone === 'region'
                                      ? 'text-secondary-ink'
                                      : 'text-dim'
                                )}
                              >
                                {loc.text}
                              </span>
                              {hp ? ` · ${hp} HP` : ''}
                            </span>
                          </div>
                        </button>
                      )
                    })
                  )}
                </OutlinerSection>
              )}

              {showItemsSection && (!qLower || filteredProps.length > 0 || activeFilter === 'items') && (
                <OutlinerSection
                  title="Props"
                  count={filteredProps.length}
                  icon={<Box className="text-secondary-ink" />}
                  open={!sectionClosed.props || Boolean(qLower) || activeFilter === 'items'}
                  onToggle={() => toggleSection('props')}
                  actions={
                    <button
                      type="button"
                      title="Click map to place Prop"
                      onClick={() => tools.selectTool('prop')}
                      className="flex h-5 w-5 items-center justify-center text-dim hover:text-accent cursor-pointer"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  }
                >
                  {filteredProps.length === 0 ? (
                    <div className="px-3 py-1.5 text-[11px] text-faint">No props placed.</div>
                  ) : (
                    filteredProps.map((o) => (
                      <button
                        key={o.id}
                        type="button"
                        {...dragProps({ things: [mapThingKey(PROP_THING, o.id)] })}
                        onClick={() => {
                          navigateTarget(null)
                          setSelectedObjectId(o.id)
                          panTo(objectCenter(o, mapDraft.layers))
                        }}
                        className={cn(
                          'flex w-full items-center justify-between gap-2 border-l-2 px-2.5 py-1 text-left transition-colors cursor-pointer',
                          selectedObjectId === o.id
                            ? 'border-l-secondary-ink bg-secondary/15 text-ink'
                            : 'border-l-transparent text-dim hover:tone-card-40 hover:text-ink'
                        )}
                      >
                        <span className="truncate text-[11.5px] font-medium text-ink">{o.name}</span>
                        <span className="shrink-0 font-data text-[9.5px] text-faint">{o.collision}</span>
                      </button>
                    ))
                  )}
                </OutlinerSection>
              )}

              {showItemsSection && (!qLower || filteredTriggers.length > 0 || activeFilter === 'items') && (
                <OutlinerSection
                  title="Triggers"
                  count={filteredTriggers.length}
                  icon={<Zap className="text-accent" />}
                  open={!sectionClosed.triggers || Boolean(qLower) || activeFilter === 'items'}
                  onToggle={() => toggleSection('triggers')}
                  actions={
                    <button
                      type="button"
                      title="Click map to place Trigger"
                      onClick={() => tools.selectTool('trigger')}
                      className="flex h-5 w-5 items-center justify-center text-dim hover:text-accent cursor-pointer"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  }
                >
                  {filteredTriggers.length === 0 ? (
                    <div className="px-3 py-1.5 text-[11px] text-faint">No triggers placed.</div>
                  ) : (
                    filteredTriggers.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        {...dragProps({ things: [mapThingKey(TRIGGER_THING, t.id)] })}
                        onClick={() => {
                          navigateTarget(null)
                          setSelectedTriggerId(t.id)
                        }}
                        className={cn(
                          'flex w-full items-center justify-between gap-2 border-l-2 px-2.5 py-1 text-left transition-colors cursor-pointer',
                          selectedTriggerId === t.id
                            ? 'border-l-accent bg-accent/14 text-ink'
                            : 'border-l-transparent text-dim hover:tone-card-40 hover:text-ink'
                        )}
                      >
                        <span className="truncate text-[11.5px] font-medium text-ink">{t.name}</span>
                        <span className="shrink-0 font-data text-[9.5px] caps text-faint">{triggerBadgeLabel(t)}</span>
                      </button>
                    ))
                  )}
                </OutlinerSection>
              )}

              {showItemsSection && (!qLower || filteredSpawners.length > 0 || activeFilter === 'items') && (
                <OutlinerSection
                  title="Spawners"
                  count={filteredSpawners.length}
                  icon={<Skull className="text-alert" />}
                  open={!sectionClosed.spawners || Boolean(qLower) || activeFilter === 'items'}
                  onToggle={() => toggleSection('spawners')}
                  actions={
                    <button
                      type="button"
                      title="Click map to place Spawner"
                      onClick={() => tools.selectTool('spawner')}
                      className="flex h-5 w-5 items-center justify-center text-dim hover:text-accent cursor-pointer"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  }
                >
                  {filteredSpawners.length === 0 ? (
                    <div className="px-3 py-1.5 text-[11px] text-faint">No spawners placed.</div>
                  ) : (
                    filteredSpawners.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        {...dragProps({ things: [mapThingKey(SPAWNER_THING, s.id)] })}
                        onClick={() => {
                          navigateTarget(null)
                          setSelectedSpawnerId(s.id)
                          panTo(s.at)
                        }}
                        className={cn(
                          'flex w-full items-center justify-between gap-2 border-l-2 px-2.5 py-1 text-left transition-colors cursor-pointer',
                          selectedSpawnerId === s.id
                            ? 'border-l-alert bg-alert/12 text-ink'
                            : 'border-l-transparent text-dim hover:tone-card-40 hover:text-ink'
                        )}
                      >
                        <span className="truncate text-[11.5px] font-medium text-ink">{s.name}</span>
                        <span className="shrink-0 font-data text-[9.5px] text-faint">{s.monsterId}</span>
                      </button>
                    ))
                  )}
                </OutlinerSection>
              )}

              {showGroupsSection && (
                <OutlinerSection
                  title="Groups"
                  count={(draft.layers ?? []).length}
                  icon={<Layers3 className="text-dim" />}
                  open={!sectionClosed.groups || activeFilter === 'groups'}
                  onToggle={() => toggleSection('groups')}
                >
                  <LayerTree
                    world={world}
                    use={draft}
                    names={thingNames}
                    flags={flags}
                    active={org.active}
                    onActive={org.setActive}
                    onChange={(patch) => change((u) => ({ ...u, ...patch }))}
                    selection={org.selection}
                    onSelection={org.setSelection}
                  />
                </OutlinerSection>
              )}
            </div>
          </div>
          </GraphCanvasSlate>

        {/* FULL-BLEED MAP VIEWPORT */}
        <div className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
            {passagePick && (
              <div className="pointer-events-none absolute inset-x-3 top-2.5 z-40 flex justify-center">
                <PassagePickBar
                  sourceName={passagePick.sourceName}
                  targetLabel={
                    passagePickUse
                      ? `${passagePickUse.instance.name} · ${mapSpaces(passagePickUse.instance).find((s) => s.id === passagePick.targetLayerId)?.name ?? ''}`
                      : ''
                  }
                  twoWay={passagePick.twoWay}
                  canTwoWay={passagePick.targetMapId === passagePick.sourceMapId && passagePick.targetLayerId !== passagePick.sourceLayerId}
                  onToggleTwoWay={(twoWay) => setPassagePick((cur) => (cur ? { ...cur, twoWay } : null))}
                  onUseSpawn={passagePick.targetMapId !== passagePick.sourceMapId ? () => commitPassagePick(null) : undefined}
                  onCancel={() => setPassagePick(null)}
                />
              </div>
            )}

            <div className="pointer-events-none absolute bottom-3 left-3 z-30 flex flex-col items-start gap-1.5">
              {activeEntranceCanvas ? (
                activeEntranceCanvas.spaces && (
                  <MapLayerSwitcher
                    map={activeEntranceCanvas.spaces.map}
                    held={activeEntranceCanvas.preview.held}
                    active={activeEntranceCanvas.preview.map.space}
                    onPick={activeEntranceCanvas.spaces.pick}
                  />
                )
              ) : (
                <MapLayerSwitcher
              map={mapDraft}
              held={held}
              active={spaceId}
              onPick={studio.goTo}
              onAdd={studio.addMapLayer}
              onRemove={(layer) =>
                studio.removeMapLayer(layer, async () => {
                  const res = await engine('worlds.ejectFromMapLayer', { world, map: mapDraft.id, layer: layer.id })
                  return res.ejected > 0 ? `Moved ${res.ejected} character${res.ejected === 1 ? '' : 's'} to ${res.targetMapName}.` : undefined
                })
              }
            />
              )}
              {passagePick && outlines && outlines.outlines.length > 0 && (
                <div className="pointer-events-auto flex max-w-full items-center gap-1.5 overflow-x-auto border border-accent bg-bg/95 p-1.5 shadow-panel">
                  <span className="px-1 font-label text-[9px] font-bold caps-8 text-accent">Maps</span>
                  {outlines.outlines.map((o) => {
                    const active = o.use.map === passagePick.targetMapId
                    return (
                      <button
                        key={o.use.map}
                        type="button"
                        onClick={() => {
                          const firstSpace = mapSpaces(o.use.instance)[0]?.id ?? ''
                          setPassagePick((cur) => (cur ? { ...cur, targetMapId: o.use.map, targetLayerId: firstSpace } : null))
                        }}
                        className={cn(
                          'flex shrink-0 cursor-pointer items-center gap-1.5 border px-1.5 py-1 text-left transition-colors',
                          active ? 'border-accent bg-accent/15 text-accent' : 'border-line/55 tone-well-70 text-dim hover:border-accent hover:text-ink'
                        )}
                      >
                        <span className="block h-5 w-7 overflow-hidden border border-line/40 bg-bg">
                          <WorldMapThumb world={world} outline={o} />
                        </span>
                        <span className="max-w-[96px] truncate font-ui text-[11px] font-semibold">{o.use.instance.name}</span>
                      </button>
                    )
                  })}
                </div>
              )}
              <StudioMapReadout studio={studio}>
                {zoneCount > 0 && (
                  <>
                    <span className="text-line/70">·</span>
                    <span className="text-ok">{Object.keys(regions).length}R</span>
                    <span className="text-tint-cyan">{Object.keys(places).length}P</span>
                  </>
                )}
              </StudioMapReadout>
            </div>

              <div
                onContextMenuCapture={(e) => {
                  if (hasActiveCanvasMode) {
                    e.preventDefault()
                    e.stopPropagation()
                    letGoOnCanvas()
                  }
                }}
                className="relative min-h-0 flex-1"
              >
                {activeEntranceCanvas ? (
                  <LiveMapCanvas
                    key={entrancePlace}
                    edge={false}
                    map={activeEntranceCanvas.preview.map}
                    held={activeEntranceCanvas.preview.held}
                    place={entrancePlace}
                    suspendHits
                    onZoom={scale => {
                      canvasZoom.current = scale
                      setZoom(scale)
                      setEntranceZoom(scale)
                    }}
                    onBlank={({ x, y }) => activeEntranceCanvas.change({ x: Math.round(x), y: Math.round(y) })}
                    overlay={<EntranceOverlay canvas={activeEntranceCanvas} zoom={entranceZoom ?? canvasZoom.current} />}
                    className="h-full"
                  />
                ) : !shownCanvas ? (
                  <EmptyState title="This map has no map layer" />
                ) : (
                <div className="relative h-full w-full">
                <LiveMapCanvas
                  map={shownCanvas}
                  stamp={stampHeld && stampSize(stampHeld)}
                  overview={!studio.overviewMode}
                  grid={studio.grid}
                  held={held}
                  live={liveInstance}
                  onZoom={scale => {
                    canvasZoom.current = scale
                    setZoom(scale)
                    setEntranceZoom(null)
                  }}
                  cellRegions={showVoronoi && layerVis.regions ? visibleOwners : undefined}
                  places={places}
                  placeObjects={boundByObject}
                  regions={regions}
                  here={here}
                  place={viewPlace}
                  focus={studio.focus}
                  suspendHits={hasActiveCanvasMode || studio.overviewMode}
                  onPickRegion={layerLocked.regions ? undefined : selectRegion}
                  onBlank={() => {
                    navigateTarget(null)
                  }}
                  onRegionMenu={hasActiveCanvasMode || layerLocked.regions ? undefined : regionMenu}
                  onBlankMenu={hasActiveCanvasMode ? undefined : mapMenu}
                  onCharacterMenu={hasActiveCanvasMode || layerLocked.tokens ? undefined : characterMenu}
                  objects={worldObjectHandlers}
                  tokens={layerVis.tokens ? people.tokens : []}
                  onToken={layerLocked.tokens ? undefined : people.handlers}
                  triggers={layerVis.triggers ? (shownCanvas.triggers ?? []) : []}
                  selectedTrigger={selectedTriggerId}
                  onPickTrigger={
                    layerLocked.triggers
                      ? undefined
                      : (t) => {
                          navigateTarget(null)
                          setSelectedTriggerId(t.id)
                        }
                  }
                  onMoveTrigger={
                    layerLocked.triggers
                      ? undefined
                      : (id, delta) => {
                          if (!delta.x && !delta.y) return
                          commitSpace(
                            (s) => ({
                              ...s,
                              triggers: (s.triggers ?? []).map((t) =>
                                t.id === id ? { ...t, shape: movedForm(t.shape, delta.x, delta.y) } : t
                              )
                            }),
                            'Move trigger'
                          )
                        }
                  }
                  onReshapeTrigger={
                    layerLocked.triggers
                      ? undefined
                      : (id, bounds) => {
                          commitSpace(
                            (s) => ({
                              ...s,
                              triggers: (s.triggers ?? []).map((t) =>
                                t.id === id && t.shape.kind === 'box'
                                  ? { ...t, shape: { ...t.shape, ...bounds } }
                                  : t
                              )
                            }),
                            'Resize trigger'
                          )
                        }
                  }
                  spawners={layerVis.spawners ? (shownCanvas.spawners ?? []) : []}
                  selectedSpawner={selectedSpawnerId}
                  onPickSpawner={
                    layerLocked.spawners
                      ? undefined
                      : (s) => {
                          navigateTarget(null)
                          setSelectedSpawnerId(s.id)
                        }
                  }
                  onMoveSpawner={
                    layerLocked.spawners
                      ? undefined
                      : (id, at) => {
                          commitSpace(
                            (s) => ({
                              ...s,
                              spawners: (s.spawners ?? []).map((one) => (one.id === id ? { ...one, at } : one))
                            }),
                            'Move spawner'
                          )
                        }
                  }
                  onSpawnerMenu={(spawner, e) => {
                    openMenu(e, spawner.name, [
                      {
                        label: 'Inspect Spawner',
                        icon: <Skull className="h-4 w-4 text-alert" />,
                        onSelect: () => {
                          navigateTarget(null)
                          setSelectedSpawnerId(spawner.id)
                        }
                      },
                      {
                        label: 'Rotate 90°',
                        icon: <RotateCw className="h-4 w-4" />,
                        onSelect: () => {
                          changeSpace((s) => ({
                            ...s,
                            spawners: (s.spawners ?? []).map((one) =>
                              one.id === spawner.id ? { ...one, facing: ((one.facing ?? 0) + 90) % 360 } : one
                            )
                          }))
                        }
                      },
                      {
                        label: 'Delete Spawner',
                        icon: <Trash2 className="h-4 w-4 text-alert" />,
                        danger: true,
                        onSelect: () => {
                          change((u) => forgetMapThing(inSpace(u, (s) => ({ ...s, spawners: (s.spawners ?? []).filter((one) => one.id !== spawner.id) })), mapThingKey(SPAWNER_THING, spawner.id)))
                          if (selectedSpawnerId === spawner.id) setSelectedSpawnerId(null)
                        }
                      }
                    ])
                  }}
                  onTriggerMenu={(e, t) => {
                    openMenu(e, t.name, [
                      {
                        label: 'Inspect / Configure Trigger',
                        icon: <Zap className="h-4 w-4 text-accent" />,
                        onSelect: () => {
                          navigateTarget(null)
                          setSelectedTriggerId(t.id)
                        }
                      },
                      linkMenuItem(mapThingKey(TRIGGER_THING, t.id)),
                      {
                        label: 'Delete Trigger',
                        icon: <Trash2 className="h-4 w-4 text-alert" />,
                        danger: true,
                        onSelect: () => {
                          if (selectedTriggerId === t.id) setSelectedTriggerId(null)
                          change((u) => forgetMapThing(inSpace(u, (s) => ({ ...s, triggers: (s.triggers ?? []).filter((x) => x.id !== t.id) })), mapThingKey(TRIGGER_THING, t.id)))
                        }
                      }
                    ])
                  }}
                  layerGating={draft.layerGating}
                  propGating={draft.propGating}
                  flags={flags}
                  selection={org.selection}
                  onSelection={handleSelectionChange}
                  onSelectionMenu={selectionMenu}
                  onMoveSelection={moveGroup}
                  dragSelects={Boolean(activeTool?.dragSelects)}
                  links={space?.links ?? []}
                  linkFocus={linkFocus}
                  linkLabel={(link) => wireLabel(link, nameOf, piecesOf)}
                  onLinkMenu={linkMenu}
                  isOff={draft.layers?.length ? (key) => !layerOn(draft, key, flags) : undefined}
                  insides={insides}
                  underlay={(regionsShown || cellLook === 'cells') && (
                    <MapCellsDrawing
                      map={shownCanvas}
                      look={cellLook}
                      owners={regionsShown || (layerVis.regions && cellLook === 'cells') ? visibleOwners : undefined}
                      regions={regions}
                      selectedRegion={selectedRegion}
                      thingAt={selectedObject ? objectCenter(selectedObject, mapDraft.layers) : (selectedSpawner?.at ?? null)}
                      followPointer
                    />
                  )}
                  overlay={
                    <>
                      {activeTool?.showsChunkGrid && (
                        <ChunkGridOverlay
                          activeChunks={studio.activeChunks}
                          tile={shownCanvas.tile}
                          zoom={studio.zoom}
                          stamping={stampHeld !== null}
                          onAddChunk={studio.addChunk}
                        />
                      )}
                      {overlay}
                    </>
                  }
                  className="h-full"
                />
                {studio.overviewMode && space && (
                  <div className="absolute inset-0 z-20">
                    <MapOverviewEditor
                      held={held}
                      space={space}
                      activeChunks={studio.activeChunks}
                      emptyChunks={studio.emptyChunks}
                      onAddChunk={studio.addChunk}
                      onDeleteChunk={(key) => void studio.deleteChunk(key)}
                      onPruneEmpty={() => void studio.pruneEmptyChunks()}
                      onJumpToPoint={(pt) => studio.lookAt({ layer: space.space, at: pt })}
                      onExit={() => studio.setOverviewMode(false)}
                      generateHost={studio.generateHost}
                      stampOpts={stampHeld}
                      onPatchStamp={(patch) => activeToolProps?.setOpts(patch)}
                      onOpenGenerator={() => studio.setGenerateOpen(true)}
                    />
                  </div>
                )}
                </div>
                )}
              </div>
          </div>

          <MapSizeSlate
            studio={studio}
            storageKey="seven.worldAtlas.slate.size.v1"
            tools={tools}
            host={atlasCtx}
            onChange={(next) => studio.commit((u) => ({ ...u, instance: withMapSpace(u.instance, next) }), 'Map size')}
          />

          <MapRecipeSlate
            use="make"
            open={studio.generateOpen}
            onClose={() => studio.setGenerateOpen(false)}
            studio={studio}
            tools={tools}
            storageKey="seven.worldAtlas.slate.generate.v1"
            tileset={studio.terrainCatalog.tileset}
            onCleared={() => navigateTarget(null)}
          />
          <MapRecipeSlate
            use="change"
            open={studio.mutateOpen}
            onClose={() => studio.setMutateOpen(false)}
            studio={studio}
            storageKey="seven.worldAtlas.slate.mutate.v1"
            tileset={studio.terrainCatalog.tileset}
          />

          <GraphCanvasSlate
            open={studio.tilesetsOpen}
            storageKey="seven.worldAtlas.slate.tilesets.v1"
            defaultDock="left"
            title="World Map Tilesets"
            shortTitle="Tilesets"
            tag="TILESETS"
            defaultWidth={420}
            defaultHeight={520}
            minWidth={320}
            anchor="left"
            zIndex={45}
            onClose={() => studio.setTilesetsOpen(false)}
          >
            <TilesetManagerPanel
              tilesets={mapDraft.tilesets}
              layers={mapDraft.layers}
              defaultTileSize={mapDraft.tile}
              activeTilesetId={studio.activeTilesetId}
              onSelectActive={studio.pickTileset}
              onChange={(tilesets) => studio.commit((u) => ({ ...u, instance: { ...u.instance, tilesets } }), 'Update tilesets')}
            />
          </GraphCanvasSlate>

          {/* FLOATING / DOCKABLE LEFT CATALOG SLATE */}
          <GraphCanvasSlate
            open={catalogOpen && !entranceCanvas}
            storageKey="seven.worldAtlas.slate.catalog.v2"
            defaultDock="left"
            title="Atlas Catalog (Terrain · Cast · Props · Regions · Spawners · Triggers)"
            shortTitle="Catalog"
            tag="CATALOG"
            defaultWidth={380}
            defaultHeight={540}
            minWidth={320}
            anchor="left"
            zIndex={43}
            onClose={() => setCatalogOpen(false)}
          >
            <div className="relative flex h-full min-h-0 w-full flex-1 flex-col overflow-hidden bg-bg">
              <BuildPaletteDock
                storageKey="worldAtlasBuildCatalogHeight"
                title="Atlas Catalog"
                categories={catalogSections.map((s) => s.category)}
                activeCategory={shownCatalog?.category.id ?? ''}
                onSelectCategory={setCatalogCat}
                items={shownCatalog?.items ?? []}
                controls={shownCatalog?.controls}
                trailing={shownCatalog?.trailing}
              />
            </div>
          </GraphCanvasSlate>

          {/* FLOATING / DOCKABLE RIGHT INSPECTOR SLATE */}
          {(() => {
            const hasInspector = Boolean(
              (activeTarget && (open || regionOpen)) ||
                selectedTrigger ||
                selectedObject ||
                selectedSpawner ||
                selectedToken
            )
            if (!hasInspector) return null
            const inspectorTitle =
              activeTarget && (open || regionOpen)
                ? placeName(regionOpen ? regions : places, activeTarget.key)
                : selectedTrigger
                  ? selectedTrigger.name
                  : selectedObject
                    ? selectedObject.name
                    : selectedSpawner
                      ? selectedSpawner.name
                      : selectedToken
                        ? selectedToken.visitor.name
                        : 'Inspector'
            return (
              <GraphCanvasSlate
                open
                storageKey="seven.worldAtlas.slate.inspector.v2"
                defaultDock="right"
                title={inspectorTitle}
                shortTitle="Inspector"
                tag="INSPECT"
                defaultWidth={400}
                defaultHeight={600}
                minWidth={320}
                anchor="right"
                zIndex={44}
                onClose={() => {
                  navigateTarget(null)
                  setSelectedTriggerId(null)
                  setSelectedObjectId(null)
                  setSelectedSpawnerId(null)
                  setSelectedCharacterSheet(null)
                }}
              >
                <div className="flex h-full min-h-0 w-full flex-1 flex-col overflow-hidden bg-bg">
                  {/* ATLAS INSPECTOR */}
                  {activeTarget && (open || regionOpen) && (
                      <AtlasInspector
                        world={world}
                        target={activeTarget}
                        places={places}
                        regions={regions}
                        here={here}
                        player={player}
                        use={draft}
                        back={goBack}
                        forward={goForward}
                        entrances={entranceEditor()}
                        boundObject={(() => {
                          if (!selected) return undefined
                          const entry = draft.entrances?.[selected]
                          const boundObj = entry ? mapObjects(mapDraft.layers).find((o) => o.id === entry.object) : undefined
                          if (!boundObj || lockedObject(boundObj.id)) return undefined
                          return (
                            <WorldObjectInspector
                              key={boundObj.id}
                              object={boundObj}
                              origin={objectCenter(boundObj, mapDraft.layers)}
                              placeBound
                              world={world}
                              gating={draft.propGating?.[boundObj.id]}
                              links={linkPropsFor(mapThingKey(PROP_THING, boundObj.id))}
                              {...propOps(boundObj)}
                              onChangeGating={(gating) => handleUpdatePropGating(boundObj.id, gating)}
                            />
                          )
                        })()}
                        onRedrawZone={() => selectedRegion && editTerritory(selectedRegion)}
                        onNavigate={navigateTarget}
                        onStartCreateRegion={(parentKey) => startCreateRegion(parentKey)}
                        onStartCreatePlace={(regionKey, insideKey) => startCreatePlace(regionKey, insideKey)}
                        onClose={() => navigateTarget(null)}
                      />
                  )}

                  {/* TRIGGER INSPECTOR */}
                  {selectedTrigger && (
                    <WorldTriggerInspector
                      key={selectedTrigger.id}
                      trigger={selectedTrigger}
                      world={world}
                      mapObjects={mapObjects(mapDraft.layers)}
                      onChange={(next) =>
                        changeSpace((s) => ({ ...s, triggers: (s.triggers ?? []).map((t) => (t.id === next.id ? next : t)) }))
                      }
                      onDelete={() => {
                        setSelectedTriggerId(null)
                        change((u) => forgetMapThing(inSpace(u, (s) => ({ ...s, triggers: (s.triggers ?? []).filter((t) => t.id !== selectedTrigger.id) })), mapThingKey(TRIGGER_THING, selectedTrigger.id)))
                      }}
                      onClose={() => setSelectedTriggerId(null)}
                      extraTabs={wiring(mapThingKey(TRIGGER_THING, selectedTrigger.id), [], () => {})}
                    />
                  )}

                  {/* MAP OBJECT INSPECTOR */}
                  {selectedObject && !lockedObject(selectedObject.id) && (
                    <WorldObjectInspector
                      key={selectedObject.id}
                      object={selectedObject}
                      origin={objectCenter(selectedObject, mapDraft.layers)}
                      placeBound={boundByObject.has(selectedObject.id)}
                      boundPlace={
                        boundByObject.has(selectedObject.id)
                          ? {
                              key: boundByObject.get(selectedObject.id)!,
                              name: placeName(places, boundByObject.get(selectedObject.id)!),
                              onOpen: () => {
                                const pk = boundByObject.get(selectedObject.id)!
                                setSelectedObjectId(null)
                                select(pk)
                              }
                            }
                          : undefined
                      }
                      onMakePlace={boundByObject.has(selectedObject.id) ? undefined : () => makeObjectAPlace(selectedObject)}
                      world={world}
                      gating={draft.propGating?.[selectedObject.id]}
                      links={linkPropsFor(mapThingKey(PROP_THING, selectedObject.id))}
                      entrances={passageFor(selectedObject, false)}
                      {...propOps(selectedObject)}
                      onChangeGating={(gating) => handleUpdatePropGating(selectedObject.id, gating)}
                      onClose={() => setSelectedObjectId(null)}
                    />
                  )}

                  {/* SPAWNER INSPECTOR */}
                  {selectedSpawner && (
                    <SpawnerInspector
                      key={selectedSpawner.id}
                      spawner={selectedSpawner}
                      world={world}
                      onChange={(next) =>
                        changeSpace((s) => ({ ...s, spawners: (s.spawners ?? []).map((one) => (one.id === next.id ? next : one)) }))
                      }
                      onDelete={() => {
                        setSelectedSpawnerId(null)
                        change((u) => forgetMapThing(inSpace(u, (s) => ({ ...s, spawners: (s.spawners ?? []).filter((one) => one.id !== selectedSpawner.id) })), mapThingKey(SPAWNER_THING, selectedSpawner.id)))
                      }}
                      onClose={() => setSelectedSpawnerId(null)}
                    />
                  )}

                  {/* CHARACTER INSPECTOR */}
                  {selectedToken && (
                    <WorldCharacterInspector
                      key={selectedToken.visitor.sheet}
                      visitor={selectedToken.visitor}
                      world={world}
                      places={places}
                      regions={regions}
                      isPlayer={player === selectedToken.visitor.sheet}
                      standing={draft.stand[selectedToken.visitor.sheet]}
                      interactionPoints={draft.tokenInteractions?.[selectedToken.visitor.token]}
                      onInteractionPoints={points => change(u => ({
                        ...u, tokenInteractions: { ...u.tokenInteractions, [selectedToken.visitor.token]: points }
                      }))}
                      currentPlaceKey={selectedPlaceKeyForToken}
                      currentRegionKey={selectedRegionKeyForToken}
                      onFocusToken={() => panTo(selectedToken.at)}
                      onSetPlayer={() => {
                        void engine('worlds.setPlayer', { id: world, sheet: selectedToken.visitor.sheet })
                          .then(() => toast.success('Active Player Set', `${selectedToken.visitor.name} is now active.`))
                          .catch(failed('Could not set player'))
                      }}
                      onSetFaction={(factionId) => void assignFaction(selectedToken.visitor.sheet, factionId)}
                      onMoveToPlace={(placeKey) => {
                        void setWhere(selectedToken.visitor.sheet, placeKey, world)
                          .then(() => toast.success('Moved', placeKey ? `Moved to ${placeName(places, placeKey)}` : 'Removed from place'))
                          .catch(failed('Could not move them'))
                      }}
                      onRemoveFromMap={() => {
                        const { [selectedToken.visitor.sheet]: _del, ...rest } = draft.stand
                        change({ ...draft, stand: rest })
                        setSelectedCharacterSheet(null)
                      }}
                      onClose={() => setSelectedCharacterSheet(null)}
                    />
                  )}
                </div>
              </GraphCanvasSlate>
            )
          })()}
        </GraphSlateStackProvider>
      </div>

      {/* MODALS */}
      {wire && <WireCard world={world} initial={wire} name={nameOf} piecesOf={piecesOf} close={() => setWire(null)} save={next => {
        saveWire(next)
        setWire(null)
      }} />}
      {gatingOpen && (
        <Modal open={true} title="Layer Visibility &amp; Flag Gating" onClose={() => setGatingOpen(false)} wide>
          <div className="flex flex-col gap-4 font-ui select-none">
            <div className="flex flex-col divide-y divide-line/40 border border-line/40 tone-panel-50">
              <div className="grid grid-cols-[1fr_160px_160px] gap-3 px-2.5 py-1.5 text-[10px] font-bold caps text-dim">
                <span>Layer Name</span>
                <span>Visible If Flag Set</span>
                <span>Hidden If Flag Set</span>
              </div>
              {mapDraft.layers.map((l) => {
                const current = draft.layerGating?.[l.id]
                return (
                  <div key={l.id} className="grid grid-cols-[1fr_160px_160px] items-center gap-3 p-2.5">
                    <div className="flex flex-col">
                      <span className="text-[12.5px] font-bold text-ink">{l.name}</span>
                      <span className="text-[10px] caps text-faint">{l.kind} layer</span>
                    </div>
                    <FlagSelect
                      world={world}
                      value={current?.needsFlag}
                      placeholder="None"
                      onChange={(f) => setLayerGating(l.id, { needsFlag: f, hiddenIfFlag: current?.hiddenIfFlag })}
                    />
                    <FlagSelect
                      world={world}
                      value={current?.hiddenIfFlag}
                      placeholder="None"
                      onChange={(f) => setLayerGating(l.id, { needsFlag: current?.needsFlag, hiddenIfFlag: f })}
                    />
                  </div>
                )
              })}
            </div>
            <div className="flex justify-end gap-2 border-t border-line/40 pt-3">
              <Button size="sm" variant="primary" onClick={() => setGatingOpen(false)}>
                Done
              </Button>
            </div>
          </div>
        </Modal>
      )}

      <GraphCanvasSlate
        open={Boolean(addObjectAt)}
        storageKey="seven.worldAtlas.slate.addObject.v1"
        defaultDock="right"
        title={addObjectAt ? `Place Map Object (${addObjectAt.x}, ${addObjectAt.y})` : 'Place Map Object'}
        shortTitle="Add Prop"
        tag="PROP"
        defaultWidth={440}
        defaultHeight={560}
        minWidth={340}
        anchor="right"
        zIndex={48}
        onClose={() => setAddObjectAt(null)}
      >
        {addObjectAt && (
          <AddPredefinedObjectPanel
            world={world}
            map={mapDraft}
            at={addObjectAt}
            onClose={() => setAddObjectAt(null)}
            onPlaced={(newObj, gating) => {
              if (gating) handleUpdatePropGating(newObj.id, gating)
              commit((u) => org.claim(inSpace(u, (s) => changeSpaceLayers(s, (list) => [...list, newObj])), mapThingKey(PROP_THING, newObj.id)), 'Add prop')
              navigateTarget(null)
              setSelectedObjectId(newObj.id)
              return undefined
            }}
          />
        )}
      </GraphCanvasSlate>

      <GraphCanvasSlate
        open={Boolean(addSpawnerAt)}
        storageKey="seven.worldAtlas.slate.addSpawner.v1"
        defaultDock="right"
        title={addSpawnerAt ? `Place Spawner (${addSpawnerAt.x}, ${addSpawnerAt.y})` : 'Place Spawner'}
        shortTitle="Spawner"
        tag="SPAWN"
        defaultWidth={440}
        defaultHeight={560}
        minWidth={340}
        anchor="right"
        zIndex={48}
        onClose={() => setAddSpawnerAt(null)}
      >
        {addSpawnerAt && (
          <PlaceSpawnerPanel
            at={addSpawnerAt}
            world={world}
            onClose={() => setAddSpawnerAt(null)}
            onPlaced={(spawner) => {
              change((u) => org.claim(inSpace(u, (s) => ({ ...s, spawners: [...(s.spawners ?? []), spawner] })), mapThingKey(SPAWNER_THING, spawner.id)))
              navigateTarget(null)
              setSelectedSpawnerId(spawner.id)
              setAddSpawnerAt(null)
            }}
          />
        )}
      </GraphCanvasSlate>
    </div>
    </CanvasStoreContext.Provider>
  )
}

interface MapLoadProps {
  world: string
  mapId: string
  layer?: WorldLayer
  /** The map's outline (it is read a chunk at a time), how the world uses it, and every map's use (each with only its outline). */
  children: (map: MapData, use: WorldMapUse, data: PlaceData, uses: WorldMapUse[], outline: WorldMapOutline) => ReactNode
}

function LoadAttachments(props: MapLoadProps) {
  const atlas = useWorldMapOutlines(props.world)
  return <LoadedAtlas {...props} atlas={atlas} />
}

export function WorldMapLoad({ atlas, ...props }: MapLoadProps & { atlas?: WorldOutlines }) {
  return atlas ? <LoadedAtlas {...props} atlas={atlas} /> : <LoadAttachments {...props} />
}

function LoadedAtlas({ world, mapId, layer = 'play', children, atlas }: MapLoadProps & { atlas: WorldOutlines | null }) {
  const uses = atlas?.uses
  const outline = atlas?.outlines.find((o) => o.use.map === mapId)
  const use = outline?.use
  const map = uses ? use?.instance ?? false : null
  const data = usePlaceData(world, layer)
  const editor = layer === 'template'
  const pictures = useMapPictures(map, editor ? world : undefined)
  const ready = Boolean(map && data && pictures.done >= pictures.total)
  const open = useOpenedOnce(map === false ? null : `${world}:${mapId}:${layer}`, ready)
  if (map === false && atlas?.errors.length) return <EmptyState title="Could not load world map">{atlas.errors.join(' · ')}</EmptyState>
  if (map === false) return <EmptyState title="Gone">This map no longer exists.</EmptyState>
  if (!map || !uses || !use || !outline || !data || !open)
    return (
      <LoadingScreen
        title={map ? showName(map.name) : 'map'}
        steps={[
          { label: 'Map', done: Boolean(map && use) },
          { label: 'Places and who is here', done: Boolean(data) },
          {
            label: 'Pictures',
            done: Boolean(map) && pictures.done >= pictures.total,
            detail: map ? `${pictures.done} / ${pictures.total}` : undefined
          }
        ]}
      />
    )
  return <>{children(map, use, data, uses, outline)}</>
}

/** The map an editor or viewer is on, held a chunk at a time. */
function HeldPlacesOnMap({ world, outline, ...props }: Omit<ComponentProps<typeof PlacesOnMap>, 'held'> & { outline: WorldMapOutline }) {
  const held = useHeldMap(world, outline)
  if (!held) return null
  return <PlacesOnMap world={world} held={held} {...props} />
}

export function WorldMapView({
  atlas,
  world,
  mapId,
  initialTarget = null,
  initialStampNpc = null,
  onConsumeStamp,
  inside, onMap, creation,
  onStart,
  flushRef,
  workKey
}: {
  world: string
  mapId: string
  atlas?: WorldOutlines
  initialTarget?: AtlasTarget | null
  initialStampNpc?: WorldNpc | null
  onConsumeStamp?: () => void
  inside: string | null
  onMap: (map: string, inside: string | null, target: AtlasTarget | null) => void
  creation?: AtlasCreation
  onStart?: (place: string) => void
  flushRef?: MutableRefObject<(() => Promise<void>) | null>
  /** Names its unsaved changes for its host, which asks about them before showing something else (`leaveKey`). */
  workKey?: string
}) {
  return (
    <WorldMapLoad atlas={atlas} world={world} mapId={mapId} layer="template">
      {(_map, use, data, uses, outline) => (
        <HeldPlacesOnMap
          key={`${world}/${mapId}/${inside ?? ''}`}
          world={world}
          outline={outline}
          inside={inside} onMap={onMap} creation={creation}
          source={use} uses={uses}
          data={data}
          initialTarget={initialTarget}
          initialStampNpc={initialStampNpc}
          onConsumeStamp={onConsumeStamp}
          onStart={onStart}
          flushRef={flushRef}
          workKey={workKey}
        />
      )}
    </WorldMapLoad>
  )
}
