import { StudioWork } from '../work/StudioWork'
import { GraphSaveBar } from '../nodeGraph/GraphSaveBar'
import { openEntry } from '../../lib/library'
import { useEffect, useState, useMemo, type MouseEvent } from 'react'
import { useStore } from 'zustand'
import {
  Box,
  Cable,
  Check,
  Compass,
  FileUp,
  FolderPlus,
  Grid,
  ImagePlus,
  Layers,
  Layers3,
  Maximize2,
  Mountain,
  Plus,
  RotateCw,
  Skull,
  Sparkles,
  Trash2,
  Waves,
  Workflow,
  Zap
} from 'lucide-react'
import {
  changeLayer,
  findLayer,
  mapBounds,
  mapObjects,
  mapThingOf,
  moveLayer,
  newGroup,
  mapCenter,
  newCreatureSpawner,
  mapThingKey,
  PROP_THING,
  SPAWNER_THING,
  TRIGGER_THING,
  withoutThingLinks,
  type MapData,
  type MapLayer,
  type MapLayerData,
  type MapMeta,
  type MapSpace,
  type ObjectLayerData,
  type CreatureSpawner,
  type Wire
} from '@shared/maps'
import { movedForm, type Point } from '@shared/shapes'
import type { ComponentDef } from '@shared/game/core'
import { newTrigger, triggerSignalDef } from '@shared/game/triggers'
import { showName } from '@shared/ids'
import { TerrainShareBar, TerrainShareText } from './TerrainShares'
import type { StoredMapObject } from '@shared/game/mapObjects'
import { useCollisionTypes } from '../game/useCollisionTypes'
import { useGameCatalog } from '../game/useGameCatalog'
import { withCellEdit } from '@shared/game/cells/mapCellEdits'
import type { KindScreenProps } from '../../registries/kinds'
import {
  Button,
  EmptyState,
  EntryHeader,
  LoadingScreen,
  askText,
  openMenu,
  Popover,
  type MenuEvent,
  type MenuItem
} from '../ui'
import {
  CanvasLayerList,
  CanvasStoreContext,
  StudioSlateButtonRow,
  StudioToolRail,
  createCanvasStore,
  useCanvasToolController,
  ToolOptionsSlate,
  type CanvasLayerState
} from '../canvasEditor'
import '../../extensions/registerBuiltins'
import { GraphCanvasSlate, GraphSlateStackProvider } from '../nodeGraph'
import { swallowNextContextMenu } from '../../lib/contextMenuSwallow'
import { engine } from '../../lib/ipc'
import { failed } from '../../lib/notify'
import { useLive } from '../../lib/useLive'
import { StudioItemHeader } from '../studio/StudioItemHeader'
import { tagSuggestions } from '../studio/tagCounts'
import { entryMenuAt } from '../../views/data/entryMenu'
import { useCompendiumList } from '../dnd/useCompendiumList'
import { OnLiveMap } from './HeldLayers'
import { PicturePanel } from './PicturePanel'
import { pickObjectLayer, pickPictureLayer } from './addImageLayer'
import { placedPropActions, type PlacedPropOps } from './placedPropActions'
import { ANY_STATE, deleteKeys, SAVE_KEY, undoKeys, useKeyActions } from '../../store/keybinds'
import { ObjectPanel } from './ObjectPanel'
import { EntranceOverlay, type EntranceCanvas } from './EntrancePointPicker'
import { PassageEditor, PassagePickBar, withReturnPassageObject } from './PassageEditor'
import { PointPreview } from './pointPreview'
import { PassagePiece } from '@shared/game/components/world/Passage'
import { toast } from '../../store/toasts'
import { useEscapeLayer } from '../../lib/escape'
import { chooseMapFile } from './importMapFile'
import { useOpenedOnce } from '../../lib/useOpenedOnce'
import { useMapPictures } from './useMapPictures'
import { useHeldMapOf } from './useMap'
import { trimmedTo } from '@shared/mapLayers/trim'
import { MAP_LENS, useHeldDraft } from './useHeldDraft'
import { useUnsavedMap } from './useUnsavedMap'
import { LiveMapCanvas } from './studio/LiveMapCanvas'
import { ChunkGridOverlay } from './studio/ChunkGridOverlay'
import { MapRecipeSlate } from './studio/MapRecipeSlate'
import { MapOverviewEditor } from './studio/MapOverviewEditor'
import { MapSizeSlate } from './studio/MapSizeSlate'
import { StudioMapGenerator } from './studio/StudioMapGenerator'
import { DraftSaveState, StudioMapHistory, StudioMapReadout } from './studio/StudioMapReadout'
import { StudioMapTopBar } from './studio/StudioMapTopBar'
import { MapBusyOverlay } from './studio/MapBusyOverlay'
import { studioMapButtons } from './studio/studioMapButtons'
import { useStudioMap } from './studio/useStudioMap'
import type { HeldMap } from '@shared/mapLayers'
import { mapImageContext, useRegisterImageContext } from '../../lib/imagePromptContext'
import { ReplacedCellMarks } from './tools/layers/ReplacedCellMarks'
import { MapOutliner } from './outliner/MapOutliner'
import type { OutlineGroup } from './outliner/useSpaceOutline'
import { TilesetManagerPanel } from './TilesetManagerModal'
import type { MapStudioToolContext } from './tools/MapStudioTool'
import { changeSpaceLayers, mapLayerHolding, mapSpace, mapSpaces, withMapSpace } from '@shared/mapLayers/completeMap'
import { grownToHold } from '@shared/mapLayers/grownToHold'
import { MapLayerSwitcher } from './MapLayerSwitcher'
import { MAP_STUDIO_TOOLS, placedProp, stampSize, type AnyMapTool } from './tools/MapTool'
import { PropThumb } from './PropThumb'
import { mergeToolPalettes } from './tools/toolPalette'
import type { CellChange } from '@shared/game/cellEdits'
import { cellMenuItems, TEMPLATE_LOSS_NOTE } from './tools/cellTools'
import { ImportCellReviewBar, useImportCellReview } from './ImportCellReview'
import { MapReviewStrip } from './MapReviewStrip'
import { MapCellsDrawing } from './cells/MapCellsDrawing'
import { AddPredefinedObjectPanel } from './AddPredefinedObjectModal'
import { PlaceSpawnerPanel } from './PlaceSpawnerModal'
import { SpawnerInspector } from './SpawnerInspector'
import { WorldTriggerInspector } from './WorldTriggerInspector'
import { WireCard, wireLabel, outputs } from '../worlds/mapLayers/WireCard'
import { wiringTabs } from '../worlds/mapLayers/ThingWiring'
import { groupActions, linkableThing, removeThings } from './things'
import {
  BuildPaletteDock,
  type BuildPaletteCategory,
  type BuildPaletteItem
} from './BuildPaletteDock'

/** Map Studio on one map, held a chunk at a time (`held`); `source` is the map without its chunks. */
function MapEditor({ source, held }: { source: MapData; held: HeldMap }) {
  const saved = useHeldDraft(source, held, MAP_LENS, (_map, edit) => engine('maps.saveParts', { edit }))
  const mapList = useLive<MapMeta[]>(() => engine('maps.list'), 'maps.changed', [])
  const mapTagSuggestions = useMemo(() => tagSuggestions(mapList ?? []), [mapList])
  const [importFile, setImportFile] = useState<string | null>(null)
  const review = importFile !== null
  const draft = saved.draft
  useUnsavedMap(saved, { name: draft.name, partOf: [{ kind: 'map', id: source.id }] })
  const cellLossesOf = ({ removed, made, keepsOwners, parentOf }: CellChange) => engine('maps.cellLosses', { map: source.id, change: { removed, made, keepsOwners, parentOf } })
  // Everything Map Studio shares with World Studio; here it edits the map template itself.
  const studio = useStudioMap<MapData>({
    saved,
    held,
    lens: MAP_LENS,
    place: `map.${source.id}`,
    target: { kind: 'blueprint', map: source.id },
    grown: grownToHold
  })
  const {
    space,
    spaceId,
    latestSpace,
    begin,
    live,
    change,
    commit,
    history,
    activeTileLayer,
    activeTilesetId,
    setActiveLayerId,
    addTileLayer,
    pickTileset,
    terrainCatalog,
    tilesetsOpen,
    setTilesetsOpen
  } = studio
  /** The space worked on changed, as an undo step. */
  const changeSpace = (edit: (space: MapSpace) => MapSpace) => change((current) => studio.inSpace(current, edit))
  /** The space worked on changed as its own distinct undo step. */
  const commitSpace = (edit: (space: MapSpace) => MapSpace, label?: string) => commit((current) => studio.inSpace(current, edit), label)
  /** The space worked on changed, joining the undo step begun last. */
  const liveSpace = (edit: (space: MapSpace) => MapSpace) => live((current) => studio.inSpace(current, edit))
  const [selected, setSelected] = useState<string | null>(null)

  // Visual Build Catalog slate category & ToolOptionsSlate reopen counter
  const [paletteCat, setPaletteCat] = useState<string | null>(null)
  const [toolSlateReopen, setToolSlateReopen] = useState(0)

  const libraryObjects: StoredMapObject[] = useLive(() => engine('mapObjects.list'), 'mapObjects.changed') ?? []
  const { refs: monsters } = useCompendiumList('monster')

  const canvasStore = useMemo(
    () =>
      createCanvasStore({
        editorId: `map-template.${source.id}`,
        initialLayers: [
          { id: 'triggers', label: 'Triggers', visible: true, locked: false, opacity: 1, order: 4, color: 'var(--color-accent)' },
          { id: 'markers', label: 'Spawners', visible: true, locked: false, opacity: 1, order: 3, color: 'var(--color-alert)' },
          { id: 'props', label: 'Props', visible: true, locked: false, opacity: 1, order: 2, color: 'var(--color-secondary-ink)' },
        ] satisfies CanvasLayerState[]
      }),
    [source.id]
  )
  const overlayLayers = useStore(canvasStore, (s) => s.layers)
  const overlayById = useMemo(() => {
    const map: Record<string, CanvasLayerState> = {}
    for (const l of overlayLayers) map[l.id] = l
    return map
  }, [overlayLayers])

  const showProps = overlayById.props?.visible ?? true
  const lockProps = overlayById.props?.locked ?? false
  const showMarkers = overlayById.markers?.visible ?? true
  const lockMarkers = overlayById.markers?.locked ?? false
  const showTriggers = overlayById.triggers?.visible ?? true
  const lockTriggers = overlayById.triggers?.locked ?? false

  // Tool & slate states (every toolbar editor opens a proper GraphCanvasSlate — zero modals!)
  type MapSlateId = 'layers' | 'catalog'
  const [openSlates, setOpenSlates] = useState<MapSlateId[]>([])
  const toggleSlate = (slate: MapSlateId) =>
    setOpenSlates((prev) => (prev.includes(slate) ? prev.filter((s) => s !== slate) : [...prev, slate]))
  const ensureSlateOpen = (slate: MapSlateId) =>
    setOpenSlates((prev) => (prev.includes(slate) ? prev : [...prev, slate]))
  const [isDrawerExpanded, setIsDrawerExpanded] = useState(false)
  const [passagePick, setPassagePick] = useState<{
    objectId: string
    sourceName: string
    sourceLayerId: string
    targetLayerId: string
    twoWay: boolean
  } | null>(null)
  const [entranceZoom, setEntranceZoom] = useState<number | null>(null)
  useEscapeLayer(Boolean(passagePick), () => setPassagePick(null))
  const [addObjectAt, setAddObjectAt] = useState<Point | null>(null)
  const [addSpawnerAt, setAddSpawnerAt] = useState<Point | null>(null)
  const [selectedSpawnerId, setSelectedSpawnerId] = useState<string | null>(null)
  const [selectedTriggerId, setSelectedTriggerId] = useState<string | null>(null)
  const [wire, setWire] = useState<Wire | null>(null)
  const latest = saved.latest

  const layer = selected ? findLayer(draft.layers, selected) : null
  const object = layer?.kind === 'object' ? layer : null
  const picture = layer?.kind === 'image' ? layer : null
  const selectedSpawner = space?.spawners?.find((s) => s.id === selectedSpawnerId) ?? null
  const selectedTrigger = space?.triggers?.find((t) => t.id === selectedTriggerId) ?? null
  const propList = useMemo(() => mapObjects(space?.layers ?? []), [space?.layers])

  // How much of the whole map each terrain group covers, as saved (the window holds only the chunks in view).
  const terrainStats = useLive(async () => (spaceId ? engine('maps.terrainShares', { id: source.id, layer: spaceId }) : null), 'maps.changed', [source.id, spaceId])
  const draftSubjects = useMemo(() => [source.id], [source.id])

  const sizeText = space ? `${mapBounds(space).w}×${mapBounds(space).h} px` : null
  const mapContext = useMemo(() => {
    const layerNames = draft.layers.map((l) => l.name).filter(Boolean)
    const fields: { label: string; text: string }[] = [...(sizeText ? [{ label: 'Map size', text: sizeText }] : [])]
    if (layerNames.length) fields.push({ label: 'Layers', text: layerNames.slice(0, 10).join(', ') })
    if (object) {
      fields.push({ label: 'Prop Template', text: object.name || 'Map Prop' })
    }
    return mapImageContext(showName(draft.name) || 'Map Blueprint', fields)
  }, [draft.name, sizeText, draft.layers, object])
  useRegisterImageContext(mapContext)

  const handleUpdateSpawner = (next: CreatureSpawner) =>
    changeSpace((s) => ({ ...s, spawners: (s.spawners ?? []).map((one) => (one.id === next.id ? next : one)) }))
  const handleDeleteSpawner = (id: string) => {
    setSelectedSpawnerId(null)
    commitSpace((s) => ({ ...s, spawners: (s.spawners ?? []).filter((one) => one.id !== id) }), 'Delete spawner')
  }
  const handleMoveSpawner = (id: string, at: Point) =>
    commitSpace((s) => ({ ...s, spawners: (s.spawners ?? []).map((one) => (one.id === id ? { ...one, at } : one)) }), 'Move spawner')

  const setLayer = (next: MapLayer) => change((cur) => ({ ...cur, layers: changeLayer(cur.layers, next.id, () => next) }))
  const setObject = (next: ObjectLayerData) => setLayer(next)

  const deleteObject = (id: string) => {
    setSelected((s) => (s === id ? null : s))
    const key = mapThingKey(PROP_THING, id)
    commit((cur) => studio.inSpace({ ...cur, layers: changeLayer(cur.layers, id, () => null) }, (s) => withoutThingLinks(s, [key])), 'Delete prop')
  }

  const duplicateObject = (o: ObjectLayerData) => {
    const clone: ObjectLayerData = {
      ...o,
      id: crypto.randomUUID(),
      name: `${o.name || 'Prop Template'} (Copy)`,
      offset: { x: o.offset.x + 32, y: o.offset.y + 32 }
    }
    changeSpace((s) => changeSpaceLayers(s, (list) => [...list, clone]))
    setSelected(clone.id)
  }

  const collisionTypes = useCollisionTypes()
  const gameCatalog = useGameCatalog()
  /** What Map Studio does to a placed prop: its panel and its right-click menu both use these. */
  const propOps = (o: ObjectLayerData): PlacedPropOps => ({
    onChange: setObject,
    onDuplicate: () => duplicateObject(o),
    onDelete: () => deleteObject(o.id),
    onBringToFront: () => commit((cur) => ({ ...cur, layers: moveLayer(cur.layers, o.id, cur.layers.length - 1) }), 'Bring to front'),
    onSendToBack: () => commit((cur) => ({ ...cur, layers: moveLayer(cur.layers, o.id, 0) }), 'Send to back')
  })
  const linkMenuItem = (key: string): MenuItem => ({
    label: 'Link to…',
    icon: <Cable className="h-4 w-4 text-accent" />,
    onSelect: () => tools.selectTool('link', { from: key })
  })
  const propMenu = (o: ObjectLayerData, e: MenuEvent) =>
    openMenu(e, o.name || 'Prop', [linkMenuItem(mapThingKey(PROP_THING, o.id)), ...placedPropActions(o, propOps(o), collisionTypes)])
  const [picked, setPicked] = useState<string[]>([])
  const selectSingleProp = (id: string | null) => {
    setSelected(id)
    setSelectedSpawnerId(null)
    setSelectedTriggerId(null)
    setPicked(id ? [mapThingKey(PROP_THING, id)] : [])
  }
  const selectSingleSpawner = (id: string | null) => {
    setSelected(null)
    setSelectedSpawnerId(id)
    setSelectedTriggerId(null)
    setPicked(id ? [mapThingKey(SPAWNER_THING, id)] : [])
  }
  const selectSingleTrigger = (id: string | null) => {
    setSelected(null)
    setSelectedSpawnerId(null)
    setSelectedTriggerId(id)
    setPicked(id ? [mapThingKey(TRIGGER_THING, id)] : [])
  }
  const handleSelectionChange = (keys: string[]) => {
    setPicked(keys)
    if (keys.length === 1 && keys[0]) {
      const { type, id } = mapThingOf(keys[0])
      setSelected(type === PROP_THING ? id : null)
      setSelectedSpawnerId(type === SPAWNER_THING ? id : null)
      setSelectedTriggerId(type === TRIGGER_THING ? id : null)
    } else {
      setSelected(null)
      setSelectedSpawnerId(null)
      setSelectedTriggerId(null)
    }
  }
  const removeGroup = (keys: string[]) => {
    begin('Delete')
    liveSpace((s) => removeThings(s, keys))
    setPicked([])
    setSelected(null)
    setSelectedSpawnerId(null)
    setSelectedTriggerId(null)
  }
  const pieceSources = useMemo(
    () =>
      new Map<string, ComponentDef[]>([
        ...propList.map((o): [string, ComponentDef[]] => [mapThingKey(PROP_THING, o.id), o.comps ?? []]),
        ...(space?.triggers ?? []).map((t): [string, ComponentDef[]] => [mapThingKey(TRIGGER_THING, t.id), [triggerSignalDef(t)]])
      ]),
    [propList, space?.triggers]
  )
  const piecesOf = (key: string) => pieceSources.get(key) ?? []
  const nameOf = (key: string) => studio.toolHost.linkName(key)
  const startWire = (from: string, to: string) =>
    setWire({
      id: crypto.randomUUID(),
      from,
      to,
      signal: outputs(piecesOf(from))[0]?.signal ?? '',
      act: { type: 'signal', signal: '' }
    })
  const saveWire = (next: Wire) =>
    commitSpace((s) => {
      const links = s.links ?? []
      return { ...s, links: links.some((l) => l.id === next.id) ? links.map((l) => (l.id === next.id ? next : l)) : [...links, next] }
    }, 'Save wire')
  const unlinkWire = (id: string) =>
    commitSpace((s) => ({ ...s, links: (s.links ?? []).filter((l) => l.id !== id) }), 'Remove wire')
  const linkFocus = [
    ...picked,
    ...(selected ? [mapThingKey(PROP_THING, selected)] : []),
    ...(selectedTriggerId ? [mapThingKey(TRIGGER_THING, selectedTriggerId)] : [])
  ]
  const linkMenu = (e: MouseEvent, link: Wire) =>
    openMenu(e, `${nameOf(link.from)} → ${nameOf(link.to)}`, [
      { label: 'Edit wire', icon: <Cable />, onSelect: () => setWire(link) },
      { label: 'Remove link', icon: <Trash2 />, danger: true, onSelect: () => unlinkWire(link.id) }
    ])
  const linkPropsFor = (key: string) => ({
    thing: key,
    links: space?.links ?? [],
    name: nameOf,
    piecesOf,
    onStartLink: () => tools.selectTool('link', { from: key }),
    onEdit: setWire,
    onUnlink: unlinkWire
  })
  const wiring = (key: string, comps: ComponentDef[], onComps: (next: ComponentDef[]) => void) =>
    wiringTabs({ ...linkPropsFor(key), comps, onComps })
  const groupMenu = (e: MenuEvent, keys: string[]) =>
    openMenu(e, `${keys.length} selected`, [
      ...(keys.length === 2 && keys.every(linkableThing)
        ? [{ label: `Link ${nameOf(keys[0]!)} → ${nameOf(keys[1]!)}`, icon: <Cable />, onSelect: () => startWire(keys[0]!, keys[1]!) }]
        : []),
      ...groupActions(keys, { onDelete: removeGroup, onClear: () => setPicked([]) })
    ])

  const usage = useLive(async () => {
    const id = source.id
    try {
      return { id, worlds: await engine('worlds.usingMap', { id }) }
    } catch (error) {
      failed('Could not check blueprint usage')(error)
      return { id, worlds: null }
    }
  }, 'worlds.changed', [source.id])
  const usedBy = usage?.id === source.id ? usage.worlds : null

  const addPicture = (at?: Point) =>
    void pickPictureLayer(at)
      .then((layer) => layer && changeSpace((s) => changeSpaceLayers(s, (list) => [...list, layer])))
      .catch(failed('Could not add the picture'))

  /** Adds `layer` to the space worked on (on top when `top`). */
  const addToSpace = (layer: MapLayer, top: boolean) => changeSpace((s) => changeSpaceLayers(s, (list) => (top ? [layer, ...list] : [...list, layer])))

  const addGroup = () =>
    askText('New layer group', 'Name', '', async (name) => {
      if (name.trim()) addToSpace(newGroup(name.trim()), false)
    })

  /** The map layer worked on (the space shown). */
  const changedLayer = studio.mapLayer
  /** Works on a map layer, looked at where it was last. */
  const goToMapLayer = (to: MapLayerData) => {
    if (to.id === spaceId) return
    studio.goTo(to)
  }
  const addMapLayer = () => studio.addMapLayer()

  /** Escape: leaves the active tool. */
  const cancelActiveMode = () => {
    tools.disarm()
  }

  // Tools read the space worked on as held now (chunks read since the editor last drew are in it) and change it from that.
  const toolCtx: MapStudioToolContext = {
    ...studio.toolHost,
    get map() {
      return latestSpace()
    },
    applyCellEdit: (edit, label) => commit((cur) => withCellEdit(cur, edit), label),
    lossesOf: cellLossesOf,
    lossNote: TEMPLATE_LOSS_NOTE,
    libraryObjects,
    monsters,
    placeProps: (placements, more) => {
      const created = placements.map(placedProp)
      const last = created[created.length - 1]
      if (!last) return []
      if (!more) begin()
      liveSpace((s) => changeSpaceLayers(s, (list) => [...list, ...created]))
      if (!more) {
        selectSingleProp(last.id)
      }
      return created.map((o) => mapThingKey(PROP_THING, o.id))
    },
    placeSpawners: (list, more) => {
      const created = list.map((s) => newCreatureSpawner(s.monster, s.at))
      const last = created[created.length - 1]
      if (!last) return []
      if (!more) begin()
      liveSpace((s) => ({ ...s, spawners: [...(s.spawners ?? []), ...created] }))
      if (!more) {
        selectSingleSpawner(last.id)
      }
      return created.map((s) => mapThingKey(SPAWNER_THING, s.id))
    },
    removeThings: (keys, more) => {
      if (!more) begin('Delete')
      liveSpace((s) => removeThings(s, keys))
      setSelected(null)
      setSelectedSpawnerId(null)
      setSelectedTriggerId(null)
    },
    askObjectAt: setAddObjectAt,
    askSpawnerAt: setAddSpawnerAt,
    addCustomProp: () =>
      void pickObjectLayer(mapCenter(latestSpace()))
        .then((made) => {
          if (!made) return
          commitSpace((s) => changeSpaceLayers(s, (list) => [...list, made]), 'Add prop')
          selectSingleProp(made.id)
        })
        .catch(failed('Could not add the custom prop')),
    addTrigger: (shape) => {
      const trigger = newTrigger(shape, { name: 'Trigger Zone', fires: 'enter' })
      commitSpace((s) => ({ ...s, triggers: [...(s.triggers ?? []), trigger] }), 'Add trigger')
      selectSingleTrigger(trigger.id)
    },
    pickTrigger: (id) => {
      if (showTriggers && !lockTriggers) selectSingleTrigger(id)
    },
    openWire: startWire,
    openGenerator: () => studio.openGenerator(),
    trim: {
      ...studio.trimHost,
      // A template has no doors and nobody on it: those are a world's.
      fixed: async () => [],
      standing: () => [],
      cut: (area) => {
        const { space: id } = latestSpace()
        begin('Trim map')
        saved.change((map) => trimmedTo(map, id, area))
      }
    },
    generate: studio.generateHost,
    pickTool: (id, opts) => tools.selectTool(id, opts),
    isActive: (id) => tools.activeToolId === id,
    letGo: () => {
      swallowNextContextMenu()
      tools.letGo()
    }
  }
  const tools = useCanvasToolController<MapStudioToolContext, AnyMapTool>(MAP_STUDIO_TOOLS, toolCtx, {
    keysEnabled: !review,
    place: `map.${source.id}`
  })
  studio.bindTilesetListener((ts) => tools.updateOptions((tool, opts) => tool.tilesetPicked(ts, opts)))
  useKeyActions(
    [
      ...tools.keys,
      ...undoKeys(history),
      { id: SAVE_KEY, state: ANY_STATE, run: () => void saved.flush() },
      ...deleteKeys(
        picked.length > 1
          ? () => removeGroup(picked)
          : object
            ? propOps(object).onDelete
            : selectedTrigger
              ? () => {
                  const key = mapThingKey(TRIGGER_THING, selectedTrigger.id)
                  setSelectedTriggerId(null)
                  commitSpace((s) => withoutThingLinks({ ...s, triggers: (s.triggers ?? []).filter((t) => t.id !== selectedTrigger.id) }, [key]), 'Delete trigger')
                }
              : selectedSpawner
                ? () => handleDeleteSpawner(selectedSpawner.id)
                : null
      )
    ],
    [tools.keyState],
    !review
  )
  const cellLook = review ? 'cells' : (tools.activeTool?.cellLook ?? 'clear')
  // While a file's import is reviewed, the canvas shows it over the map, with its cells and the old ones it replaces.
  const importReview = useImportCellReview(saved.latest, importFile)
  useEscapeLayer(review, () => setImportFile(null))
  const shownMap = importReview.preview?.map ?? draft
  /** The space on the canvas: the one worked on, or, in an import's preview, its map layer of that id (else its first). */
  const shownCanvas = useMemo(() => {
    if (shownMap === draft) return space
    const own = mapSpaces(shownMap)
    const id = (own.find((l) => l.id === spaceId) ?? own[0])?.id
    return id ? mapSpace(shownMap, id) : null
  }, [shownMap, draft, space, spaceId])
  const activeTool = tools.activeTool
  const activeProps = activeTool ? tools.propsOf(activeTool) : null
  const stampHeld = activeTool && activeProps ? activeTool.stampPlacement(activeProps.opts) : null
  const hasActiveCanvasMode = tools.busy

  // Picking a tool with its own catalog section shows that section.
  useEffect(() => {
    if (!activeTool || !activeProps) return
    const section = activeTool.palette(activeProps)
    if (!section) return
    setPaletteCat(section.category.id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTool?.id])

  useEscapeLayer(
    hasActiveCanvasMode || object !== null || picture !== null || selectedSpawner !== null || selectedTrigger !== null,
    () => {
      if (hasActiveCanvasMode) {
        cancelActiveMode()
        return
      }
      setSelected(null)
      setSelectedSpawnerId(null)
      setSelectedTriggerId(null)
    }
  )

  const mapMenu = (e: MouseEvent, at: Point) =>
    openMenu(e, `${showName(draft.name)} (Blueprint)`, [
      { label: 'Run Map Mutator…', icon: <Sparkles />, onSelect: () => studio.setMutateOpen(true) },
      { label: 'Generate…', icon: <Sparkles />, onSelect: () => studio.setGenerateOpen(true) },
      { label: 'Graph editor', icon: <Workflow />, onSelect: () => studio.openGenerator() },
      { label: 'Map size & grid…', icon: <Maximize2 />, onSelect: () => studio.setSizeOpen(true) },
      { label: 'Place Prop Template here', icon: <Box />, onSelect: () => setAddObjectAt(at) },
      { label: 'Draw Trigger Zone', icon: <Zap className="text-accent" />, hint: 'T', onSelect: () => tools.selectTool('trigger') },
      { label: 'Place Spawner Marker here', icon: <Skull className="text-alert" />, onSelect: () => setAddSpawnerAt(at) },
      { separator: true, label: '' },
      { label: 'Add picture layer here', icon: <ImagePlus />, onSelect: () => addPicture(at) },
      { label: 'New layer group', icon: <FolderPlus />, onSelect: addGroup },
      ...(space ? cellMenuItems(space, tools, at) : [])
    ])

  // Edits not saved yet are saved first, so the import never meets them later.
  const importInto = () => void saved.flush().then(chooseMapFile).then(file => {
    if (file) setImportFile(file)
  }).catch(failed('Could not import the map'))

  // Sims-style Expandable Bottom Visual Build Catalog categories & items (100% Blueprint Map Editor focused!)
  // Tools work on a space: a map with no map layer has none to show.
  const toolSections = space ? mergeToolPalettes(tools.tools.flatMap((tool) => tool.palette(tools.propsOf(tool)) ?? [])) : []
  const buildCategories: BuildPaletteCategory[] = [
    ...toolSections.map((s) => s.category),
    { id: 'generate', label: 'Generate', icon: <Sparkles /> }
  ]
  const shownCategory = paletteCat ?? buildCategories[0].id
  const shownSection = toolSections.find((s) => s.category.id === shownCategory) ?? null

  // Generate & Media quick cards (the editor's own section of the catalog)
  const generateItems: BuildPaletteItem[] = [
      {
        id: 'gen-tray',
        label: 'Generator',
        badge: 'PROC',
        description: 'Open full Procedural Map Generator with seed, biome, island, and dungeon controls.',
        active: studio.generator !== null,
        art: <Sparkles className="h-7 w-7 text-accent" />,
        onPick: () => studio.openGenerator()
      },
      {
        id: 'gen-archipelago',
        label: 'Archipelago',
        badge: 'SEA',
        description: 'Generate an island chain surrounded by ocean, at any size.',
        art: <Waves className="h-7 w-7 text-tint-cyan" />,
        onPick: () => tools.selectTool('generate', { recipe: 'builtin:overworld:archipelago' })
      },
      {
        id: 'gen-stamped',
        label: 'Continent',
        badge: 'LAND',
        description: 'Generate a continent, at any size.',
        art: <Mountain className="h-7 w-7 text-ok" />,
        onPick: () => tools.selectTool('generate', { recipe: 'builtin:overworld:stamped' })
      },
      {
        id: 'gen-dungeon',
        label: 'Dungeon',
        badge: 'BSP',
        description: 'Generate a procedural dungeon rooms & corridors blueprint.',
        art: <Compass className="h-7 w-7 text-warn" />,
        onPick: () => tools.selectTool('generate', { recipe: 'builtin:dungeon:standard' })
      },
      {
        id: 'gen-tile-layer',
        label: '+ Tile Layer',
        description: 'Add a new blank paintable tile layer on top.',
        art: <Grid className="h-7 w-7 text-secondary-ink" />,
        onPick: addTileLayer
      },
      {
        id: 'gen-image-layer',
        label: '+ Picture',
        description: 'Place an illustrated map artwork or reference overlay layer.',
        art: <ImagePlus className="h-7 w-7 text-tint-cyan" />,
        onPick: () => addPicture()
      },
      {
        id: 'gen-import',
        label: 'Import Tiled',
        badge: 'TMJ',
        description: 'Import an existing Tiled .tmj map & tileset directly into this blueprint.',
        art: <FileUp className="h-7 w-7 text-accent" />,
        onPick: importInto
      }
  ]

  const buildItems = shownSection ? shownSection.items : generateItems
  const buildControls = shownSection?.controls ? <div className="flex flex-wrap items-center gap-1.5">{shownSection.controls}</div> : undefined
  const buildTrailing = shownSection?.trailing

  const outlineAdds: MenuItem[] = [
    { label: 'Tile layer over the ground', hint: 'Tiles painted on top of the ground (roads, details), leaving the ground as it is', icon: <Grid />, onSelect: addTileLayer },
    { label: 'Picture layer', hint: 'A picture laid over the map: a reference to trace, or painted art', icon: <ImagePlus />, onSelect: () => addPicture() },
    { label: 'Group', hint: 'A folder to keep layers together', icon: <FolderPlus />, onSelect: addGroup }
  ]
  const pickGroup = (one: (id: string) => void) => (g: OutlineGroup) => {
    setSelected(null)
    setSelectedSpawnerId(null)
    setSelectedTriggerId(null)
    setPicked(g.things)
    if (g.ids.length === 1 && g.ids[0]) one(g.ids[0])
  }

  const leftPanel = (
    <MapOutliner
      map={draft}
      current={changedLayer?.id ?? null}
      place={`mapStudio.outline.${draft.id}`}
      active={activeTileLayer?.id ?? null}
      picked={picked}
      onLayer={(id) => {
        const picked = findLayer(draft.layers, id)
        // A layer of another map layer goes to that map layer, as the map layer switcher does.
        const holding = mapLayerHolding(draft.layers, id)
        if (holding && holding.id !== spaceId) studio.goTo(holding)
        if (picked?.kind === 'tiles') {
          setActiveLayerId(id)
        } else if (picked && picked.kind === 'image') {
          setSelected(id)
          setSelectedSpawnerId(null)
        }
      }}
      onChangeLayers={(layers) => change({ ...draft, layers })}
      props={{
        onPick: pickGroup(setSelected),
        onMenu: (e, g) => {
          const one = g.ids.length === 1 ? propList.find((o) => o.id === g.ids[0]) : undefined
          if (one) propMenu(one, e)
          else groupMenu(e, g.things)
        }
      }}
      spawners={{
        onPick: pickGroup(setSelectedSpawnerId),
        onMenu: (e, g) => groupMenu(e, g.things)
      }}
      adds={outlineAdds}
      aside={
        <Popover
          side="bottom"
          align="end"
          title="Overlays"
          trigger={
            <span title="Overlays" className="grid h-6 w-6 place-items-center text-dim hover:text-accent">
              <Layers className="h-3.5 w-3.5" />
            </span>
          }
        >
          <div className="max-h-72 w-60 overflow-y-auto">
            <CanvasLayerList reorderable={false} />
          </div>
        </Popover>
      }
    />
  )

  const rightTitle = object
    ? `Prop · ${object.name || 'Unnamed'}`
    : picture
      ? `Image · ${picture.name || 'Picture'}`
      : selectedTrigger
        ? `Trigger · ${selectedTrigger.name}`
        : selectedSpawner
          ? `Spawner · ${selectedSpawner.name}`
          : 'Blueprint Overview'

  const gridCols = changedLayer?.area.columns ?? 0
  const gridRows = changedLayer?.area.rows ?? 0

  const startPassagePick = (obj: ObjectLayerData) => {
    const existing = (obj.comps ?? []).find((c) => c.type === PassagePiece.type)
    const srcLayer = mapLayerHolding(draft.layers, obj.id)?.id ?? spaceId ?? ''
    const spaces = mapSpaces(draft)
    const initLayer =
      typeof existing?.layer === 'string' && spaces.some((s) => s.id === existing.layer)
        ? existing.layer
        : (spaces.find((s) => s.id !== srcLayer)?.id ?? srcLayer)
    setPassagePick({
      objectId: obj.id,
      sourceName: obj.name,
      sourceLayerId: srcLayer,
      targetLayerId: initLayer,
      twoWay: true
    })
  }

  const commitPassagePick = (arrival: Point) => {
    if (!passagePick) return
    const src = mapObjects(draft.layers).find((o) => o.id === passagePick.objectId)
    if (!src) return setPassagePick(null)
    const targetSpace = mapSpaces(draft).find((s) => s.id === passagePick.targetLayerId)
    const targetTitle = targetSpace?.name ?? 'Floor'
    const prev = (src.comps ?? []).find((c) => c.type === PassagePiece.type)
    const nextDef = {
      ...(prev ?? { type: PassagePiece.type }),
      type: PassagePiece.type,
      mode: 'layer',
      map: '',
      layer: passagePick.targetLayerId,
      place: '',
      world: '',
      arrivalX: Math.round(arrival.x),
      arrivalY: Math.round(arrival.y),
      label: prev?.label ? String(prev.label) : `Go to ${targetTitle}`
    }
    const nextComps = prev
      ? (src.comps ?? []).map((c) => (c === prev ? nextDef : c))
      : [...(src.comps ?? []), nextDef]
    const updatedSrc: ObjectLayerData = { ...src, comps: nextComps }
    if (passagePick.twoWay && passagePick.targetLayerId !== passagePick.sourceLayerId) {
      const withSrc = { ...draft, layers: changeLayer(draft.layers, updatedSrc.id, () => updatedSrc) }
      change(withReturnPassageObject(withSrc, updatedSrc, passagePick.targetLayerId, arrival, passagePick.sourceLayerId))
      toast.info('2-way passage linked', `Linked ${src.name} ⇄ ${targetTitle}.`)
    } else {
      setLayer(updatedSrc)
      toast.info('Passage linked', `Linked ${src.name} → ${targetTitle}.`)
    }
    setPassagePick(null)
  }

  const passagePreview = useMemo(() => {
    if (!passagePick || !gameCatalog || !held) return null
    if (!mapSpaces(draft).some((s) => s.id === passagePick.targetLayerId)) return null
    return new PointPreview(mapSpace(draft, passagePick.targetLayerId), held, gameCatalog)
  }, [passagePick, gameCatalog, held, draft])

  const entranceCanvas = useMemo<EntranceCanvas | null>(() => {
    if (!passagePick || !passagePreview) return null
    return {
      preview: passagePreview,
      spaces: {
        map: draft,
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
  }, [passagePick, passagePreview, draft])

  const rightPanel = object ? (
    <ObjectPanel
      key={object.id}
      object={object}
      layers={draft.layers}
      links={linkPropsFor(mapThingKey(PROP_THING, object.id))}
      entrances={
        <PassageEditor
          object={object}
          map={draft}
          held={held}
          onStartCanvasPick={() => startPassagePick(object)}
          onChange={setLayer}
        />
      }
      isExpanded={isDrawerExpanded}
      onToggleExpand={() => setIsDrawerExpanded((prev) => !prev)}
      {...propOps(object)}
      onClose={() => selectSingleProp(null)}
    />
  ) : selectedTrigger ? (
    <WorldTriggerInspector
      key={selectedTrigger.id}
      trigger={selectedTrigger}
      mapObjects={propList}
      isExpanded={isDrawerExpanded}
      onToggleExpand={() => setIsDrawerExpanded((prev) => !prev)}
      onChange={(next) =>
        changeSpace((s) => ({ ...s, triggers: (s.triggers ?? []).map((t) => (t.id === next.id ? next : t)) }))
      }
      onDelete={() => {
        const key = mapThingKey(TRIGGER_THING, selectedTrigger.id)
        selectSingleTrigger(null)
        commitSpace((s) => withoutThingLinks({ ...s, triggers: (s.triggers ?? []).filter((t) => t.id !== selectedTrigger.id) }, [key]), 'Delete trigger')
      }}
      onClose={() => selectSingleTrigger(null)}
      extraTabs={wiring(mapThingKey(TRIGGER_THING, selectedTrigger.id), [], () => {})}
    />
  ) : picture ? (
    <PicturePanel
      key={picture.id}
      layer={picture}
      onChange={setLayer}
      actions={[
        { label: 'Done', icon: <Check />, onSelect: () => setSelected(null) },
        {
          label: 'Remove',
          icon: <Trash2 />,
          danger: true,
          onSelect: () =>
            change({
              ...draft,
              layers: changeLayer(draft.layers, picture.id, () => null)
            })
        }
      ]}
    />
  ) : selectedSpawner ? (
    <SpawnerInspector
      key={selectedSpawner.id}
      spawner={selectedSpawner}
      isExpanded={isDrawerExpanded}
      onToggleExpand={() => setIsDrawerExpanded((prev) => !prev)}
      onChange={handleUpdateSpawner}
      onDelete={() => handleDeleteSpawner(selectedSpawner.id)}
      onClose={() => setSelectedSpawnerId(null)}
    />
  ) : (
    <div className="flex flex-col gap-3.5 overflow-y-auto p-3 text-[12px]">
      <div className="grid grid-cols-2 gap-1.5 font-data text-[11px]">
        <div className="shell-slate border-l-2 border-l-secondary-ink px-2.5 py-2">
          <div className="font-label text-[9px] caps-8 text-faint">Grid</div>
          <div className="mt-0.5 font-bold text-ink">
            {gridCols}×{gridRows} <span className="font-normal text-dim">({draft.tile.w}px)</span>
          </div>
        </div>
        <div className="shell-slate border-l-2 border-l-accent px-2.5 py-2">
          <div className="font-label text-[9px] caps-8 text-faint">Contents</div>
          <div className="mt-0.5 font-bold text-ink">
            {changedLayer?.layers.length ?? 0} layers
          </div>
        </div>
      </div>

      {terrainStats && (
        <div className="shell-slate flex flex-col gap-1.5 p-2.5">
          <div className="flex items-center justify-between text-[10.5px]">
            <span className="flex items-center gap-1 font-label text-[9.5px] font-bold caps-8 text-dim">
              <Waves className="h-3 w-3 text-tint-cyan" /> Terrain Split
            </span>
            <span className="font-data text-[10.5px] text-ink">
              <TerrainShareText shares={terrainStats} />
            </span>
          </div>
          <TerrainShareBar shares={terrainStats} />
        </div>
      )}

      <div className="grid grid-cols-2 gap-1.5">
        <Button size="sm" variant="secondary" icon={<Sparkles className="h-3.5 w-3.5" />} onClick={() => studio.openGenerator()}>
          Generator
        </Button>
        <Button size="sm" variant="secondary" icon={<FileUp className="h-3.5 w-3.5" />} onClick={importInto}>
          Import Tiled
        </Button>
      </div>

      {/* Picture-First Prop Templates placed on this Blueprint */}
      <div className="flex flex-col gap-2 border-t border-line/35 pt-2.5">
        <div className="flex items-center justify-between">
          <span className="font-label text-[9.5px] font-bold caps-8 text-dim">
            Placed Props ({propList.length})
          </span>
          <button
            type="button"
            onClick={() => {
              setPaletteCat('props')
              ensureSlateOpen('catalog')
            }}
            className="flex items-center gap-0.5 font-label text-[9.5px] font-bold caps-5 text-accent hover:text-ink cursor-pointer"
          >
            <Plus className="h-3 w-3" /> Catalog
          </button>
        </div>
        {propList.length === 0 ? (
          <div className="border border-dashed border-line/45 p-3 text-center text-[11px] text-faint">
            Pick any prop sprite from the bottom Build Catalog to stamp it here, then open Pieces to add components such as Container or Lockable.
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-1.5">
            {propList.map((o) => {
              const compCount = o.comps?.length ?? 0
              return (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => {
                    setSelected(o.id)
                    setSelectedSpawnerId(null)
                  }}
                  className="shell-slate flex items-center gap-2 border-l-2 border-l-accent/60 p-1.5 text-left transition-all hover:-translate-y-0.5 hover:border-l-accent cursor-pointer"
                >
                  <PropThumb image={o.image} name={o.name || 'Prop'} sizeClass="h-8 w-8" />
                  <div className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate font-display text-[11.5px] font-bold text-ink">
                      {o.name || 'Prop'}
                    </span>
                    <span className="truncate font-data text-[9.5px] text-dim">
                      {compCount > 0 ? `${compCount} pieces` : (o.collision ?? 'solid')}
                    </span>
                  </div>
                </button>
              )
            })}
          </div>
        )}
      </div>

    </div>
  )

  const [savingMap, setSavingMap] = useState(false)

  const saveMapNow = async () => {
    setSavingMap(true)
    try {
      await saved.flush()
    } catch (err) {
      failed('Could not save map')(err)
    } finally {
      setSavingMap(false)
    }
  }

  const saveMapCopy = async (name: string) => {
    setSavingMap(true)
    try {
      await saved.flush()
      const copy = await engine('maps.duplicate', { id: draft.id, name })
      openEntry('map', copy.id)
    } catch (err) {
      failed('Could not save map copy')(err)
    } finally {
      setSavingMap(false)
    }
  }

  return (
    <CanvasStoreContext.Provider value={canvasStore}>
    <div className="relative flex min-h-0 flex-1 flex-col gap-2">
      <EntryHeader
        title={
          <StudioItemHeader
            name={draft.name}
            onRename={(name) => commit({ ...draft, name })}
            tags={draft.tags ?? []}
            onTags={(tags) => commit({ ...draft, tags })}
            tagSuggestions={mapTagSuggestions}
          />
        }
        kind={
          !usage ? 'Map Blueprint'
          : !usedBy ? 'Map Blueprint · usage unavailable'
          : usedBy.length
            ? `Map Blueprint · imported by ${usedBy.join(', ')}`
            : 'Map Blueprint · reusable template'
        }
        onMenu={(e) => entryMenuAt(e, 'map', draft.id, draft.name)}
      >
        <StudioWork subjects={draftSubjects} />
        <DraftSaveState saving={saved.saving} />
        <GraphSaveBar
          current={draft.name}
          noun="map"
          canUpdate
          busy={savingMap}
          onUpdate={() => void saveMapNow()}
          onSaveCopy={(name) => void saveMapCopy(name)}
        />
      </EntryHeader>

      <div className="relative min-h-0 flex-1 overflow-hidden border border-line bg-panel">
        <MapBusyOverlay mapId={draft.id} mapName={draft.name} />
        {shownCanvas ? (
          <div
            onContextMenuCapture={(e) => {
              if (hasActiveCanvasMode) {
                e.preventDefault()
                e.stopPropagation()
                tools.letGo()
              }
            }}
            className="relative h-full w-full overflow-hidden"
          >
            {passagePick && (
              <div className="pointer-events-none absolute inset-x-3 top-2.5 z-40 flex justify-center">
                <PassagePickBar
                  sourceName={passagePick.sourceName}
                  targetLabel={mapSpaces(draft).find((s) => s.id === passagePick.targetLayerId)?.name ?? ''}
                  twoWay={passagePick.twoWay}
                  canTwoWay={passagePick.targetLayerId !== passagePick.sourceLayerId}
                  onToggleTwoWay={(twoWay) => setPassagePick((cur) => (cur ? { ...cur, twoWay } : null))}
                  onCancel={() => setPassagePick(null)}
                />
              </div>
            )}

            {entranceCanvas ? (
              <LiveMapCanvas
                key={`map.${draft.id}.passage.${entranceCanvas.preview.map.id}.${entranceCanvas.preview.map.space}`}
                map={entranceCanvas.preview.map}
                held={entranceCanvas.preview.held}
                place={`map.${draft.id}.passage.${entranceCanvas.preview.map.id}.${entranceCanvas.preview.map.space}`}
                onZoom={setEntranceZoom}
                onBlank={({ x, y }) => entranceCanvas.change({ x: Math.round(x), y: Math.round(y) })}
                overlay={<EntranceOverlay canvas={entranceCanvas} zoom={entranceZoom ?? studio.zoom} />}
                className="h-full"
              />
            ) : (
            <div className="relative h-full w-full">
            <LiveMapCanvas
              map={shownCanvas}
              stamp={stampHeld && stampSize(stampHeld)}
              overview={!studio.overviewMode}
              grid={studio.grid}
              held={shownMap === draft ? held : null}
              live={latest}
              place={`map.${draft.id}`}
              focus={studio.focus}
              suspendHits={hasActiveCanvasMode || review || studio.overviewMode}
              onZoom={studio.setZoom}
              triggers={showTriggers ? (space?.triggers ?? []) : []}
              selectedTrigger={selectedTriggerId}
              onPickTrigger={
                lockTriggers
                  ? undefined
                  : (t) => selectSingleTrigger(t.id)
              }
              onMoveTrigger={
                lockTriggers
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
                lockTriggers
                  ? undefined
                  : (id, bounds) =>
                      commitSpace(
                        (s) => ({
                          ...s,
                          triggers: (s.triggers ?? []).map((t) =>
                            t.id === id && t.shape.kind === 'box' ? { ...t, shape: { ...t.shape, ...bounds } } : t
                          )
                        }),
                        'Resize trigger'
                      )
              }
              onTriggerMenu={
                lockTriggers
                  ? undefined
                  : (e, t) =>
                      openMenu(e, t.name, [
                        { label: 'Inspect Trigger', icon: <Zap className="h-4 w-4 text-accent" />, onSelect: () => selectSingleTrigger(t.id) },
                        linkMenuItem(mapThingKey(TRIGGER_THING, t.id)),
                        {
                          label: 'Delete Trigger',
                          icon: <Trash2 className="h-4 w-4 text-alert" />,
                          danger: true,
                          onSelect: () => {
                            const key = mapThingKey(TRIGGER_THING, t.id)
                            if (selectedTriggerId === t.id) setSelectedTriggerId(null)
                            commitSpace((s) => withoutThingLinks({ ...s, triggers: (s.triggers ?? []).filter((x) => x.id !== t.id) }, [key]), 'Delete trigger')
                          }
                        }
                      ])
              }
              spawners={showMarkers ? (space?.spawners ?? []) : []}
              selectedSpawner={selectedSpawnerId}
              onPickSpawner={
                lockMarkers
                  ? undefined
                  : (spawner) => selectSingleSpawner(spawner.id)
              }
              onMoveSpawner={lockMarkers ? undefined : handleMoveSpawner}
              onSpawnerMenu={
                lockMarkers
                  ? undefined
                  : (spawner, e) =>
                      openMenu(e, `${spawner.name} (Marker)`, [
                        { label: 'Rotate 90°', icon: <RotateCw />, onSelect: () => handleUpdateSpawner({ ...spawner, facing: ((spawner.facing ?? 0) + 90) % 360 }) },
                        { label: 'Delete Spawner Marker', icon: <Trash2 />, danger: true, onSelect: () => handleDeleteSpawner(spawner.id) }
                      ])
              }
              selection={review ? undefined : picked}
              onSelection={review ? undefined : handleSelectionChange}
              onSelectionMenu={groupMenu}
              onMoveSelection={studio.moveGroup}
              links={space?.links ?? []}
              linkFocus={linkFocus}
              linkLabel={(link) => wireLabel(link, nameOf, piecesOf)}
              onLinkMenu={linkMenu}
              dragSelects={!review && Boolean(activeTool?.dragSelects)}
              onBlank={() => {
                setSelected(null)
                setSelectedSpawnerId(null)
                setSelectedTriggerId(null)
              }}
              onBlankMenu={hasActiveCanvasMode || review ? undefined : mapMenu}
              underlay={<MapCellsDrawing map={shownCanvas} look={cellLook} />}
              objects={
                review || !showProps || lockProps
                  ? undefined
                  : {
                      selected,
                      onPick: (o) => selectSingleProp(o.id),
                      onMenu: (o, e) => propMenu(o, e),
                      onChange: (id, patch) =>
                        commit((cur) => ({
                          ...cur,
                          layers: changeLayer(cur.layers, id, (l) => ({ ...l, ...patch }) as MapLayer)
                        }), 'Edit prop')
                    }
              }
              overlay={
                <>
                  {review && <ReplacedCellMarks area={mapBounds(shownCanvas)} removed={importReview.preview?.removed ?? []} map={space ?? shownCanvas} />}
                  {!review && activeTool?.showsChunkGrid && (
                    <ChunkGridOverlay
                      activeChunks={studio.activeChunks}
                      tile={shownCanvas.tile}
                      zoom={studio.zoom}
                      stamping={stampHeld !== null}
                      onAddChunk={studio.addChunk}
                    />
                  )}
                  {!review && activeTool && activeProps && <OnLiveMap>{() => activeTool.canvas(activeProps)}</OnLiveMap>}

                </>
              }
              className="h-full"
            />
            {studio.overviewMode && !review && space && (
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
                  onPatchStamp={(patch) => activeProps?.setOpts(patch)}
                  onOpenGenerator={() => studio.setGenerateOpen(true)}
                />
              </div>
            )}
            </div>
            )}

            <div className="pointer-events-none absolute bottom-3 left-3 z-30 flex flex-col items-start gap-1.5">
              {entranceCanvas ? (
                entranceCanvas.spaces && (
                  <MapLayerSwitcher
                    map={entranceCanvas.spaces.map}
                    held={entranceCanvas.preview.held}
                    active={entranceCanvas.preview.map.space}
                    onPick={entranceCanvas.spaces.pick}
                    onAdd={addMapLayer}
                  />
                )
              ) : !review && (
                <MapLayerSwitcher
                  map={draft}
                  held={held}
                  active={spaceId}
                  onPick={goToMapLayer}
                  onAdd={addMapLayer}
                  onRemove={(layer) => studio.removeMapLayer(layer)}
                />
              )}
              <StudioMapReadout studio={studio}>
                {terrainStats && terrainStats.length > 1 && (
                  <>
                    <span className="text-line/70">·</span>
                    <TerrainShareText shares={terrainStats} />
                  </>
                )}
              </StudioMapReadout>
            </div>

            {/* Shared Top Floating Toolbar (same geometry as World Studio) */}
            <StudioMapTopBar
              left={<StudioMapHistory studio={studio} />}
              center={
                <StudioToolRail
                  tools={tools.tools}
                  activeToolId={tools.activeToolId}
                  onSelectTool={(t) => tools.toggleTool(t.id)}
                  onReopenSlate={() => setToolSlateReopen((n) => n + 1)}
                  noticeOf={(t) => t.notice(tools.propsOf(t))}
                  fixOf={(t) => t.fix(tools.propsOf(t))}
                  flyoutOf={(t, close) => t.options(tools.propsOf(t), close)}
                  statusOf={(t) => t.status(tools.propsOf(t))}
                />
              }
              right={
                <StudioSlateButtonRow
                  items={[
                    ...studioMapButtons(studio),
                    {
                      id: 'layers',
                      label: 'Layers',
                      icon: <Layers3 />,
                      badge: draft.layers.length,
                      title: 'Toggle Layers & Outliner Slate',
                      active: openSlates.includes('layers'),
                      group: 'spatial',
                      onClick: () => toggleSlate('layers')
                    },
                    {
                      id: 'catalog',
                      label: 'Catalog',
                      icon: <Box />,
                      title: 'Toggle Tiles, Props & Spawners Catalog Slate',
                      active: openSlates.includes('catalog'),
                      tone: 'cyan',
                      group: 'spatial',
                      onClick: () => toggleSlate('catalog')
                    },
                    {
                      id: 'import',
                      label: 'Import',
                      icon: <FileUp />,
                      title: 'Import Tiled (.tmj) or image map',
                      active: false,
                      group: 'blueprint',
                      onClick: importInto
                    }
                  ]}
                />
              }
            />

            {/* A file's import, under review */}
            {review && (
              <MapReviewStrip>
                <ImportCellReviewBar
                  review={importReview}
                  onCancel={() => setImportFile(null)}
                  onImported={(map) => {
                    // The file replaced the stored map: its outline comes back and only the chunks in view are read again.
                    void engine('maps.outline', { id: map.id })
                      .then((outline) => {
                        if (!outline) return
                        held.refresh(outline.map, outline.layers)
                        saved.reset(outline.map)
                      })
                      .catch(failed('Could not open the imported map'))
                    setImportFile(null)
                    history.clear()
                  }}
                />
              </MapReviewStrip>
            )}

            {/* Dockable, Edge-Snapping, Stackable Slates (sensible side-panel defaults; freely undock/resize/stack) */}
            <GraphSlateStackProvider>
              <ToolOptionsSlate
                key={tools.activeTool?.id ?? ''}
                tool={tools.activeTool}
                props={tools.activeTool ? tools.propsOf(tools.activeTool) : null}
                reopenCount={toolSlateReopen}
              />
              <GraphCanvasSlate
                open={openSlates.includes('layers')}
                storageKey="seven.mapBlueprint.slate.layers.v2"
                defaultDock="left"
                title="Layers"
                shortTitle="Layers"
                tag="LAYERS"
                defaultWidth={310}
                defaultHeight={520}
                minWidth={260}
                anchor="left"
                zIndex={42}
                onClose={() => toggleSlate('layers')}
              >
                <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-bg">{leftPanel}</div>
              </GraphCanvasSlate>

              <GraphCanvasSlate
                open={openSlates.includes('catalog')}
                storageKey="seven.mapBlueprint.slate.catalog.v2"
                defaultDock="left"
                title="Blueprint Catalog (Tiles · Props · Spawners)"
                shortTitle="Catalog"
                tag="CATALOG"
                defaultWidth={380}
                defaultHeight={540}
                minWidth={320}
                anchor="left"
                zIndex={43}
                onClose={() => toggleSlate('catalog')}
              >
                <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-bg">
                  <BuildPaletteDock
                    storageKey="mapBlueprintBuildCatalogHeight"
                    title="Blueprint Catalog"
                    categories={buildCategories}
                    activeCategory={shownCategory}
                    onSelectCategory={setPaletteCat}
                    items={buildItems}
                    controls={buildControls}
                    trailing={buildTrailing}
                    height="expanded"
                    onHeightChange={() => undefined}
                  />
                </div>
              </GraphCanvasSlate>

              <GraphCanvasSlate
                open={tilesetsOpen}
                storageKey="seven.mapBlueprint.slate.tilesets.v2"
                defaultDock="left"
                title="Map Tilesets"
                shortTitle="Tilesets"
                tag="TILESETS"
                defaultWidth={420}
                defaultHeight={520}
                minWidth={320}
                anchor="left"
                zIndex={45}
                onClose={() => setTilesetsOpen(false)}
              >
                <TilesetManagerPanel
                  tilesets={draft.tilesets}
                  layers={draft.layers}
                  defaultTileSize={draft.tile}
                  activeTilesetId={activeTilesetId}
                  onSelectActive={pickTileset}
                  onChange={(tilesets) => commit({ ...draft, tilesets })}
                />
              </GraphCanvasSlate>

              <MapSizeSlate
                studio={studio}
                storageKey="seven.mapBlueprint.slate.canvas.v2"
                tools={tools}
                host={toolCtx}
                onChange={(next) => commit((cur) => withMapSpace(cur, next))}
                onSelectLayer={setSelected}
              />

              <MapRecipeSlate
                use="make"
                open={studio.generateOpen}
                onClose={() => studio.setGenerateOpen(false)}
                studio={studio}
                tools={tools}
                storageKey="seven.mapBlueprint.slate.generate.v1"
                tileset={terrainCatalog.tileset}
                onCleared={() => {
                  setSelected(null)
                  setSelectedSpawnerId(null)
                  setPicked([])
                }}
              />
              <MapRecipeSlate
                use="change"
                open={studio.mutateOpen}
                onClose={() => studio.setMutateOpen(false)}
                studio={studio}
                storageKey="seven.mapBlueprint.slate.mutate.v1"
                tileset={terrainCatalog.tileset}
              />

              <GraphCanvasSlate
                open={Boolean(selectedTrigger || selectedSpawner || selected)}
                storageKey="seven.mapBlueprint.slate.inspector.v2"
                defaultDock="right"
                title={rightTitle}
                shortTitle="Inspector"
                tag="INSPECT"
                defaultWidth={380}
                defaultHeight={560}
                minWidth={320}
                anchor="right"
                zIndex={44}
                onClose={() => {
                  setSelected(null)
                  setSelectedSpawnerId(null)
                  setSelectedTriggerId(null)
                }}
              >
                <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-bg">{rightPanel}</div>
              </GraphCanvasSlate>

              <GraphCanvasSlate
                open={Boolean(addObjectAt)}
                storageKey="seven.mapBlueprint.slate.addObject.v1"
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
                    map={draft}
                    at={addObjectAt}
                    onClose={() => setAddObjectAt(null)}
                    onPlaced={(newObj) => {
                      changeSpace((s) => changeSpaceLayers(s, (list) => [...list, newObj]))
                      setSelected(newObj.id)
                      tools.disarm()
                    }}
                  />
                )}
              </GraphCanvasSlate>

              <GraphCanvasSlate
                open={Boolean(addSpawnerAt)}
                storageKey="seven.mapBlueprint.slate.addSpawner.v1"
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
                    onClose={() => setAddSpawnerAt(null)}
                    onPlaced={(spawner) => {
                      changeSpace((s) => ({ ...s, spawners: [...(s.spawners ?? []), spawner] }))
                      setSelectedSpawnerId(spawner.id)
                      tools.disarm()
                    }}
                  />
                )}
              </GraphCanvasSlate>
            </GraphSlateStackProvider>
          </div>
        ) : (
          <div className="relative flex h-full flex-col items-center justify-center gap-3 overflow-hidden p-6">
            <EmptyState title="Empty Map Blueprint">
              Start with a small blank grid, drop a ship/interior image to align to the grid, generate procedural terrain, or import a Tiled map.
            </EmptyState>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <MapLayerSwitcher map={draft} held={held} active={null} onPick={goToMapLayer} onAdd={addMapLayer} onRemove={(layer) => studio.removeMapLayer(layer)} />
              <Button size="sm" variant="secondary" icon={<Sparkles />} onClick={() => studio.openGenerator()}>
                Generator &amp; Stamps
              </Button>
              <Button size="sm" variant="secondary" icon={<ImagePlus />} onClick={() => setTilesetsOpen(true)}>
                Tilesets
              </Button>
              <Button size="sm" variant="ghost" icon={<FileUp />} onClick={importInto}>
                Import Tiled / Image
              </Button>
            </div>

            <GraphSlateStackProvider>
              <GraphCanvasSlate
                open={tilesetsOpen}
                storageKey="seven.mapBlueprint.slate.tilesets.v2"
                defaultDock="left"
                title="Map Tilesets"
                shortTitle="Tilesets"
                tag="TILESETS"
                defaultWidth={420}
                defaultHeight={520}
                minWidth={320}
                anchor="left"
                zIndex={45}
                onClose={() => setTilesetsOpen(false)}
              >
                <TilesetManagerPanel
                  tilesets={draft.tilesets}
                  layers={draft.layers}
                  defaultTileSize={draft.tile}
                  activeTilesetId={activeTilesetId}
                  onSelectActive={pickTileset}
                  onChange={(tilesets) => commit({ ...draft, tilesets })}
                />
              </GraphCanvasSlate>
            </GraphSlateStackProvider>
          </div>
        )}

        <StudioMapGenerator
          studio={studio}
          tools={tools}
          tileset={terrainCatalog.tileset}
          onCleared={() => {
            setSelected(null)
            setSelectedSpawnerId(null)
            setSelectedTriggerId(null)
            setPicked([])
          }}
        />
      </div>
      {wire && (
        <WireCard
          initial={wire}
          name={nameOf}
          piecesOf={piecesOf}
          close={() => setWire(null)}
          save={(next) => {
            saveWire(next)
            setWire(null)
          }}
        />
      )}
    </div>
    </CanvasStoreContext.Provider>
  )
}

export function MapScreen({ id }: KindScreenProps) {
  const { read, held } = useHeldMapOf(id ?? '')
  const map = read.outline ? read.outline.map : read.outline
  const pictures = useMapPictures(map || null)
  const open = useOpenedOnce(map ? (id ?? null) : null, Boolean(map) && pictures.done >= pictures.total)
  if (!id) return null
  if (read.error) return <EmptyState title="Could not load blueprint">{read.error}</EmptyState>
  if (map === false) return <EmptyState title="Gone">This map no longer exists.</EmptyState>
  if (!map || !held || !open)
    return (
      <LoadingScreen
        title={map ? showName(map.name) : 'map'}
        steps={[
          { label: 'Map Blueprint', done: Boolean(map) },
          {
            label: 'Pictures',
            done: Boolean(map) && pictures.done >= pictures.total,
            detail: map ? `${pictures.done} / ${pictures.total}` : undefined
          }
        ]}
      />
    )
  return <MapEditor key={id} source={map} held={held} />
}
