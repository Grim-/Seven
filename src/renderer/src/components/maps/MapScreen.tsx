import { StudioWork } from '../work/StudioWork'
import { windowWork } from '../../store/work'
import { useEffect, useRef, useState, useMemo, type MouseEvent } from 'react'
import { useStore } from 'zustand'
import {
  Box,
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
  Waves
} from 'lucide-react'
import {
  ANY_ZOOM,
  changeLayer,
  findLayer,
  mapBounds,
  mapObjects,
  moveLayer,
  newGroup,
  mapCenter,
  newCreatureSpawner,
  mapThingKey,
  PROP_THING,
  SPAWNER_THING,
  type MapData,
  type MapLayer,
  type MapLayerData,
  type MapMeta,
  type MapSpace,
  type ObjectLayerData,
  type TileLayerData,
  type CreatureSpawner
} from '@shared/maps'
import type { Point } from '@shared/shapes'
import { showName } from '@shared/ids'
import { useTerrainSource } from './useTerrainSource'
import { TerrainShareBar, TerrainShareText } from './TerrainShares'
import type { StoredMapObject } from '@shared/game/mapObjects'
import { useCollisionTypeDefs, useCollisionTypes } from '../game/useCollisionTypes'
import { useGameCatalog } from '../game/useGameCatalog'
import { withCellEdit } from '@shared/game/cells/mapCellEdits'
import type { KindScreenProps } from '../../registries/kinds'
import {
  Button,
  EmptyState,
  EntryHeader,
  LoadingScreen,
  SaveState,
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
import { useViewPlace } from '../../lib/viewPlace'
import { useData } from '../../store/data'
import { entryMenuAt } from '../../views/data/entryMenu'
import { useCompendiumList } from '../dnd/useCompendiumList'
import { OnLiveMap } from './HeldLayers'
import { PicturePanel } from './PicturePanel'
import { pickObjectLayer, pickPictureLayer } from './addImageLayer'
import { placedPropActions, type PlacedPropOps } from './placedPropActions'
import { deleteKeys, undoKeys, useKeyActions } from '../../store/keybinds'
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
import { LiveMapCanvas } from './studio/LiveMapCanvas'
import { MapMutatorSlate } from './studio/MapMutatorSlate'
import { MapSizeSlate } from './studio/MapSizeSlate'
import { StudioMapGenerator } from './studio/StudioMapGenerator'
import { StudioMapReadout } from './studio/StudioMapReadout'
import { studioMapButtons } from './studio/studioMapButtons'
import { useStudioMap } from './studio/useStudioMap'
import type { HeldMap } from '@shared/mapLayers'
import { chunkKeysNear } from '@shared/mapLayers/chunk'
import { mapImageContext, useRegisterImageContext } from '../../lib/imagePromptContext'
import { paintMade } from '@shared/mapGen/paintMade'
import { reportProblem } from '../../store/problems'
import { ReplacedCellMarks } from './tools/layers/ReplacedCellMarks'
import { consumeOpenGeneratorForMap } from './mapNewSource'
import { MapOutliner } from './outliner/MapOutliner'
import type { OutlineGroup } from './outliner/useSpaceOutline'
import { TilesetManagerPanel } from './TilesetManagerModal'
import type { MapStudioToolContext } from './tools/MapStudioTool'
import { changeSpaceLayers, mapLayerHolding, mapSpace, mapSpaces, withMapSpace, withTilesEdited } from '@shared/mapLayers/completeMap'
import { grownToHold } from '@shared/mapLayers/grownToHold'
import { MapLayerSwitcher } from './MapLayerSwitcher'
import { MAP_STUDIO_TOOLS, placedProp, type AnyMapTool } from './tools/MapTool'
import { PropThumb } from './PropThumb'
import { mergeToolPalettes } from './tools/toolPalette'
import { cellMenuItems, TEMPLATE_LOSS_NOTE } from './tools/cellTools'
import { ImportCellReviewBar, useImportCellReview } from './ImportCellReview'
import { MapReviewStrip } from './MapReviewStrip'
import { MapChangeReviewBar } from './tools/MapChangeReviewBar'
import { MapCellsDrawing } from './cells/MapCellsDrawing'
import { tileLayersIn } from '@shared/mapLayers/tileLayers'
import { AddPredefinedObjectPanel } from './AddPredefinedObjectModal'
import { PlaceSpawnerPanel } from './PlaceSpawnerModal'
import { SpawnerInspector } from './SpawnerInspector'
import { groupActions, removeThings } from './things'
import {
  BuildPaletteDock,
  type BuildPaletteCategory,
  type BuildPaletteItem,
  type PaletteDockHeight
} from './BuildPaletteDock'
import { buildTerrainCatalog } from './TilesetTileThumb'

/** How many tiles a large edit makes a frame. */
const EDIT_BATCH = 1500

/** Map Studio on one map, held a chunk at a time (`held`); `source` is the map without its chunks. */
function MapEditor({ source, held }: { source: MapData; held: HeldMap }) {
  const terrainSource = useTerrainSource()
  const saved = useHeldDraft(source, held, MAP_LENS, (_map, edit) => engine('maps.saveParts', { edit }))
  const mapList = useLive<MapMeta[]>(() => engine('maps.list'), 'maps.changed', [])
  const mapTagSuggestions = useMemo(() => tagSuggestions(mapList ?? []), [mapList])
  const [importFile, setImportFile] = useState<string | null>(null)
  const review = importFile !== null
  const draft = saved.draft
  const [generating] = useState(() => consumeOpenGeneratorForMap(source.id))
  const cellLossesOf = (removed: string[]) => engine('maps.cellLosses', { map: source.id, removed })
  // Everything Map Studio shares with World Studio; here it edits the map template itself.
  const studio = useStudioMap<MapData>({
    saved,
    held,
    lens: MAP_LENS,
    place: `map.${source.id}`,
    target: { kind: 'blueprint', map: source.id },
    chunks: (want) => engine('maps.chunks', { id: source.id, want }),
    grown: grownToHold,
    lossesOf: cellLossesOf,
    generating
  })
  const { space, spaceId, latestSpace, begin, live, change, commit, history, changeReview } = studio
  /** The space worked on changed, as an undo step. */
  const changeSpace = (edit: (space: MapSpace) => MapSpace) => change((current) => studio.inSpace(current, edit))
  /** The space worked on changed, joining the undo step begun last. */
  const liveSpace = (edit: (space: MapSpace) => MapSpace) => live((current) => studio.inSpace(current, edit))
  const [selected, setSelected] = useState<string | null>(null)

  // Bottom Expandable Sims-style Visual Build Catalog state
  const [paletteCat, setPaletteCat] = useState<string | null>(null)
  const [paletteHeight, setPaletteHeight] = useViewPlace<PaletteDockHeight>('mapBlueprintBuildCatalogHeight', 'compact')

  const libraryObjects: StoredMapObject[] = useLive(() => engine('mapObjects.list'), 'mapObjects.changed') ?? []
  const { refs: monsters } = useCompendiumList('monster')

  const canvasStore = useMemo(
    () =>
      createCanvasStore({
        editorId: `map-template.${source.id}`,
        initialLayers: [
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

  // Tool & slate states (every toolbar editor opens a proper GraphCanvasSlate — zero modals!)
  type MapSlateId = 'layers' | 'catalog' | 'tilesets'
  const [activeTilesetId, setActiveTilesetId] = useState<string | null>(source.tilesets[0]?.id ?? null)
  const [openSlates, setOpenSlates] = useState<MapSlateId[]>([])
  const toggleSlate = (slate: MapSlateId) =>
    setOpenSlates((prev) => (prev.includes(slate) ? prev.filter((s) => s !== slate) : [...prev, slate]))
  const ensureSlateOpen = (slate: MapSlateId) =>
    setOpenSlates((prev) => (prev.includes(slate) ? prev : [...prev, slate]))
  const [activeLayerId, setActiveLayerId] = useState<string | null>(null)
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

  /** The latest map (as held now), for work that runs between renders. */
  const latest = saved.latest
  /** The large edit being made over several frames: its next frame, and how to settle it. */
  const batchRef = useRef<{ frame: number; settle: () => void } | null>(null)
  /** Names the pins edits hold the chunks they reach under. */
  const editPins = useRef(0)
  /** Stops the large edit under way (settling it). */
  const stopBatches = () => {
    if (!batchRef.current) return
    window.cancelAnimationFrame(batchRef.current.frame)
    batchRef.current.settle()
    batchRef.current = null
  }
  useEffect(() => stopBatches, [])

  const layer = selected ? findLayer(draft.layers, selected) : null
  const object = layer?.kind === 'object' ? layer : null
  const picture = layer?.kind === 'image' ? layer : null
  const selectedSpawner = space?.spawners?.find((s) => s.id === selectedSpawnerId) ?? null
  const propList = useMemo(() => mapObjects(space?.layers ?? []), [space?.layers])

  // The Paint brush's entries from every tileset this map has, each under its tileset
  const catalogSet = (activeTilesetId ? draft.tilesets.find((t) => t.id === activeTilesetId) : null) ?? draft.tilesets[0] ?? null
  const assetById = useData((s) => s.assetById)
  const terrainCatalog = useMemo(
    () => buildTerrainCatalog(draft.tilesets, catalogSet, (set) => assetById.get(set.image)?.atlas, terrainSource),
    [draft.tilesets, catalogSet, assetById, terrainSource]
  )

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
    changeSpace((s) => ({ ...s, spawners: (s.spawners ?? []).filter((one) => one.id !== id) }))
  }
  const handleMoveSpawner = (id: string, at: Point) =>
    changeSpace((s) => ({ ...s, spawners: (s.spawners ?? []).map((one) => (one.id === id ? { ...one, at } : one)) }))

  const setLayer = (next: MapLayer) => change({ ...draft, layers: changeLayer(draft.layers, next.id, () => next) })
  const setObject = (next: ObjectLayerData) => setLayer(next)

  const deleteObject = (id: string) => {
    setSelected((s) => (s === id ? null : s))
    change({ ...draft, layers: changeLayer(draft.layers, id, () => null) })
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
  const collisionTypeDefs = useCollisionTypeDefs()
  const gameCatalog = useGameCatalog()
  /** What Map Studio does to a placed prop: its panel and its right-click menu both use these. */
  const propOps = (o: ObjectLayerData): PlacedPropOps => ({
    onChange: setObject,
    onDuplicate: () => duplicateObject(o),
    onDelete: () => deleteObject(o.id),
    onBringToFront: () => change({ ...draft, layers: moveLayer(draft.layers, o.id, draft.layers.length - 1) }),
    onSendToBack: () => change({ ...draft, layers: moveLayer(draft.layers, o.id, 0) })
  })
  const propMenu = (o: ObjectLayerData, e: MenuEvent) => openMenu(e, o.name || 'Prop', placedPropActions(o, propOps(o), collisionTypes))
  const [picked, setPicked] = useState<string[]>([])
  const removeGroup = (keys: string[]) => {
    begin('Delete')
    liveSpace((s) => removeThings(s, keys))
    setPicked([])
    setSelected(null)
    setSelectedSpawnerId(null)
  }
  const groupMenu = (e: MenuEvent, keys: string[]) => openMenu(e, `${keys.length} selected`, groupActions(keys, { onDelete: removeGroup, onClear: () => setPicked([]) }))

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

  const addTileLayer = () => {
    if (!changedLayer) return
    const newLayer: TileLayerData = {
      id: crypto.randomUUID(),
      kind: 'tiles',
      name: `Tile Layer ${draft.layers.filter((l) => l.kind === 'tiles').length + 1}`,
      visible: true,
      opacity: 1,
      offset: { x: 0, y: 0 },
      zoom: ANY_ZOOM,
      chunks: {}
    }
    addToSpace(newLayer, true)
    setActiveLayerId(newLayer.id)
  }

  /** The tile layer painted on: the one picked, if it is in the space worked on, else the space's first shown one. */
  const activeTileLayer = useMemo(() => {
    const own = tileLayersIn(space?.layers ?? [])
    return own.find((l) => l.id === activeLayerId) ?? own.find((l) => l.visible) ?? null
  }, [space?.layers, activeLayerId])

  /** The map layer worked on (the space shown). */
  const changedLayer = studio.mapLayer
  /** A map layer gone to is painted on its first tile layer. */
  const paintOnFirst = (to: MapLayerData) => setActiveLayerId(tileLayersIn(to.layers)[0]?.id ?? to.id)
  /** Works on a map layer, looked at where it was last. */
  const goToMapLayer = (to: MapLayerData) => {
    if (to.id === spaceId) return
    paintOnFirst(to)
    studio.goTo(to)
  }
  const addMapLayer = () => paintOnFirst(studio.addMapLayer())

  const editTileBatch = (layerId: string, batch: number[], edit: (layer: TileLayerData, batch: number[]) => TileLayerData) =>
    live((cur) => {
      const edited = withTilesEdited(cur, layerId, batch, (target) => edit(target, batch))
      if (edited === cur) return cur
      const painted = paintMade(edited, layerId, batch, (image) => assetById.get(image)?.atlas)
      for (const message of painted.issues) reportProblem({ severity: 'warning', area: 'Map Studio', message })
      return painted.map
    })

  /**
   * Makes an edit over several frames, `EDIT_BATCH` tiles a frame; settles once the last is made (or a newer edit takes
   * over). Reported as work on the map, in tiles.
   */
  const editInBatches = (layerId: string, tiles: number[], edit: (layer: TileLayerData, batch: number[]) => TileLayerData) =>
    new Promise<void>((resolve) => {
      stopBatches()
      const work = windowWork.start({ label: 'Painting', area: 'maps', unit: 'tiles', total: tiles.length, subject: source.id })
      const settle = () => {
        work.end()
        resolve()
      }
      let cursor = 0
      const step = () => {
        batchRef.current = null
        const slice = tiles.slice(cursor, cursor + EDIT_BATCH)
        cursor += EDIT_BATCH
        try {
          if (slice.length > 0) editTileBatch(layerId, slice, edit)
        } catch (err) {
          // Nothing awaits a frame: the work routes the failure, and the edit settles with what it made.
          work.fail(err)
          return resolve()
        }
        work.step(slice.length)
        if (cursor >= tiles.length) return settle()
        batchRef.current = { frame: window.requestAnimationFrame(step), settle }
      }
      step()
    })

  const editTiles = async (layerId: string, tiles: number[], edit: (layer: TileLayerData, batch: number[]) => TileLayerData, live?: boolean, reach = 0) => {
    if (tiles.length === 0) return
    const holding = mapLayerHolding(latest().layers, layerId)
    if (!holding) return
    // The chunks the edit reads and writes are loaded first, so it never reads a chunk that isn't as empty.
    const missing = chunkKeysNear(holding.area, tiles, reach).filter((key) => !held.holds(layerId, key))
    const pin = `edit-reach-${++editPins.current}`
    if (missing.length) await saved.hold(held.chunkAreas(layerId, missing), pin)
    try {
      if (live) return editTileBatch(layerId, tiles, edit)
      begin()
      if (tiles.length <= EDIT_BATCH) return editTileBatch(layerId, tiles, edit)
      await editInBatches(layerId, tiles, edit)
    } finally {
      if (missing.length) saved.release(pin)
    }
  }

  const pickTileset = (id: string) => {
    setActiveTilesetId(id)
    const ts = draft.tilesets.find((t) => t.id === id)
    if (ts) tools.updateOptions((tool, opts) => tool.tilesetPicked(ts, opts))
  }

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
    current: latestSpace,
    change: (next) => live(withMapSpace(latest(), next)),
    commit: (next) => commit(withMapSpace(latest(), next)),
    applyCellEdit: (edit) => commit(withCellEdit(latest(), edit)),
    lossesOf: cellLossesOf,
    lossNote: TEMPLATE_LOSS_NOTE,
    terrainSource,
    pushUndo: () => begin(),
    editTiles,
    get activeTileLayer() {
      const found = activeTileLayer && spaceId ? findLayer(latestSpace().layers, activeTileLayer.id) : null
      return found?.kind === 'tiles' ? found : null
    },
    activeTileset: terrainCatalog.tileset,
    terrain: terrainCatalog,
    collisionTypes: collisionTypeDefs,
    libraryObjects,
    monsters,
    placeProps: (placements, more) => {
      const created = placements.map(placedProp)
      const last = created[created.length - 1]
      if (!last) return []
      if (!more) begin()
      liveSpace((s) => changeSpaceLayers(s, (list) => [...list, ...created]))
      if (!more) {
        setSelected(last.id)
        setSelectedSpawnerId(null)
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
        setSelected(null)
        setSelectedSpawnerId(last.id)
      }
      return created.map((s) => mapThingKey(SPAWNER_THING, s.id))
    },
    removeThings: (keys, more) => {
      if (!more) begin('Delete')
      liveSpace((s) => removeThings(s, keys))
      setSelected(null)
      setSelectedSpawnerId(null)
    },
    askObjectAt: setAddObjectAt,
    askSpawnerAt: setAddSpawnerAt,
    addCustomProp: () =>
      void pickObjectLayer(mapCenter(latestSpace()))
        .then((made) => {
          if (!made) return
          changeSpace((s) => changeSpaceLayers(s, (list) => [...list, made]))
          setSelected(made.id)
        })
        .catch(failed('Could not add the custom prop')),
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
    addTileLayer,
    openTilesets: () => ensureSlateOpen('tilesets'),
    pickTileset,
    pickTool: (id, opts) => tools.selectTool(id, opts),
    isActive: (id) => tools.activeToolId === id,
    letGo: () => {
      swallowNextContextMenu()
      tools.letGo()
    }
  }
  const tools = useCanvasToolController<MapStudioToolContext, AnyMapTool>(MAP_STUDIO_TOOLS, toolCtx, {
    keysEnabled: !review
  })
  useKeyActions([...tools.keys, ...undoKeys(history.canvasHistory), ...deleteKeys(picked.length > 1 ? () => removeGroup(picked) : object ? propOps(object).onDelete : null)], [tools.keyState], !review)
  const proposed = changeReview.proposed
  const cellLook = review || proposed ? 'cells' : (tools.activeTool?.cellLook ?? 'clear')
  // While a file's import or a proposed change is reviewed, the canvas shows it over the map, with its cells and the old ones it replaces.
  const importReview = useImportCellReview(draft, importFile)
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
  const hasActiveCanvasMode = tools.busy

  // Picking a tool with its own catalog section shows that section.
  useEffect(() => {
    if (!activeTool || !activeProps) return
    const section = activeTool.palette(activeProps)
    if (!section) return
    setPaletteCat(section.category.id)
    if (paletteHeight === 'collapsed') setPaletteHeight('compact')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTool?.id])

  useEscapeLayer(
    hasActiveCanvasMode || object !== null || picture !== null || selectedSpawner !== null,
    () => {
      if (hasActiveCanvasMode) {
        cancelActiveMode()
        return
      }
      setSelected(null)
      setSelectedSpawnerId(null)
    }
  )

  const mapMenu = (e: MouseEvent, at: Point) =>
    openMenu(e, `${showName(draft.name)} (Blueprint)`, [
      { label: 'Run Map Mutator…', icon: <Sparkles />, onSelect: () => studio.setMutatorOpen(true) },
    { label: 'Open Generator & Stamps Slate…', icon: <Sparkles />, onSelect: () => studio.openGenerator() },
      { label: 'Map size & grid…', icon: <Maximize2 />, onSelect: () => studio.setSizeOpen(true) },
      { label: 'Place Prop Template here', icon: <Box />, onSelect: () => setAddObjectAt(at) },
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
    setPicked(g.ids.length === 1 ? [] : g.things)
    if (g.ids.length === 1) one(g.ids[0])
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
      onClose={() => setSelected(null)}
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
              setPaletteHeight('expanded')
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
        <SaveState status={saved.status} error={saved.error} />
      </EntryHeader>

      <div className="relative min-h-0 flex-1 overflow-hidden border border-line bg-panel">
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
            <LiveMapCanvas
              map={shownCanvas}
              grid={studio.grid}
              held={shownMap === draft ? held : null}
              live={latest}
              place={`map.${draft.id}`}
              focus={studio.focus}
              suspendHits={hasActiveCanvasMode || review}
              onZoom={studio.setZoom}
              spawners={showMarkers ? (space?.spawners ?? []) : []}
              selectedSpawner={selectedSpawnerId}
              onPickSpawner={
                lockMarkers
                  ? undefined
                  : (spawner) => {
                      setSelected(null)
                      setSelectedSpawnerId(spawner.id)
                    }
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
              onSelection={review ? undefined : setPicked}
              onSelectionMenu={groupMenu}
              onMoveSelection={studio.moveGroup}
              dragSelects={!review && Boolean(activeTool?.dragSelects)}
              onBlank={() => {
                setSelected(null)
                setSelectedSpawnerId(null)
              }}
              onBlankMenu={hasActiveCanvasMode || review ? undefined : mapMenu}
              underlay={<MapCellsDrawing map={shownCanvas} look={cellLook} />}
              objects={
                review || !showProps || lockProps
                  ? undefined
                  : {
                      selected,
                      onPick: (o) => {
                        setSelected(o.id)
                        setSelectedSpawnerId(null)
                      },
                      onMenu: (o, e) => propMenu(o, e),
                      onChange: (id, patch) =>
                        commit({
                          ...draft,
                          layers: changeLayer(draft.layers, id, (l) => ({ ...l, ...patch }) as MapLayer)
                        })
                    }
              }
              overlay={
                <>
                  {(review || proposed) && (
                    <ReplacedCellMarks
                      area={mapBounds(shownCanvas)}
                      removed={importReview.preview?.removed ?? proposed?.cells.removed ?? []}
                      map={space ?? shownCanvas}
                      before={review ? null : (proposed?.before ?? null)}
                    />
                  )}
                  {!review && activeTool && activeProps && <OnLiveMap>{() => activeTool.canvas(activeProps)}</OnLiveMap>}

                </>
              }
              className="h-full"
            />
            )}

            {entranceCanvas ? (
              entranceCanvas.spaces && (
                <MapLayerSwitcher
                  map={entranceCanvas.spaces.map}
                  held={entranceCanvas.preview.held}
                  active={entranceCanvas.preview.map.space}
                  onPick={entranceCanvas.spaces.pick}
                  onAdd={addMapLayer}
                  className="absolute bottom-3 left-3 z-30"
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
                className="absolute bottom-3 left-3 z-30"
              />
            )}

            {/* Single Clean Top Floating Toolbar (Visual Novel Director Slate Pattern — 100% Full-Bleed Canvas) */}
            <div
              data-slate-avoid="top"
              className="pointer-events-auto absolute inset-x-3 top-2.5 z-30 flex flex-wrap items-center justify-between gap-2"
            >
              {/* Left: Undo/Redo + Telemetry */}
              <StudioMapReadout studio={studio}>
                {terrainStats && terrainStats.length > 1 && (
                  <>
                    <span className="text-line/70">·</span>
                    <TerrainShareText shares={terrainStats} />
                  </>
                )}
              </StudioMapReadout>

              {/* Center: Modular Registered Canvas Tools (shared StudioToolRail) */}
              <StudioToolRail
                tools={tools.tools}
                activeToolId={tools.activeToolId}
                onSelectTool={(t) => tools.toggleTool(t.id)}
                noticeOf={(t) => t.notice(tools.propsOf(t))}
                fixOf={(t) => t.fix(tools.propsOf(t))}
                flyoutOf={(t, close) => t.options(tools.propsOf(t), close)}
                statusOf={(t) => t.status(tools.propsOf(t))}
              />

              {/* Right: Focused Slate Triggers (shared StudioSlateButtonRow — zero modals!) */}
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
                    id: 'tilesets',
                    label: 'Tilesets',
                    icon: <ImagePlus />,
                    badge: draft.tilesets.length,
                    title: 'Toggle Map Tilesets Slate (Overworld, Interior, Custom PNGs)',
                    active: openSlates.includes('tilesets'),
                    group: 'blueprint',
                    onClick: () => toggleSlate('tilesets')
                  },
                  {
                    id: 'import',
                    label: 'Import',
                    icon: <FileUp />,
                    title: 'Import Tiled (.tmj) or image map',
                    active: false,
                    group: 'actions',
                    onClick: importInto
                  }
                ]}
              />
            </div>

            {/* A proposed change, or a file's import, under review */}
            {proposed && !review && (
              <MapReviewStrip>
                <MapChangeReviewBar review={changeReview} lossNote={TEMPLATE_LOSS_NOTE} />
              </MapReviewStrip>
            )}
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
              <ToolOptionsSlate key={tools.activeTool?.id ?? ''} tool={tools.activeTool} props={tools.activeTool ? tools.propsOf(tools.activeTool) : null} />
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
                open={openSlates.includes('tilesets')}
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
                onClose={() => toggleSlate('tilesets')}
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
                onChange={(next) => commit(withMapSpace(latest(), next))}
                onSelectLayer={setSelected}
              />

              <MapMutatorSlate
                studio={studio}
                storageKey="seven.mapBlueprint.slate.mutators.v1"
                tileset={terrainCatalog.tileset}
              />

              <GraphCanvasSlate
                open={Boolean(selectedSpawner || selected)}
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
              <Button size="sm" variant="secondary" icon={<ImagePlus />} onClick={() => ensureSlateOpen('tilesets')}>
                Tilesets
              </Button>
              <Button size="sm" variant="ghost" icon={<FileUp />} onClick={importInto}>
                Import Tiled / Image
              </Button>
            </div>

            <GraphSlateStackProvider>
              <GraphCanvasSlate
                open={openSlates.includes('tilesets')}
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
                onClose={() => toggleSlate('tilesets')}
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
            setPicked([])
          }}
        />
      </div>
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
