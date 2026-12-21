import { useEffect, useRef, useState, useMemo, type MouseEvent } from 'react'
import { useStore } from 'zustand'
import {
  ArrowDownToLine,
  ArrowUpToLine,
  Box,
  Check,
  ChevronDown,
  ChevronRight,
  Compass,
  Copy,
  Eraser,
  FileUp,
  FolderPlus,
  Grid,
  ImagePlus,
  Layers,
  Layers3,
  Maximize2,
  Minus,
  Mountain,
  PaintBucket,
  Paintbrush,
  Pipette,
  Plus,
  Redo2,
  RotateCw,
  Shield,
  Skull,
  Sliders,
  Sparkles,
  Square,
  Stamp,
  Trash2,
  Undo2,
  Wand2,
  Waves
} from 'lucide-react'
import {
  ANY_ZOOM,
  changeLayer,
  findLayer,
  mapObjects,
  moveLayer,
  newGroup,
  newObject,
  type MapData,
  type MapLayer,
  type ObjectLayerData,
  type TileLayerData,
  type CreatureSpawner
} from '@shared/maps'
import type { Point } from '@shared/shapes'
import { showName } from '@shared/ids'
import { classifyMapTerrain } from '@shared/game/mapTerrain'
import { PREDEFINED_OBJECTS, type PredefinedObject } from '@shared/game/predefinedObjects'
import type { StoredMapObject } from '@shared/game/mapObjects'
import type { KindScreenProps } from '../../registries/kinds'
import {
  BrowsePick,
  Button,
  EmptyState,
  EntryHeader,
  LoadingScreen,
  NamedIcon,
  Popover,
  SaveState,
  ScrubNumber,
  Toggle,
  askText,
  openMenu,
  useDraft,
  type MenuEvent
} from '../ui'
import {
  CanvasLayerList,
  createCanvasStore,
  useCanvasTools,
  type CanvasLayerState
} from '../canvasEditor'
import { brushShapeRegistry } from '@shared/extensions/brushes'
import { resolveTilesetHandler } from '@shared/extensions/tilesets'
import { useApp } from '../../store/app'
import { useExtensions } from '../../lib/useExtensions'
import '../../extensions/registerBuiltins'
import { GraphCanvasSlate, GraphSlateStackProvider } from '../nodeGraph'
import { cn } from '../../lib/cn'
import { engine } from '../../lib/ipc'
import { failed } from '../../lib/notify'
import { useLive } from '../../lib/useLive'
import { useViewPlace } from '../../lib/viewPlace'
import { assetUrl, useAsset, useData } from '../../store/data'
import { entryMenuAt } from '../../views/data/entryMenu'
import { useCompendiumList } from '../dnd/useCompendiumList'
import { MapCanvas } from './MapCanvas'
import { PicturePanel } from './PicturePanel'
import { addImageLayer, pickMapPicture } from './addImageLayer'
import { ObjectPanel } from './ObjectPanel'
import { useEscapeLayer } from '../../lib/escape'
import { chooseMapFile } from './importMapFile'
import { CellPreviewDialog } from './CellPreviewDialog'
import { sameTerrain } from '@shared/game/subdivision'
import { useMapPictures } from './useMapPictures'
import { useBlueprint } from './useMap'
import { mapImageContext, useRegisterImageContext } from '../../lib/imagePromptContext'
import { discoverAnchors, generateDungeon, generateMap, resolveDungeonTiles, resolveOverworldTiles } from 'agent_map_gen'
import { anchorSpawners, graphResultTiles, terrainTilesetFor, writeGeneratedMap } from '@shared/mapGen/writeMap'
import './generator/materials'
import { MapGeneratorSlateBody, type ExtendedGenerateConfig } from './MapGeneratorSlateBody'
import { consumeOpenGeneratorForMap } from './MapHome'
import { MapCanvasSetupPanel } from './MapCanvasSetupPanel'
import { type MapTool } from './OverlayToolbar'
import { LayerDeck } from './LayerDeck'
import { TilesetManagerPanel } from './TilesetManagerModal'
import {
  MapInteractionOverlay,
  type ActiveTerrainStamp,
  type PropBrushOptions,
  type PropPlacementSample,
  type TilePaintMode
} from './MapInteractionOverlay'
import { AddPredefinedObjectPanel } from './AddPredefinedObjectModal'
import { PlaceSpawnerPanel } from './PlaceSpawnerModal'
import { SpawnerInspector } from './SpawnerInspector'
import { SpawnerLayer } from './SpawnerLayer'
import {
  BuildPaletteDock,
  type BuildPaletteCategory,
  type BuildPaletteItem,
  type PaletteDockHeight
} from './BuildPaletteDock'
import { buildTerrainCatalog, TilesetTileThumb } from './TilesetTileThumb'
import { applyWangPaint, type BrushShape } from './wangAutoTile'

type MapRailTabId = 'layers' | 'props' | 'markers'
type BlueprintPaletteCat = 'terrain' | 'props' | 'spawners' | 'generate'

function PropThumb({ image, name, sizeClass = 'h-10 w-10' }: { image?: string; name: string; sizeClass?: string }) {
  const isDirect = Boolean(image && (image.startsWith('data:') || image.startsWith('http') || image.includes('/')))
  const asset = useAsset(isDirect ? '' : image ?? '')
  const src = isDirect ? image : asset ? assetUrl(asset) : ''
  if (!src) {
    return (
      <div className={cn('flex shrink-0 items-center justify-center border border-line/50 tone-well-80 text-faint', sizeClass)}>
        <Box className="h-4 w-4" />
      </div>
    )
  }
  return (
    <div className={cn('flex shrink-0 items-center justify-center overflow-hidden', sizeClass)}>
      <img src={src} alt={name} className="max-h-full max-w-full object-contain [image-rendering:pixelated]" />
    </div>
  )
}

function armWindowContextMenuSwallow(): void {
  let done = false
  const swallow = (ev: globalThis.MouseEvent) => {
    if (done) return
    done = true
    ev.preventDefault()
    ev.stopPropagation()
    ev.stopImmediatePropagation()
    window.removeEventListener('contextmenu', swallow, true)
  }
  window.addEventListener('contextmenu', swallow, true)
  window.setTimeout(() => {
    if (done) return
    done = true
    window.removeEventListener('contextmenu', swallow, true)
  }, 400)
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  const tag = target.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable
}

function MapEditor({ source }: { source: MapData }) {
  const saved = useDraft(source, (map) => engine('maps.save', { map }))
  const [pending, setPending] = useState<MapData | null>(null)
  const [review, setReview] = useState<{ file?: string } | null>(null)
  const draft = pending ?? saved.draft
  const change = (update: MapData | ((current: MapData) => MapData)) => {
    const next = typeof update === 'function' ? update(draft) : update
    if (!sameTerrain(next, saved.draft)) {
      setPending(next)
      return
    }
    setPending(null)
    saved.change(next)
  }
  const [zoom, setZoom] = useState(1)
  const [selected, setSelected] = useState<string | null>(null)
  const [railTab, setRailTab] = useState<MapRailTabId>('layers')
  const [overlaysExpanded, setOverlaysExpanded] = useViewPlace<boolean>('mapTemplateOverlaysOpen', false)

  // Bottom Expandable Sims-style Visual Build Catalog state
  const [paletteCat, setPaletteCat] = useState<BlueprintPaletteCat>('terrain')
  const [paletteHeight, setPaletteHeight] = useViewPlace<PaletteDockHeight>('mapBlueprintBuildCatalogHeight', 'compact')

  const libraryObjects: StoredMapObject[] = useLive(() => engine('mapObjects.list'), 'mapObjects.changed') ?? []
  const { refs: monsters } = useCompendiumList('monster')

  // Active stamp brushes picked from the visual Build Catalog
  const [quickProp, setQuickProp] = useState<PredefinedObject | StoredMapObject | null>(null)
  const [quickMonster, setQuickMonster] = useState<{ id: string; name: string } | null>(null)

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
  type MapSlateId = 'layers' | 'catalog' | 'tilesets' | 'generator' | 'canvas'
  const registeredMapTools = useCanvasTools('map-blueprint')
  const registeredBrushes = useExtensions(brushShapeRegistry)
  const [tool, setTool] = useState<MapTool>('select')
  const [paintMode, setPaintMode] = useState<TilePaintMode>('brush')
  const [useWang, setUseWang] = useState(true)
  const [islandCollar, setIslandCollar] = useState(true)
  const [activeTilesetId, setActiveTilesetId] = useState<string | null>(source.tilesets[0]?.id ?? null)
  const [openSlates, setOpenSlates] = useState<MapSlateId[]>(() => (consumeOpenGeneratorForMap(source.id) ? ['generator'] : []))
  const toggleSlate = (slate: MapSlateId) =>
    setOpenSlates((prev) => (prev.includes(slate) ? prev.filter((s) => s !== slate) : [...prev, slate]))
  const ensureSlateOpen = (slate: MapSlateId) =>
    setOpenSlates((prev) => (prev.includes(slate) ? prev : [...prev, slate]))
  const [selectedGid, setSelectedGid] = useState<number>(() => {
    const firstSet = source.tilesets[0]
    if (firstSet) return resolveTilesetHandler(firstSet)?.defaultGid(firstSet) ?? firstSet.first
    return 4
  })
  const [brushSize, setBrushSize] = useState(1)
  const [brushShape, setBrushShape] = useState<BrushShape>('circle')
  const [brushFalloff, setBrushFalloff] = useState(0)
  const [brushDensity, setBrushDensity] = useState(1)
  const [activeStamp, setActiveStamp] = useState<ActiveTerrainStamp | null>(null)
  const [propBrush, setPropBrush] = useState<PropBrushOptions>({
    scale: 1,
    scaleJitter: 0,
    rotation: 0,
    randomRotation: false,
    scatter: false,
    spacing: 64
  })
  const [showGrid, setShowGrid] = useState(false)
  const [gridOpacity, setGridOpacity] = useState(0.22)
  const [activeLayerId, setActiveLayerId] = useState<string | null>(null)
  const [isDrawerExpanded, setIsDrawerExpanded] = useState(false)
  const [addObjectAt, setAddObjectAt] = useState<Point | null>(null)
  const [addSpawnerAt, setAddSpawnerAt] = useState<Point | null>(null)
  const [selectedSpawnerId, setSelectedSpawnerId] = useState<string | null>(null)

  // 40-step Undo / Redo snapshot history for tile painting, rect fills, flood fills, and props
  type MapSnapshot = Pick<MapData, 'layers' | 'shapes' | 'spawners' | 'size' | 'tilesets'>
  const [undoStack, setUndoStack] = useState<MapSnapshot[]>([])
  const [redoStack, setRedoStack] = useState<MapSnapshot[]>([])

  const draftRef = useRef(draft)
  draftRef.current = draft
  const batchRafRef = useRef<number | null>(null)
  useEffect(
    () => () => {
      if (batchRafRef.current !== null) window.cancelAnimationFrame(batchRafRef.current)
    },
    []
  )

  const pushUndoSnapshot = () => {
    const cur = draftRef.current
    const snap: MapSnapshot = {
      layers: cur.layers,
      shapes: cur.shapes,
      spawners: cur.spawners,
      size: cur.size,
      tilesets: cur.tilesets
    }
    setUndoStack((prev) => [...prev.slice(-39), snap])
    setRedoStack([])
  }

  const commitChange = (next: MapData) => {
    pushUndoSnapshot()
    change(next)
  }

  const handleUndo = () => {
    if (!undoStack.length) return
    const prev = undoStack[undoStack.length - 1]
    const current: MapSnapshot = {
      layers: draft.layers,
      shapes: draft.shapes,
      spawners: draft.spawners,
      size: draft.size,
      tilesets: draft.tilesets
    }
    setUndoStack((s) => s.slice(0, -1))
    setRedoStack((r) => [...r.slice(-39), current])
    change({ ...draft, ...prev })
  }

  const handleRedo = () => {
    if (!redoStack.length) return
    const next = redoStack[redoStack.length - 1]
    const current: MapSnapshot = {
      layers: draft.layers,
      shapes: draft.shapes,
      spawners: draft.spawners,
      size: draft.size,
      tilesets: draft.tilesets
    }
    setRedoStack((r) => r.slice(0, -1))
    setUndoStack((s) => [...s.slice(-39), current])
    change({ ...draft, ...next })
  }

  const layer = selected ? findLayer(draft.layers, selected) : null
  const object = layer?.kind === 'object' ? layer : null
  const picture = layer?.kind === 'image' ? layer : null
  const selectedSpawner = draft.spawners?.find((s) => s.id === selectedSpawnerId) ?? null
  const propList = useMemo(() => mapObjects(draft.layers), [draft.layers])
  const markerList = draft.spawners ?? []

  // Real sliced pixel-art terrain catalog from this blueprint's active tileset
  const terrainCatalog = useMemo(
    () => buildTerrainCatalog(draft.tilesets, activeTilesetId),
    [draft.tilesets, activeTilesetId]
  )

  // Live Land / Water telemetry — keyed ONLY on tile layer references so prop/image edits NEVER rescan tiles!
  const tileLayersRefKey = draft.layers
    .filter((l): l is TileLayerData => l.kind === 'tiles')
    .map((l) => l.tiles)
  const terrainStats = useMemo(() => {
    const mask = classifyMapTerrain(draft)
    if (!mask) return null
    const total = mask.landCount + mask.waterCount
    if (total <= 0) return null
    const landPct = Math.round((mask.landCount / total) * 100)
    const waterPct = 100 - landPct
    return { landPct, waterPct, hasWater: mask.waterCount > 0 }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tileLayersRefKey.length, ...tileLayersRefKey, draft.tile.w, draft.tile.h, draft.tilesets])

  const mapContext = useMemo(() => {
    const layerNames = draft.layers.map((l) => l.name).filter(Boolean)
    const fields: { label: string; text: string }[] = [
      { label: 'Map size', text: `${draft.size.w}×${draft.size.h} px` }
    ]
    if (layerNames.length) fields.push({ label: 'Layers', text: layerNames.slice(0, 10).join(', ') })
    if (object) {
      fields.push({ label: 'Prop Template', text: object.name || 'Map Prop' })
    }
    return mapImageContext(showName(draft.name) || 'Map Blueprint', fields)
  }, [draft.name, draft.size.w, draft.size.h, draft.layers, object])
  useRegisterImageContext(mapContext)

  const hasActiveCanvasMode = tool !== 'select'

  const cancelActiveMode = (swallowMenu = false) => {
    if (swallowMenu) armWindowContextMenuSwallow()
    if (tool !== 'select') {
      setTool('select')
    }
  }

  useEscapeLayer(
    hasActiveCanvasMode || object !== null || picture !== null || selectedSpawner !== null,
    () => {
      if (hasActiveCanvasMode) {
        cancelActiveMode(false)
        return
      }
      setSelected(null)
      setSelectedSpawnerId(null)
    }
  )

  const handleSelectTool = (nextTool: MapTool) => {
    setTool(nextTool)
    if (nextTool === 'paint' || nextTool === 'erase') {
      setPaletteCat('terrain')
      if (paletteHeight === 'collapsed') setPaletteHeight('compact')
    } else if (nextTool === 'object') {
      setPaletteCat('props')
      if (paletteHeight === 'collapsed') setPaletteHeight('compact')
    } else if (nextTool === 'spawner') {
      setPaletteCat('spawners')
      if (paletteHeight === 'collapsed') setPaletteHeight('compact')
    }
  }

  // Hotkeys: Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y undo/redo, V/B/U/L/G/I/E/O/C for tools & paint modes
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (review || isTypingTarget(e.target)) return
      if (e.ctrlKey || e.metaKey) {
        const key = e.key.toLowerCase()
        if (key === 'z' && !e.shiftKey) {
          e.preventDefault()
          handleUndo()
        } else if ((key === 'z' && e.shiftKey) || key === 'y') {
          e.preventDefault()
          handleRedo()
        }
        return
      }
      if (e.altKey) return
      const key = e.key.toLowerCase()
      if (key === 'v') handleSelectTool('select')
      else if (key === 'b') {
        setPaintMode('brush')
        handleSelectTool('paint')
      } else if (key === 'u') {
        setPaintMode('rect')
        handleSelectTool('paint')
      } else if (key === 'l') {
        setPaintMode('line')
        handleSelectTool('paint')
      } else if (key === 'g') {
        setPaintMode('fill')
        handleSelectTool('paint')
      } else if (key === 'i') {
        setPaintMode('eyedropper')
        handleSelectTool('paint')
      } else if (key === 'e') handleSelectTool('erase')
      else if (key === 'o') handleSelectTool('object')
      else if (key === 'c') handleSelectTool('spawner')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [paletteHeight, draft, undoStack, redoStack, review])

  // If a monster card is picked in the visual catalog, stamp a Spawner Marker directly on click!
  const handlePlaceSpawner = (at: Point) => {
    if (quickMonster) {
      const spawner: CreatureSpawner = {
        id: crypto.randomUUID(),
        name: quickMonster.name,
        monsterId: quickMonster.id,
        at,
        disposition: 'hostile',
        spawnWhen: 'map_load',
        resetWhen: 'never'
      }
      change({ ...draft, spawners: [...(draft.spawners ?? []), spawner] })
      setSelectedSpawnerId(spawner.id)
      return
    }
    setAddSpawnerAt(at)
  }

  const handleUpdateSpawner = (next: CreatureSpawner) =>
    change({ ...draft, spawners: (draft.spawners ?? []).map((s) => (s.id === next.id ? next : s)) })
  const handleDeleteSpawner = (id: string) => {
    setSelectedSpawnerId(null)
    change({ ...draft, spawners: (draft.spawners ?? []).filter((s) => s.id !== id) })
  }
  const handleMoveSpawner = (id: string, at: Point) =>
    change({ ...draft, spawners: (draft.spawners ?? []).map((s) => (s.id === id ? { ...s, at } : s)) })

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
    change({ ...draft, layers: [...draft.layers, clone] })
    setSelected(clone.id)
  }

  const propMenu = (o: ObjectLayerData, e: MenuEvent) => {
    openMenu(e, o.name || 'Prop Template', [
      {
        label: 'Rotate 90°',
        icon: <RotateCw className="h-4 w-4" />,
        onSelect: () => setObject({ ...o, rotation: (o.rotation + 90) % 360 })
      },
      {
        label: 'Bring to Front',
        icon: <ArrowUpToLine className="h-4 w-4" />,
        onSelect: () => change({ ...draft, layers: moveLayer(draft.layers, o.id, draft.layers.length - 1) })
      },
      {
        label: 'Send to Back',
        icon: <ArrowDownToLine className="h-4 w-4" />,
        onSelect: () => change({ ...draft, layers: moveLayer(draft.layers, o.id, 0) })
      },
      {
        label: o.collision === 'passable' ? 'Set as Solid (Blocks Movement)' : 'Set as Passable (Walkable)',
        icon: <Shield className="h-4 w-4 text-secondary-ink" />,
        onSelect: () => setObject({ ...o, collision: o.collision === 'passable' ? 'solid' : 'passable' })
      },
      {
        label: 'Duplicate Template',
        icon: <Copy className="h-4 w-4" />,
        onSelect: () => duplicateObject(o)
      },
      {
        label: 'Delete Prop Template',
        icon: <Trash2 className="h-4 w-4 text-alert" />,
        danger: true,
        onSelect: () => deleteObject(o.id)
      }
    ])
  }

  // Stamp prop directly when a prop card is selected in the swatch or Catalog!
  const buildPropFromQuick = (at: Point, sample?: { scale: number; rotation: number }): ObjectLayerData | null => {
    if (!quickProp) return null
    const obj = newObject(quickProp.name, quickProp.image, quickProp.size, at)
    obj.collision = quickProp.collision
    if (sample) {
      obj.scale = sample.scale
      obj.rotation = sample.rotation
    }
    if (quickProp.comps?.length) obj.comps = [...quickProp.comps]
    if ('entry' in quickProp && quickProp.entry) obj.entry = quickProp.entry
    if ('storyboardId' in quickProp && quickProp.storyboardId) obj.storyboardId = quickProp.storyboardId
    if ('subInputs' in quickProp && quickProp.subInputs) obj.subInputs = quickProp.subInputs
    if ('graph' in quickProp && quickProp.graph) obj.graph = quickProp.graph
    return obj
  }

  const placeObject = (at: Point, sample?: { scale: number; rotation: number }) => {
    const obj = buildPropFromQuick(at, sample)
    if (obj) {
      commitChange({ ...draft, layers: [...draft.layers, obj] })
      setSelected(obj.id)
      return
    }
    setAddObjectAt(at)
  }

  const placeObjectBatch = (samples: PropPlacementSample[]) => {
    if (!quickProp || samples.length === 0) return
    const created: ObjectLayerData[] = []
    for (const s of samples) {
      const obj = buildPropFromQuick(s.at, { scale: s.scale, rotation: s.rotation })
      if (obj) created.push(obj)
    }
    if (created.length > 0) {
      commitChange({ ...draft, layers: [...draft.layers, ...created] })
      setSelected(created[created.length - 1].id)
    }
  }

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
    void addImageLayer(draft, at)
      .then((next) => next && change(next))
      .catch(failed('Could not add the picture'))

  const addCustomPropFromImage = async () => {
    const picked = await pickMapPicture('a sprite image for a custom prop template')
    if (!picked) return
    const customName = picked.asset.name.replace(/\.[^.]+$/, '')
    const center = { x: Math.round(draft.size.w / 2), y: Math.round(draft.size.h / 2) }
    const obj = newObject(customName, picked.asset.id, picked.size, center)
    change({ ...draft, layers: [...draft.layers, obj] })
    setSelected(obj.id)
  }

  const addGroup = () =>
    askText('New layer group', 'Name', '', async (name) => {
      if (name.trim()) change({ ...draft, layers: [...draft.layers, newGroup(name.trim())] })
    })

  const addTileLayer = () => {
    const tileW = draft.tile.w || 32
    const tileH = draft.tile.h || 32
    const cols = Math.floor(draft.size.w / tileW) || 64
    const rows = Math.floor(draft.size.h / tileH) || 64
    const newLayer: TileLayerData = {
      id: crypto.randomUUID(),
      kind: 'tiles',
      name: `Tile Layer ${draft.layers.filter((l) => l.kind === 'tiles').length + 1}`,
      visible: true,
      opacity: 1,
      offset: { x: 0, y: 0 },
      zoom: ANY_ZOOM,
      columns: cols,
      rows: rows,
      tiles: new Array(cols * rows).fill(0)
    }
    change({ ...draft, layers: [newLayer, ...draft.layers] })
    setActiveLayerId(newLayer.id)
  }

  const activeTileLayer = useMemo(() => {
    if (activeLayerId) {
      const found = findLayer(draft.layers, activeLayerId)
      if (found && found.kind === 'tiles') return found as TileLayerData
    }
    const first = draft.layers.find((l): l is TileLayerData => l.kind === 'tiles' && l.visible)
    return first ?? null
  }, [draft.layers, activeLayerId])

  const applyTileBatchToDraft = (layerId: string, indices: number[], erase: boolean) => {
    const cur = draftRef.current
    const target = findLayer(cur.layers, layerId)
    if (!target || target.kind !== 'tiles' || indices.length === 0) return

    const activeSet =
      (activeTilesetId ? cur.tilesets.find((t) => t.id === activeTilesetId) : null) ?? cur.tilesets[0]
    const firstGid = activeSet?.first ?? 1
    const lowerName = target.name.toLowerCase()
    const isCollisionTarget = lowerName.includes('collision')
    const isBridgeTarget = lowerName.includes('bridge')
    const wangReady = Boolean(!isCollisionTarget && useWang && activeSet && resolveTilesetHandler(activeSet)?.supportsAutoTile)

    // If painting on a ground tile layer, also auto-sync any matching-size Collision layer
    const collisionLayer = !isCollisionTarget
      ? cur.layers.find(
          (l): l is TileLayerData =>
            l.kind === 'tiles' &&
            l.id !== layerId &&
            l.name.toLowerCase().includes('collision') &&
            l.columns === target.columns &&
            l.rows === target.rows
        ) ?? null
      : null

    const result = applyWangPaint({
      tiles: target.tiles,
      columns: target.columns,
      rows: target.rows,
      firstGid,
      indices,
      paintGid: erase ? 0 : selectedGid,
      useWang: wangReady,
      islandCollar,
      forceWalkable: isBridgeTarget,
      collisionTiles: collisionLayer?.tiles ?? null
    })

    let nextLayers = changeLayer(cur.layers, layerId, (l) => ({ ...l, tiles: result.tiles }) as TileLayerData)
    if (collisionLayer && result.collisionTiles) {
      const colTiles = result.collisionTiles
      nextLayers = changeLayer(nextLayers, collisionLayer.id, (l) => ({ ...l, tiles: colTiles }) as TileLayerData)
    }

    const next = { ...cur, layers: nextLayers }
    draftRef.current = next
    change(next)
  }

  const handleCommitTileIndices = (layerId: string, indices: number[], erase: boolean, opts?: { live?: boolean }) => {
    if (indices.length === 0) return
    if (opts?.live) {
      applyTileBatchToDraft(layerId, indices, erase)
      return
    }

    pushUndoSnapshot()
    const BATCH_LIMIT = 1500
    if (indices.length <= BATCH_LIMIT) {
      applyTileBatchToDraft(layerId, indices, erase)
      return
    }

    // Batch large fills/rects/stamps across animation frames so the UI never freezes
    if (batchRafRef.current !== null) {
      window.cancelAnimationFrame(batchRafRef.current)
      batchRafRef.current = null
    }
    let cursor = 0
    const step = () => {
      batchRafRef.current = null
      const slice = indices.slice(cursor, cursor + BATCH_LIMIT)
      cursor += BATCH_LIMIT
      if (slice.length > 0) applyTileBatchToDraft(layerId, slice, erase)
      if (cursor < indices.length) {
        batchRafRef.current = window.requestAnimationFrame(step)
      }
    }
    step()
  }

  const handleGenerate = async (config: ExtendedGenerateConfig) => {
    try {
      const prebuilt = config.prebuilt
      const result = prebuilt
        ? prebuilt.map
        : config.archetype
          ? await config.archetype.generate({
              width: config.width,
              height: config.height,
              seed: config.seed,
              config: config.config
            })
          : config.type === 'dungeon'
            ? await generateDungeon({
                kind: config.kind,
                width: config.width,
                height: config.height,
                seed: config.seed,
                config: config.config
              })
            : await generateMap({
                shaper: config.kind,
                width: config.width,
                height: config.height,
                seed: config.seed,
                config: config.config
              })
      if (!result) return
      const resolved = prebuilt
        ? graphResultTiles(prebuilt)
        : config.type === 'dungeon'
          ? resolveDungeonTiles(result, { firstGid: 1, terrainMapping: (config.dungeonMapping ?? null) as any })
          : resolveOverworldTiles(result, { firstGid: 1, terrainMapping: (config.overworldMapping ?? null) as any })
      const outNode = config.graph?.nodes.find((n) => n.kind === 'map_output')
      const recipeTilesetId = (outNode?.params.tilesetAssetId as string | undefined) || null
      const overrideAssetId = recipeTilesetId ?? useApp.getState().settings?.defaultTilesetAssetId ?? null
      const bundled = await engine('maps.ensureDefaultTileset', { overrideAssetId })
      if (bundled) {
        useData.getState().onAsset(bundled.asset.id, bundled.asset)
      }

      // Optional Semantic Anchor extraction (`discoverAnchors` -> blueprint Spawner markers)
      let nextSpawners: CreatureSpawner[] = prebuilt?.anchors ? anchorSpawners(prebuilt) : []
      if (!nextSpawners.length && config.extractAnchors) {
        const graph = discoverAnchors(result)
        const anchorPlaces = Object.values(graph.places).slice(0, 12)
        const extracted: CreatureSpawner[] = anchorPlaces.map((p) => ({
          id: crypto.randomUUID(),
          name: p.name || p.id,
          monsterId: '',
          at: { x: Math.round((p.x + 0.5) * 32), y: Math.round((p.y + 0.5) * 32) },
          count: 1,
          radius: 96,
          disposition: 'hostile',
          spawnWhen: 'map_load',
          resetWhen: 'never'
        }))
        nextSpawners = extracted
      }

      const written = writeGeneratedMap(draft, {
        label: config.kind.charAt(0).toUpperCase() + config.kind.slice(1),
        map: result,
        tiles: resolved,
        tileset: terrainTilesetFor(draft, bundled),
        spawners: nextSpawners,
        generator: config.graph
      })
      commitChange(written.map)
      setActiveLayerId(written.groundId)
    } catch (err) {
      failed('Could not generate the map')(err)
    }
  }

  const mapMenu = (e: MouseEvent, at: Point) =>
    openMenu(e, `${showName(draft.name)} (Blueprint)`, [
      { label: 'Open Generator & Stamps Slate…', icon: <Sparkles />, onSelect: () => ensureSlateOpen('generator') },
      { label: 'Canvas & Grid Alignment Slate…', icon: <Maximize2 />, onSelect: () => ensureSlateOpen('canvas') },
      { label: 'Place Prop Template here', icon: <Box />, onSelect: () => setAddObjectAt(at) },
      { label: 'Place Spawner Marker here', icon: <Skull className="text-alert" />, onSelect: () => setAddSpawnerAt(at) },
      { separator: true, label: '' },
      { label: 'Add picture layer here', icon: <ImagePlus />, onSelect: () => addPicture(at) },
      { label: 'New layer group', icon: <FolderPlus />, onSelect: addGroup }
    ])

  const importInto = () => void chooseMapFile().then(file => {
    if (file) setReview({ file })
  }).catch(failed('Could not import the map'))

  // Sims-style Expandable Bottom Visual Build Catalog categories & items (100% Blueprint Map Editor focused!)
  const buildCategories = useMemo<BuildPaletteCategory[]>(
    () => [
      {
        id: 'terrain',
        label: 'Terrain',
        icon: <Paintbrush />,
        count: terrainCatalog.items.length,
        subFilters: ['Water', 'Land', 'Stone', 'Dungeon']
      },
      {
        id: 'props',
        label: 'Props',
        icon: <Box />,
        count: libraryObjects.length + PREDEFINED_OBJECTS.length,
        subFilters: ['Library', 'Containers', 'Doors & Portals', 'Interactables', 'Environment']
      },
      {
        id: 'spawners',
        label: 'Spawners',
        icon: <Skull />,
        count: monsters.length
      },
      {
        id: 'generate',
        label: 'Generate',
        icon: <Sparkles />
      }
    ],
    [terrainCatalog.items.length, libraryObjects.length, monsters.length]
  )

  const buildItems = useMemo<BuildPaletteItem[]>(() => {
    if (paletteCat === 'terrain') {
      return terrainCatalog.items.map((tile) => ({
        id: `t-${tile.gid}`,
        label: tile.label,
        subFilter: tile.group,
        badge: tile.group === 'Water' ? 'SEA' : undefined,
        description: tile.description,
        active: tool === 'paint' && selectedGid === tile.gid,
        art: (
          <TilesetTileThumb
            tileset={terrainCatalog.tileset}
            gid={tile.gid}
            fallbackClass={tile.fallbackClass}
            size={48}
          />
        ),
        previewArt: (
          <TilesetTileThumb
            tileset={terrainCatalog.tileset}
            gid={tile.gid}
            fallbackClass={tile.fallbackClass}
            size={56}
          />
        ),
        onPick: () => {
          setSelectedGid(tile.gid)
          setTool('paint')
        }
      }))
    }

    if (paletteCat === 'props') {
      const libCards: BuildPaletteItem[] = libraryObjects.map((o) => ({
        id: `lib-${o.id}`,
        label: o.name,
        subFilter: 'Library',
        badge: o.collision === 'passable' ? 'WALK' : undefined,
        description: o.description || 'Reusable custom map object from your Library. Click map to stamp.',
        active: tool === 'object' && quickProp?.id === o.id,
        art: <PropThumb image={o.image} name={o.name} sizeClass="h-11 w-11" />,
        previewArt: <PropThumb image={o.image} name={o.name} sizeClass="h-12 w-12" />,
        onPick: () => {
          setQuickProp(o)
          setTool('object')
        }
      }))
      const builtinCards: BuildPaletteItem[] = PREDEFINED_OBJECTS.map((o) => ({
        id: `pre-${o.id}`,
        label: o.name,
        subFilter: o.category,
        badge: o.collision === 'passable' ? 'WALK' : undefined,
        description: `${o.description} Click anywhere on the map to stamp.`,
        active: tool === 'object' && quickProp?.id === o.id,
        art: <PropThumb image={o.image} name={o.name} sizeClass="h-11 w-11" />,
        previewArt: <PropThumb image={o.image} name={o.name} sizeClass="h-12 w-12" />,
        onPick: () => {
          setQuickProp(o)
          setTool('object')
        }
      }))
      return [
        ...libCards,
        ...builtinCards,
        {
          id: 'prop-custom-img',
          label: 'Custom Art',
          subFilter: 'Library',
          badge: '+',
          description: 'Pick any image asset from your library and drop it as a new Prop Template.',
          art: <ImagePlus className="h-7 w-7 text-accent" />,
          onPick: () => void addCustomPropFromImage()
        }
      ]
    }

    if (paletteCat === 'spawners') {
      return monsters.map((m) => {
        const cr = m.facts?.cr !== undefined ? `CR ${String(m.facts.cr)}` : undefined
        const typeStr = m.facts?.type ? String(m.facts.type) : 'Creature'
        return {
          id: `mon-${m.id}`,
          label: m.name,
          badge: cr,
          description: `${typeStr} spawner marker. Pick this card, then click anywhere on the blueprint to drop a spawner.`,
          active: tool === 'spawner' && quickMonster?.id === m.id,
          art: (
            <div className="flex h-11 w-11 flex-col items-center justify-center border border-alert/35 bg-alert/10 text-alert">
              <Skull className="h-5 w-5" />
            </div>
          ),
          onPick: () => {
            setQuickMonster({ id: m.id, name: m.name })
            setTool('spawner')
          }
        }
      })
    }

    // Generate & Media quick cards
    return [
      {
        id: 'gen-tray',
        label: 'Generator',
        badge: 'PROC',
        description: 'Open full Procedural Map Generator with seed, biome, island, and dungeon controls.',
        active: openSlates.includes('generator'),
        art: <Sparkles className="h-7 w-7 text-accent" />,
        onPick: () => toggleSlate('generator')
      },
      {
        id: 'gen-archipelago',
        label: 'Archipelago',
        badge: 'SEA',
        description: 'Generate a fresh 64×64 island chain surrounded by ocean.',
        art: <Waves className="h-7 w-7 text-tint-cyan" />,
        onPick: () => void handleGenerate({ type: 'overworld', kind: 'archipelago', width: 200, height: 200, seed: String(Math.floor(Math.random() * 999999)), config: {} })
      },
      {
        id: 'gen-stamped',
        label: 'Continent',
        badge: 'LAND',
        description: 'Generate a fresh 64×64 landmass continent.',
        art: <Mountain className="h-7 w-7 text-ok" />,
        onPick: () => void handleGenerate({ type: 'overworld', kind: 'stamped', width: 200, height: 200, seed: String(Math.floor(Math.random() * 999999)), config: {} })
      },
      {
        id: 'gen-dungeon',
        label: 'Dungeon',
        badge: 'BSP',
        description: 'Generate a procedural dungeon rooms & corridors blueprint.',
        art: <Compass className="h-7 w-7 text-warn" />,
        onPick: () => void handleGenerate({ type: 'dungeon', kind: 'bsp', width: 200, height: 200, seed: String(Math.floor(Math.random() * 999999)), config: {} })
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
  }, [
    paletteCat,
    terrainCatalog,
    tool,
    selectedGid,
    libraryObjects,
    quickProp,
    monsters,
    quickMonster,
    openSlates
  ])

  const buildControls =
    paletteCat === 'terrain' ? (
      <div className="flex flex-wrap items-center gap-1.5">
        {/* Paint Mode Selector: Brush, Click-Drag Rect Fill, Straight Line, Flood Fill Bucket, Eyedropper */}
        <div className="flex items-center border border-line/50 tone-panel-60 divide-x divide-line/40">
          {(
            [
              { id: 'brush', label: 'Brush', key: 'B', icon: <Paintbrush className="h-3 w-3" /> },
              { id: 'rect', label: 'Rect', key: 'U', icon: <Square className="h-3 w-3" /> },
              { id: 'line', label: 'Line', key: 'L', icon: <Minus className="h-3 w-3" /> },
              { id: 'fill', label: 'Fill', key: 'G', icon: <PaintBucket className="h-3 w-3" /> },
              { id: 'eyedropper', label: 'Pick', key: 'I', icon: <Pipette className="h-3 w-3" /> }
            ] as const
          ).map((m) => {
            const active = (tool === 'paint' || tool === 'erase') && paintMode === m.id
            return (
              <button
                key={m.id}
                type="button"
                title={`${m.label} (${m.key})${m.id === 'brush' ? ' · Hold Shift for Line · Alt+Click to Eyedrop' : ''}`}
                onClick={() => {
                  setPaintMode(m.id)
                  if (tool !== 'paint' && tool !== 'erase') setTool('paint')
                }}
                className={cn(
                  'flex h-6 items-center gap-1 px-1.5 font-label text-[9.5px] font-bold caps-5 transition-colors cursor-pointer',
                  active ? 'bg-accent/20 text-accent' : 'text-dim hover:text-ink'
                )}
              >
                {m.icon}
                <span>{m.label}</span>
              </button>
            )
          })}
        </div>

        {/* Brush Sizes (1x, 2x, 3x, 5x) */}
        {(paintMode === 'brush' || paintMode === 'line') && (
          <div className="flex items-center gap-0.5 border-l border-line/40 pl-1.5">
            {[1, 2, 3, 5].map((size) => (
              <button
                key={size}
                type="button"
                onClick={() => setBrushSize(size)}
                title={`Brush ${size}×${size} tiles`}
                className={cn(
                  'flex h-6 w-6 items-center justify-center border font-data text-[10px] font-bold cursor-pointer',
                  brushSize === size
                    ? 'border-accent bg-accent/20 text-accent'
                    : 'border-line/50 tone-panel-60 text-dim hover:text-ink'
                )}
              >
                {size}×
              </button>
            ))}
          </div>
        )}

        {/* Erase Toggle (works with Brush, Rect, Line, and Flood Fill!) */}
        <button
          type="button"
          onClick={() => setTool(tool === 'erase' ? 'paint' : 'erase')}
          title="Toggle Erase mode (E) — works with Brush, Rect, Line, and Fill"
          className={cn(
            'flex h-6 items-center gap-1 border px-2 font-label text-[9.5px] font-bold caps-5 cursor-pointer',
            tool === 'erase'
              ? 'border-alert bg-alert/20 text-alert'
              : 'border-line/50 tone-panel-60 text-dim hover:text-ink'
          )}
        >
          <Eraser className="h-3 w-3" />
          Erase
        </button>

        {/* Wangset Auto-Tile Blend Toggle */}
        <button
          type="button"
          onClick={() => setUseWang((v) => !v)}
          title="Auto-blend terrain transitions & coastlines using Wang tileset rules"
          className={cn(
            'flex h-6 items-center gap-1 border px-2 font-label text-[9.5px] font-bold caps-5 cursor-pointer',
            useWang
              ? 'border-ok/60 bg-ok/15 text-ok'
              : 'border-line/50 tone-panel-60 text-dim hover:text-ink'
          )}
        >
          <Wand2 className="h-3 w-3" />
          Wang {useWang ? 'ON' : 'OFF'}
        </button>
      </div>
    ) : paletteCat === 'props' && quickProp ? (
      <span className="font-ui text-[11px] text-accent">
        Stamping <strong>{quickProp.name}</strong> · Click map · Right-click cancels
      </span>
    ) : paletteCat === 'spawners' && quickMonster ? (
      <span className="font-ui text-[11px] text-alert">
        Placing <strong>{quickMonster.name}</strong> · Click map · Right-click cancels
      </span>
    ) : undefined

  const buildTrailing =
    paletteCat === 'props' ? (
      <Button
        size="sm"
        variant="ghost"
        onClick={() => setAddObjectAt({ x: Math.round(draft.size.w / 2), y: Math.round(draft.size.h / 2) })}
      >
        Full Modal…
      </Button>
    ) : paletteCat === 'spawners' ? (
      <Button
        size="sm"
        variant="ghost"
        onClick={() => setAddSpawnerAt({ x: Math.round(draft.size.w / 2), y: Math.round(draft.size.h / 2) })}
      >
        Custom…
      </Button>
    ) : undefined

  const railTabs: { id: MapRailTabId; label: string; heading: string; icon: typeof Layers; count: number }[] = [
    { id: 'layers', label: 'Layers', heading: 'Blueprint Layers', icon: Layers3, count: draft.layers.length },
    { id: 'props', label: 'Props', heading: 'Prop Templates', icon: Box, count: propList.length },
    { id: 'markers', label: 'Markers', heading: 'Spawner Markers', icon: Skull, count: markerList.length }
  ]
  const activeRail = railTabs.find((t) => t.id === railTab) ?? railTabs[0]

  const leftPanel = (
    <div className="flex h-full min-h-0 flex-col select-none">
      <div className="flex flex-col gap-1.5 border-b border-line/40 tone-panel-50 p-2">
        <div className="grid grid-cols-3 border border-line/50 tone-well-40">
          {railTabs.map((t) => {
            const Icon = t.icon
            const active = railTab === t.id
            return (
              <button
                key={t.id}
                type="button"
                title={`${t.label} (${t.count})`}
                onClick={() => setRailTab(t.id)}
                className={cn(
                  'flex flex-col items-center justify-center gap-0.5 py-1.5 transition-colors cursor-pointer',
                  active ? 'bg-accent/15 text-ink shadow-[inset_0_-2px_0_var(--color-accent)]' : 'text-dim hover:bg-ink/[0.04] hover:text-ink'
                )}
              >
                <Icon className={cn('h-3.5 w-3.5', active ? 'text-accent' : 'text-faint')} />
                <span className="font-data text-[9.5px] leading-none">{t.count}</span>
              </button>
            )
          })}
        </div>

        <div className="flex items-center justify-between gap-1 px-0.5 text-[11px]">
          <span className="truncate font-bold caps text-dim">{activeRail.heading}</span>
          {railTab === 'props' && (
            <button
              type="button"
              onClick={() => {
                setPaletteCat('props')
                setPaletteHeight('compact')
              }}
              className="flex items-center gap-0.5 font-label text-[9.5px] font-bold caps-5 text-accent hover:text-ink cursor-pointer"
            >
              <Plus className="h-3 w-3" /> Catalog
            </button>
          )}
          {railTab === 'markers' && (
            <button
              type="button"
              onClick={() => {
                setPaletteCat('spawners')
                setPaletteHeight('compact')
              }}
              className="flex items-center gap-0.5 font-label text-[9.5px] font-bold caps-5 text-alert hover:text-ink cursor-pointer"
            >
              <Plus className="h-3 w-3" /> Catalog
            </button>
          )}
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        {railTab === 'layers' && (
          <LayerDeck
            open
            embedded
            onClose={() => undefined}
            layers={draft.layers}
            activeLayerId={activeTileLayer?.id ?? null}
            onSelectActiveLayer={(id) => {
              const picked = findLayer(draft.layers, id)
              if (picked?.kind === 'tiles') {
                setActiveLayerId(id)
              } else if (picked && (picked.kind === 'object' || picked.kind === 'image')) {
                setSelected(id)
                setSelectedSpawnerId(null)
              }
            }}
            onChangeLayers={(layers) => change({ ...draft, layers })}
            onAddTileLayer={addTileLayer}
            onAddImageLayer={() => addPicture()}
            onAddObject={() => {
              setPaletteCat('props')
              setPaletteHeight('compact')
            }}
            onAddSpawner={() => {
              setPaletteCat('spawners')
              setPaletteHeight('compact')
            }}
            onAddGroup={addGroup}
          />
        )}

        {railTab === 'props' && (
          <div className="flex flex-col divide-y divide-line/25">
            {propList.length === 0 ? (
              <div className="p-3 text-[11px] text-faint">
                No prop templates yet. Pick any sprite card from the bottom Props catalog and click the map to stamp it.
              </div>
            ) : (
              propList.map((o) => {
                const compCount = o.comps?.length ?? 0
                return (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => {
                      setSelected(o.id)
                      setSelectedSpawnerId(null)
                    }}
                    onContextMenu={(e) => propMenu(o, e)}
                    className={cn(
                      'flex items-center gap-2.5 px-2.5 py-2 text-left transition-colors cursor-pointer',
                      selected === o.id
                        ? 'border-l-2 border-l-accent bg-accent/15 text-ink'
                        : 'text-dim hover:tone-card-40 hover:text-ink'
                    )}
                  >
                    <PropThumb image={o.image} name={o.name || 'Prop'} sizeClass="h-8 w-8" />
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="truncate text-[12px] font-semibold text-ink">{o.name || 'Prop Template'}</span>
                      <div className="flex items-center gap-1.5 font-data text-[9.5px] text-faint">
                        <span className="caps">{o.collision ?? 'solid'}</span>
                        {compCount > 0 && (
                          <span className="border border-accent/40 bg-accent/10 px-1 text-accent">
                            {compCount} pieces
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                )
              })
            )}
          </div>
        )}

        {railTab === 'markers' && (
          <div className="flex flex-col divide-y divide-line/25">
            {markerList.length === 0 ? (
              <div className="p-3 text-[11px] text-faint">
                No spawner markers yet. Pick a creature card in the bottom Spawners catalog and click the map to place one.
              </div>
            ) : (
              markerList.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    setSelected(null)
                    setSelectedSpawnerId(s.id)
                  }}
                  className={cn(
                    'flex flex-col gap-0.5 px-2.5 py-2 text-left transition-colors cursor-pointer',
                    selectedSpawnerId === s.id
                      ? 'border-l-2 border-l-alert bg-alert/10 text-ink'
                      : 'text-dim hover:tone-card-40 hover:text-ink'
                  )}
                >
                  <span className="truncate text-[12px] font-semibold text-ink">{s.name}</span>
                  <span className="truncate font-data text-[10px] text-faint">
                    {s.monsterId} · {s.disposition}
                  </span>
                </button>
              ))
            )}
          </div>
        )}
      </div>

      <div className="border-t border-line/40 tone-well-50">
        <button
          type="button"
          onClick={() => setOverlaysExpanded(!overlaysExpanded)}
          className="flex w-full items-center justify-between px-2.5 py-1.5 text-left font-label text-[9.5px] font-bold caps-8 text-dim hover:text-ink cursor-pointer"
        >
          <span className="flex items-center gap-1.5">
            <Layers className="h-3 w-3 text-accent-soft" />
            <span>Overlays</span>
          </span>
          {overlaysExpanded ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
        </button>
        {overlaysExpanded ? (
          <div className="max-h-36 overflow-y-auto border-t border-line/30">
            <CanvasLayerList reorderable={false} />
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-1 px-2 pb-2">
            {overlayLayers.map((l) => (
              <button
                key={l.id}
                type="button"
                title={`${l.label}: click to ${l.visible ? 'hide' : 'show'}${l.locked ? ' (Locked)' : ''}`}
                onClick={() => canvasStore.getState().toggleLayerVisible(l.id)}
                className={cn(
                  'truncate border px-1.5 py-0.5 text-center font-label text-[9px] font-bold caps-5 transition-colors cursor-pointer',
                  l.locked
                    ? 'border-warn/60 bg-warn/10 text-warn'
                    : l.visible
                      ? 'border-accent/60 bg-accent/12 text-accent'
                      : 'border-line/30 text-faint hover:text-dim'
                )}
              >
                {l.label}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )

  const rightTitle = object
    ? `Prop · ${object.name || 'Unnamed'}`
    : picture
      ? `Image · ${picture.name || 'Picture'}`
      : selectedSpawner
        ? `Spawner · ${selectedSpawner.name}`
        : 'Blueprint Overview'

  const gridCols = Math.round(draft.size.w / (draft.tile.w || 32))
  const gridRows = Math.round(draft.size.h / (draft.tile.h || 32))

  const rightPanel = object ? (
    <ObjectPanel
      key={object.id}
      object={object}
      isExpanded={isDrawerExpanded}
      onToggleExpand={() => setIsDrawerExpanded((prev) => !prev)}
      onChange={setObject}
      onClose={() => setSelected(null)}
      onDuplicate={() => duplicateObject(object)}
      onDelete={() => deleteObject(object.id)}
      onBringToFront={() => change({ ...draft, layers: moveLayer(draft.layers, object.id, draft.layers.length - 1) })}
      onSendToBack={() => change({ ...draft, layers: moveLayer(draft.layers, object.id, 0) })}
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
            {gridCols}×{gridRows} <span className="font-normal text-dim">({draft.tile.w || 32}px)</span>
          </div>
        </div>
        <div className="shell-slate border-l-2 border-l-accent px-2.5 py-2">
          <div className="font-label text-[9px] caps-8 text-faint">Contents</div>
          <div className="mt-0.5 font-bold text-ink">
            {draft.layers.length} layers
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
              <span className="text-ok">{terrainStats.landPct}% Land</span>
              {terrainStats.hasWater && (
                <>
                  {' · '}
                  <span className="text-tint-cyan">{terrainStats.waterPct}% Water</span>
                </>
              )}
            </span>
          </div>
          <div className="flex h-1.5 w-full overflow-hidden bg-tint-cyan/35">
            <div className="h-full bg-ok/80" style={{ width: `${terrainStats.landPct}%` }} />
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-1.5">
        <Button size="sm" variant="secondary" icon={<Sparkles className="h-3.5 w-3.5" />} onClick={() => ensureSlateOpen('generator')}>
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
    <div className="relative flex min-h-0 flex-1 flex-col gap-2">
      <EntryHeader
        title={showName(draft.name)}
        kind={
          !usage ? 'Map Blueprint'
          : !usedBy ? 'Map Blueprint · usage unavailable'
          : usedBy.length
            ? `Map Blueprint · imported by ${usedBy.join(', ')}`
            : 'Map Blueprint · reusable template'
        }
        onMenu={(e) => entryMenuAt(e, 'map', draft.id, draft.name)}
      >
        {pending && (
          <Button size="sm" variant="ghost" onClick={() => {
            setPending(null)
            setUndoStack([])
            setRedoStack([])
          }}>Discard pending edits</Button>
        )}
        <Button
          size="sm"
          variant={pending || !draft.subdivision ? 'primary' : 'secondary'}
          disabled={saved.status === 'saving'}
          title={
            draft.subdivision
              ? `${draft.subdivision.cells.length} canonical Voronoi cells ready for World region painting — click to review or regenerate`
              : 'Required: generate canonical Voronoi cells so this map blueprint can be painted into World regions.'
          }
          onClick={() => setReview({})}
        >
          {pending
            ? 'Review terrain & Voronoi'
            : draft.subdivision
              ? `Voronoi · ${draft.subdivision.cells.length} cells`
              : 'Generate Voronoi (required)'}
        </Button>
        {!pending && <SaveState status={saved.status} error={saved.error} />}
      </EntryHeader>
      {review && (
        <CellPreviewDialog map={draft} file={review.file} onClose={() => setReview(null)}
          onApply={map => {
            saved.reset(map)
            setPending(null)
            setReview(null)
            if (review.file) {
              setUndoStack([])
              setRedoStack([])
            }
          }} />
      )}

      <div className="relative min-h-0 flex-1 overflow-hidden border border-line bg-panel">
        {draft.layers.length > 0 ? (
          <div
            onContextMenuCapture={(e) => {
              if (hasActiveCanvasMode) {
                e.preventDefault()
                e.stopPropagation()
                cancelActiveMode(false)
              }
            }}
            className="relative h-full w-full overflow-hidden"
          >
            <MapCanvas
              map={draft}
              place={`map.${draft.id}`}
              suspendHits={hasActiveCanvasMode}
              onZoom={setZoom}
              onBlank={() => {
                setSelected(null)
                setSelectedSpawnerId(null)
              }}
              onBlankMenu={hasActiveCanvasMode ? undefined : mapMenu}
              objects={
                !showProps || lockProps
                  ? undefined
                  : {
                      selected,
                      onPick: (o) => {
                        setSelected(o.id)
                        setSelectedSpawnerId(null)
                      },
                      onMenu: (o, e) => propMenu(o, e),
                      onChange: (id, patch) =>
                        commitChange({
                          ...draft,
                          layers: changeLayer(draft.layers, id, (l) => ({ ...l, ...patch }) as MapLayer)
                        })
                    }
              }
              overlay={
                <>
                  {showGrid && (
                    <div
                      aria-hidden
                      className="pointer-events-none absolute inset-0 z-[5]"
                      style={{
                        width: draft.size.w,
                        height: draft.size.h,
                        backgroundSize: `${draft.tile.w || 32}px ${draft.tile.h || 32}px`,
                        backgroundImage: `linear-gradient(to right, rgba(255,255,255,${gridOpacity}) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,${gridOpacity}) 1px, transparent 1px)`
                      }}
                    />
                  )}

                  {(tool === 'paint' || tool === 'erase' || tool === 'object' || tool === 'spawner') && (
                    <MapInteractionOverlay
                      map={draft}
                      tool={tool}
                      paintMode={paintMode}
                      useWang={useWang}
                      activeTilesetId={activeTilesetId}
                      activeTileLayer={activeTileLayer}
                      selectedGid={selectedGid}
                      brushSize={brushSize}
                      brushShape={brushShape}
                      brushFalloff={brushFalloff}
                      brushDensity={brushDensity}
                      activeStamp={activeStamp}
                      propBrush={propBrush}
                      zoom={zoom}
                      onStrokeStart={pushUndoSnapshot}
                      onCommitTileIndices={handleCommitTileIndices}
                      onSampleGid={(gid) => {
                        setSelectedGid(gid)
                        setPaintMode('brush')
                        setTool('paint')
                      }}
                      onPlaceObject={placeObject}
                      onPlaceObjectBatch={placeObjectBatch}
                      onPlaceSpawner={handlePlaceSpawner}
                      onCancelTool={() => cancelActiveMode(true)}
                    />
                  )}

                  {showMarkers && (
                    <SpawnerLayer
                      spawners={draft.spawners ?? []}
                      selectedId={selectedSpawnerId}
                      onSelect={
                        lockMarkers
                          ? () => undefined
                          : (spawner) => {
                              setSelected(null)
                              setSelectedSpawnerId(spawner.id)
                            }
                      }
                      onMove={lockMarkers ? () => undefined : handleMoveSpawner}
                      onMenu={
                        lockMarkers
                          ? undefined
                          : (spawner, e) => {
                              openMenu(e, `${spawner.name} (Marker)`, [
                                {
                                  label: 'Rotate 90°',
                                  icon: <RotateCw />,
                                  onSelect: () =>
                                    handleUpdateSpawner({
                                      ...spawner,
                                      facing: ((spawner.facing ?? 0) + 90) % 360
                                    })
                                },
                                {
                                  label: 'Delete Spawner Marker',
                                  icon: <Trash2 />,
                                  danger: true,
                                  onSelect: () => handleDeleteSpawner(spawner.id)
                                }
                              ])
                            }
                      }
                    />
                  )}
                </>
              }
              className="h-full"
            />

            {/* Single Clean Top Floating Toolbar (Visual Novel Director Slate Pattern — 100% Full-Bleed Canvas) */}
            <div
              data-slate-avoid="top"
              className="pointer-events-auto absolute inset-x-3 top-2.5 z-30 flex flex-wrap items-center justify-between gap-2"
            >
              {/* Left: Undo/Redo + Telemetry */}
              <div className="flex items-center gap-1.5">
                <div className="flex items-center divide-x divide-line/40 border border-line/60 tone-panel-90 shadow-panel">
                  <button
                    type="button"
                    disabled={undoStack.length === 0}
                    onClick={handleUndo}
                    title="Undo (Ctrl+Z)"
                    className="flex h-7 w-7 items-center justify-center text-dim hover:text-ink disabled:opacity-30 cursor-pointer"
                  >
                    <Undo2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={redoStack.length === 0}
                    onClick={handleRedo}
                    title="Redo (Ctrl+Shift+Z)"
                    className="flex h-7 w-7 items-center justify-center text-dim hover:text-ink disabled:opacity-30 cursor-pointer"
                  >
                    <Redo2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="pointer-events-none flex h-7 items-center gap-2 border border-line/60 tone-panel-90 px-2.5 font-data text-[10px] text-dim shadow-panel">
                  <strong className="text-ink">{Math.round(zoom * 100)}%</strong>
                  <span className="text-line/70">·</span>
                  <strong className="text-secondary-ink">
                    {gridCols}×{gridRows}
                  </strong>
                  {terrainStats && terrainStats.hasWater && (
                    <>
                      <span className="text-line/70">·</span>
                      <span className="text-ok">{terrainStats.landPct}% Land</span>
                      <span className="text-tint-cyan">{terrainStats.waterPct}% Water</span>
                    </>
                  )}
                </div>
              </div>

              {/* Center: Modular Registered Canvas Tools (modal / stroke / armed / one-shot) */}
              <div className="flex items-center gap-1 border border-line/60 tone-panel-90 p-0.5 shadow-panel">
                {registeredMapTools.map((t) => {
                  const active = tool === t.id
                  const titleText = [
                    t.shortcut ? `${t.label} (${t.shortcut})` : t.label,
                    t.mode === 'armed' ? 'Armed: left-click to place, right-click/Esc disarms' : t.description
                  ]
                    .filter(Boolean)
                    .join(' — ')
                  return (
                    <button
                      key={t.id}
                      type="button"
                      title={titleText}
                      onClick={() => {
                        handleSelectTool(t.id as MapTool)
                      }}
                      className={cn(
                        'inline-flex h-6 items-center gap-1 border px-2 font-ui text-[10.5px] font-semibold transition-colors cursor-pointer',
                        active
                          ? 'border-accent bg-accent text-on-accent'
                          : 'border-transparent text-dim hover:text-ink'
                      )}
                    >
                      <NamedIcon name={t.icon} className="h-3 w-3 shrink-0" />
                      <span>{t.label}</span>
                      {active && t.mode === 'armed' && (
                        <span className="ml-0.5 h-1.5 w-1.5 rounded-full bg-on-accent/90" title="Armed — right-click or Esc to disarm" />
                      )}
                    </button>
                  )
                })}
              </div>

              {/* Right: Focused Slate Triggers (zero modals!) */}
              <div className="flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  onClick={() => setShowGrid((v) => !v)}
                  title="Toggle Tile Grid Overlay"
                  className={cn(
                    'inline-flex h-6 items-center gap-1 border px-2 font-ui text-[10px] font-semibold shadow-panel cursor-pointer',
                    showGrid
                      ? 'border-accent/70 bg-accent/15 text-accent tone-panel-90'
                      : 'border-line/55 tone-panel-90 text-dim hover:border-accent hover:text-ink'
                  )}
                >
                  <Grid className="h-3 w-3" />
                  <span>Grid</span>
                </button>

                <button
                  type="button"
                  onClick={() => toggleSlate('canvas')}
                  title="Toggle Canvas & Grid Alignment Slate (small maps, image-first grid snap)"
                  className={cn(
                    'inline-flex h-6 items-center gap-1 border px-2 font-ui text-[10px] font-semibold shadow-panel cursor-pointer',
                    openSlates.includes('canvas')
                      ? 'border-accent bg-accent text-on-accent'
                      : 'border-line/55 tone-panel-90 text-dim hover:border-accent hover:text-ink'
                  )}
                >
                  <Maximize2 className="h-3 w-3" />
                  <span>Canvas</span>
                </button>

                <button
                  type="button"
                  onClick={() => toggleSlate('layers')}
                  title="Toggle Layers & Outliner Slate"
                  className={cn(
                    'inline-flex h-6 items-center gap-1 border px-2 font-ui text-[10px] font-semibold shadow-panel cursor-pointer',
                    openSlates.includes('layers')
                      ? 'border-accent bg-accent text-on-accent'
                      : 'border-line/55 tone-panel-90 text-dim hover:border-accent hover:text-ink'
                  )}
                >
                  <Layers3 className="h-3 w-3" />
                  <span>Layers</span>
                  <span className="font-data text-[9px]">{draft.layers.length}</span>
                </button>

                <button
                  type="button"
                  onClick={() => toggleSlate('catalog')}
                  title="Toggle Tiles, Props & Spawners Catalog Slate"
                  className={cn(
                    'inline-flex h-6 items-center gap-1 border px-2 font-ui text-[10px] font-semibold shadow-panel cursor-pointer',
                    openSlates.includes('catalog')
                      ? 'border-tint-cyan bg-tint-cyan text-on-accent'
                      : 'border-line/55 tone-panel-90 text-dim hover:border-tint-cyan hover:text-ink'
                  )}
                >
                  <Box className="h-3 w-3" />
                  <span>Catalog</span>
                </button>

                <button
                  type="button"
                  onClick={() => toggleSlate('tilesets')}
                  title="Toggle Map Tilesets Slate (Overworld, Interior, Custom PNGs)"
                  className={cn(
                    'inline-flex h-6 items-center gap-1 border px-2 font-ui text-[10px] font-semibold shadow-panel cursor-pointer',
                    openSlates.includes('tilesets')
                      ? 'border-accent bg-accent text-on-accent'
                      : 'border-line/55 tone-panel-90 text-dim hover:border-accent hover:text-ink'
                  )}
                >
                  <ImagePlus className="h-3 w-3" />
                  <span>Tilesets</span>
                  <span className="font-data text-[9px]">{draft.tilesets.length}</span>
                </button>

                <button
                  type="button"
                  onClick={() => toggleSlate('generator')}
                  title="Toggle Procedural Map Generator & Singular Stamps Slate"
                  className={cn(
                    'inline-flex h-6 items-center gap-1 border px-2 font-ui text-[10px] font-semibold shadow-panel cursor-pointer',
                    openSlates.includes('generator')
                      ? 'border-accent bg-accent text-on-accent'
                      : 'border-line/55 tone-panel-90 text-dim hover:border-accent hover:text-ink'
                  )}
                >
                  <Sparkles className="h-3 w-3" />
                  <span>Generate</span>
                </button>

                <button
                  type="button"
                  onClick={importInto}
                  title="Import Tiled (.tmj) or image map"
                  className="inline-flex h-6 items-center gap-1 border border-line/55 tone-panel-90 px-2 font-ui text-[10px] font-semibold text-dim shadow-panel hover:border-accent hover:text-ink cursor-pointer"
                >
                  <FileUp className="h-3 w-3" />
                  <span>Import</span>
                </button>
              </div>
            </div>

            {/* Compact Swatch-First Contextual Paint Strip (no giant forced catalog!) */}
            {(tool === 'paint' || tool === 'erase') && (
              <div
                data-slate-avoid="top"
                className="pointer-events-auto absolute left-1/2 top-11 z-30 flex -translate-x-1/2 flex-wrap items-center gap-1.5 border border-accent/45 tone-panel-95 px-2 py-1 shadow-panel"
              >
                {/* Single Active Tile Swatch -> Click to pick any terrain/tile in a clean popover */}
                {terrainCatalog.tileset && (
                  <Popover
                    align="start"
                    side="bottom"
                    className="w-[340px] p-2.5"
                    title="Pick active tile / terrain"
                    trigger={
                      <span className="inline-flex h-7 cursor-pointer items-center gap-1.5 border border-line/60 tone-well-70 px-1.5 hover:border-accent">
                        <span className="h-5 w-5 shrink-0 overflow-hidden border border-line/50">
                          <TilesetTileThumb
                            tileset={terrainCatalog.tileset}
                            gid={selectedGid}
                            fallbackClass={terrainCatalog.items.find((t) => t.gid === selectedGid)?.fallbackClass ?? 'tone-well-60'}
                            size={20}
                          />
                        </span>
                        <span className="max-w-[96px] truncate font-ui text-[10.5px] font-semibold text-ink">
                          {terrainCatalog.items.find((t) => t.gid === selectedGid)?.label ?? `Tile #${selectedGid}`}
                        </span>
                        <ChevronDown className="h-3 w-3 text-faint" />
                      </span>
                    }
                  >
                    {(close) => (
                      <div className="flex flex-col gap-2 font-ui">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-label text-[9.5px] font-bold caps-10 text-accent">
                            {terrainCatalog.tileset?.name}
                          </span>
                          {draft.tilesets.length > 1 && (
                            <div className="w-36">
                              <BrowsePick
                                value={terrainCatalog.tileset?.id ?? null}
                                placeholder="Tileset…"
                                clearable={false}
                                options={draft.tilesets.map((ts) => ({
                                  value: ts.id,
                                  label: ts.name,
                                  group: 'Tilesets'
                                }))}
                                onChange={(id) => {
                                  if (!id) return
                                  setActiveTilesetId(id)
                                  const ts = draft.tilesets.find((t) => t.id === id)
                                  if (ts) setSelectedGid(resolveTilesetHandler(ts)?.defaultGid(ts) ?? ts.first)
                                }}
                              />
                            </div>
                          )}
                        </div>
                        <div className="grid max-h-64 grid-cols-4 gap-1.5 overflow-y-auto pr-0.5">
                          {terrainCatalog.items.map((item) => (
                            <button
                              key={item.gid}
                              type="button"
                              onClick={() => {
                                setSelectedGid(item.gid)
                                setTool('paint')
                                close()
                              }}
                              className={cn(
                                'flex flex-col items-center gap-1 border p-1 transition-colors cursor-pointer',
                                selectedGid === item.gid
                                  ? 'border-accent bg-accent/18 text-ink'
                                  : 'border-line/45 tone-well-60 text-dim hover:border-accent/60 hover:text-ink'
                              )}
                            >
                              <TilesetTileThumb
                                tileset={terrainCatalog.tileset}
                                gid={item.gid}
                                fallbackClass={item.fallbackClass}
                                size={36}
                              />
                              <span className="w-full truncate text-center text-[9.5px] font-semibold">{item.label}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </Popover>
                )}

                {/* Mode Switcher */}
                <div className="flex items-center border border-line/50 tone-well-60">
                  {(
                    [
                      { id: 'brush', label: 'Brush', icon: <Paintbrush className="h-3 w-3" /> },
                      { id: 'rect', label: 'Rect', icon: <Square className="h-3 w-3" /> },
                      { id: 'line', label: 'Line', icon: <Minus className="h-3 w-3" /> },
                      { id: 'fill', label: 'Fill', icon: <PaintBucket className="h-3 w-3" /> },
                      { id: 'eyedropper', label: 'Pick', icon: <Pipette className="h-3 w-3" /> },
                      { id: 'stamp', label: 'Stamp', icon: <Stamp className="h-3 w-3" /> }
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      title={m.label}
                      onClick={() => {
                        setPaintMode(m.id)
                        if (m.id === 'stamp' && !activeStamp) ensureSlateOpen('generator')
                      }}
                      className={cn(
                        'inline-flex h-6 items-center gap-1 px-1.5 font-ui text-[10px] font-semibold cursor-pointer',
                        paintMode === m.id ? 'bg-accent text-on-accent' : 'text-dim hover:text-ink'
                      )}
                    >
                      {m.icon}
                      <span className="hidden sm:inline">{m.label}</span>
                    </button>
                  ))}
                </div>

                {/* Single Compact Brush Options Popover (Shape, Size, Falloff, Noise, Wang, Collar) */}
                <Popover
                  align="center"
                  side="bottom"
                  className="w-72 p-3"
                  title="Brush shape, size, falloff & noise"
                  trigger={
                    <span className="inline-flex h-7 cursor-pointer items-center gap-1.5 border border-line/60 tone-well-70 px-2 font-data text-[10px] font-semibold text-ink hover:border-accent">
                      <NamedIcon
                        name={registeredBrushes.find((b) => b.id === brushShape)?.icon ?? 'Circle'}
                        className="h-3 w-3 text-accent"
                      />
                      <span>{brushSize}×</span>
                      {(brushFalloff > 0 || brushDensity < 1) && (
                        <span className="text-accent">
                          {brushFalloff > 0 ? `F${Math.round(brushFalloff * 100)}` : ''}
                          {brushDensity < 1 ? ` N${Math.round(brushDensity * 100)}` : ''}
                        </span>
                      )}
                      <Sliders className="h-3 w-3 text-dim" />
                    </span>
                  }
                >
                  <div className="flex flex-col gap-2.5 font-ui">
                    <div className="flex flex-col gap-1">
                      <span className="font-label text-[9.5px] font-bold caps-10 text-dim">
                        Brush Shape ({registeredBrushes.length})
                      </span>
                      <div className="flex flex-wrap gap-1">
                        {registeredBrushes.map((b) => (
                          <button
                            key={b.id}
                            type="button"
                            onClick={() => setBrushShape(b.id)}
                            className={cn(
                              'inline-flex h-6 items-center gap-1 border px-2 font-ui text-[10.5px] font-semibold cursor-pointer',
                              brushShape === b.id
                                ? 'border-accent bg-accent/18 text-ink'
                                : 'border-line/45 tone-well-60 text-dim hover:border-accent/60 hover:text-ink'
                            )}
                          >
                            <NamedIcon name={b.icon} className="h-3 w-3" />
                            <span>{b.label}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                    <ScrubNumber label="Size" unit="t" value={brushSize} min={1} max={25} step={1} defaultValue={1} onChange={setBrushSize} />
                    <ScrubNumber label="Falloff" unit="%" value={Math.round(brushFalloff * 100)} min={0} max={100} step={5} defaultValue={0} onChange={(v) => setBrushFalloff(v / 100)} />
                    <ScrubNumber label="Density" unit="%" value={Math.round(brushDensity * 100)} min={10} max={100} step={5} defaultValue={100} onChange={(v) => setBrushDensity(v / 100)} />
                    <div className="flex flex-col gap-1.5 border-t border-line/40 pt-2">
                      <Toggle checked={useWang} onChange={setUseWang} label="Wang Auto-Tile Blend" />
                      <Toggle checked={islandCollar} onChange={setIslandCollar} label="Coastal Sand Island Collar" />
                    </div>
                  </div>
                </Popover>

                {paintMode === 'stamp' && activeStamp && (
                  <span className="inline-flex h-6 items-center gap-1 border border-accent/50 bg-accent/12 px-2 font-data text-[10px] text-accent">
                    <Stamp className="h-3 w-3" />
                    {activeStamp.label ?? `${activeStamp.width}×${activeStamp.height}`}
                  </span>
                )}
              </div>
            )}

            {/* Compact Swatch-First Prop Brush Strip */}
            {tool === 'object' && (
              <div
                data-slate-avoid="top"
                className="pointer-events-auto absolute left-1/2 top-11 z-30 flex -translate-x-1/2 flex-wrap items-center gap-1.5 border border-accent/45 tone-panel-95 px-2 py-1 shadow-panel"
              >
                <Popover
                  align="start"
                  side="bottom"
                  className="w-[340px] p-2.5"
                  title="Pick active prop"
                  trigger={
                    <span className="inline-flex h-7 cursor-pointer items-center gap-1.5 border border-line/60 tone-well-70 px-1.5 hover:border-accent">
                      {quickProp ? (
                        <PropThumb image={quickProp.image} name={quickProp.name} sizeClass="h-5 w-5" />
                      ) : (
                        <Box className="h-3.5 w-3.5 text-dim" />
                      )}
                      <span className="max-w-[120px] truncate font-ui text-[10.5px] font-semibold text-ink">
                        {quickProp?.name ?? 'Pick Prop…'}
                      </span>
                      <ChevronDown className="h-3 w-3 text-faint" />
                    </span>
                  }
                >
                  {(close) => (
                    <div className="grid max-h-64 grid-cols-4 gap-1.5 overflow-y-auto pr-0.5 font-ui">
                      {([...libraryObjects, ...PREDEFINED_OBJECTS] as (StoredMapObject | PredefinedObject)[]).map((p, idx) => (
                        <button
                          key={`${p.name}_${idx}`}
                          type="button"
                          onClick={() => {
                            setQuickProp(p)
                            close()
                          }}
                          className={cn(
                            'flex flex-col items-center gap-1 border p-1 cursor-pointer',
                            quickProp?.name === p.name
                              ? 'border-accent bg-accent/18 text-ink'
                              : 'border-line/45 tone-well-60 text-dim hover:border-accent/60 hover:text-ink'
                          )}
                        >
                          <PropThumb image={p.image} name={p.name} sizeClass="h-9 w-9" />
                          <span className="w-full truncate text-center text-[9.5px] font-semibold">{p.name}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </Popover>

                <Popover
                  align="center"
                  side="bottom"
                  className="w-72 p-3"
                  title="Prop brush scale, rotation & drag-scatter"
                  trigger={
                    <span className="inline-flex h-7 cursor-pointer items-center gap-1.5 border border-line/60 tone-well-70 px-2 font-data text-[10px] font-semibold text-ink hover:border-accent">
                      <span>{propBrush.scale.toFixed(2)}×</span>
                      <span>{propBrush.randomRotation ? 'Rnd°' : `${propBrush.rotation}°`}</span>
                      {propBrush.scatter && <span className="text-accent">Scatter</span>}
                      <Sliders className="h-3 w-3 text-dim" />
                    </span>
                  }
                >
                  <div className="flex flex-col gap-2.5 font-ui">
                    <ScrubNumber label="Scale" unit="×" value={propBrush.scale} min={0.25} max={3} step={0.05} defaultValue={1} onChange={(scale) => setPropBrush((b) => ({ ...b, scale }))} />
                    <ScrubNumber label="Jitter" unit="±" value={propBrush.scaleJitter} min={0} max={0.6} step={0.05} defaultValue={0} onChange={(scaleJitter) => setPropBrush((b) => ({ ...b, scaleJitter }))} />
                    <ScrubNumber label="Rotation" unit="°" value={propBrush.rotation} min={0} max={345} step={15} defaultValue={0} onChange={(rotation) => setPropBrush((b) => ({ ...b, rotation }))} />
                    <Toggle
                      checked={propBrush.randomRotation}
                      onChange={(randomRotation) => setPropBrush((b) => ({ ...b, randomRotation }))}
                      label="Randomize Rotation"
                    />
                    <div className="flex flex-col gap-1.5 border-t border-line/40 pt-2">
                      <Toggle
                        checked={propBrush.scatter}
                        onChange={(scatter) => setPropBrush((b) => ({ ...b, scatter }))}
                        label="Drag-to-Scatter Brush"
                      />
                      {propBrush.scatter && (
                        <ScrubNumber label="Spacing" unit="px" value={propBrush.spacing} min={16} max={256} step={8} defaultValue={64} onChange={(spacing) => setPropBrush((b) => ({ ...b, spacing }))} />
                      )}
                    </div>
                  </div>
                </Popover>
              </div>
            )}

            {/* Dockable, Edge-Snapping, Stackable Slates (sensible side-panel defaults; freely undock/resize/stack) */}
            <GraphSlateStackProvider>
              <GraphCanvasSlate
                open={openSlates.includes('layers')}
                storageKey="seven.mapBlueprint.slate.layers.v2"
                defaultDock="left"
                title="Blueprint Layers & Outliner"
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
                    activeCategory={paletteCat}
                    onSelectCategory={(id) => setPaletteCat(id as BlueprintPaletteCat)}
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
                  onSelectActive={(id) => {
                    setActiveTilesetId(id)
                    const ts = draft.tilesets.find((t) => t.id === id)
                    if (ts) setSelectedGid(resolveTilesetHandler(ts)?.defaultGid(ts) ?? ts.first)
                  }}
                  onChange={(tilesets) => commitChange({ ...draft, tilesets })}
                />
              </GraphCanvasSlate>

              <GraphCanvasSlate
                open={openSlates.includes('canvas')}
                storageKey="seven.mapBlueprint.slate.canvas.v2"
                defaultDock="left"
                title="Canvas Size & Grid Alignment"
                shortTitle="Canvas"
                tag="CANVAS"
                defaultWidth={340}
                defaultHeight={520}
                minWidth={300}
                anchor="left"
                zIndex={47}
                onClose={() => toggleSlate('canvas')}
              >
                <MapCanvasSetupPanel
                  map={draft}
                  showGrid={showGrid}
                  gridOpacity={gridOpacity}
                  onToggleGrid={setShowGrid}
                  onGridOpacityChange={setGridOpacity}
                  onUpdateMap={(next) => commitChange(next)}
                  onSelectLayer={(layerId) => setSelected(layerId)}
                />
              </GraphCanvasSlate>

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
                      const layers = [...draft.layers, newObj]
                      change({ ...draft, layers })
                      setSelected(newObj.id)
                      setTool('select')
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
                      change({ ...draft, spawners: [...(draft.spawners ?? []), spawner] })
                      setSelectedSpawnerId(spawner.id)
                      setTool('select')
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
              <Button size="sm" variant="primary" icon={<Maximize2 />} onClick={() => ensureSlateOpen('canvas')}>
                New Small / Image Map
              </Button>
              <Button size="sm" variant="secondary" icon={<Sparkles />} onClick={() => ensureSlateOpen('generator')}>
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
                open={openSlates.includes('canvas')}
                storageKey="seven.mapBlueprint.slate.canvas.v2"
                defaultDock="left"
                title="Canvas Size & Grid Alignment"
                shortTitle="Canvas"
                tag="CANVAS"
                defaultWidth={340}
                defaultHeight={520}
                minWidth={300}
                anchor="left"
                zIndex={47}
                onClose={() => toggleSlate('canvas')}
              >
                <MapCanvasSetupPanel
                  map={draft}
                  showGrid={showGrid}
                  gridOpacity={gridOpacity}
                  onToggleGrid={setShowGrid}
                  onGridOpacityChange={setGridOpacity}
                  onUpdateMap={(next) => commitChange(next)}
                  onSelectLayer={(layerId) => setSelected(layerId)}
                />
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
                  onSelectActive={(id) => {
                    setActiveTilesetId(id)
                    const ts = draft.tilesets.find((t) => t.id === id)
                    if (ts) setSelectedGid(resolveTilesetHandler(ts)?.defaultGid(ts) ?? ts.first)
                  }}
                  onChange={(tilesets) => commitChange({ ...draft, tilesets })}
                />
              </GraphCanvasSlate>
            </GraphSlateStackProvider>
          </div>
        )}

        {/* Full-Viewport Map Generator Studio (zero nested slates-inside-a-slate) */}
        {openSlates.includes('generator') && (
          <div className="absolute inset-0 z-50 flex flex-col bg-bg">
            <MapGeneratorSlateBody
              activeTileset={terrainCatalog.tileset}
              onGenerate={async (cfg) => {
                await handleGenerate(cfg)
                toggleSlate('generator')
              }}
              onArmStamp={(stamp) => {
                setActiveStamp(stamp)
                setTool('paint')
                setPaintMode('stamp')
                toggleSlate('generator')
              }}
              onClose={() => toggleSlate('generator')}
            />
          </div>
        )}
      </div>
    </div>
  )
}

export function MapScreen({ id }: KindScreenProps) {
  const blueprint = useBlueprint(id ?? '')
  const map = blueprint?.map ?? null
  const pictures = useMapPictures(map)
  if (!id) return null
  if (blueprint?.error) return <EmptyState title="Could not load blueprint">{blueprint.error}</EmptyState>
  if (map === false) return <EmptyState title="Gone">This map no longer exists.</EmptyState>
  if (!map || pictures.done < pictures.total)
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
  return <MapEditor key={id} source={map} />
}
