import { useEffect, useState, useMemo, useRef, type MouseEvent } from 'react'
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
  FolderOpen,
  FolderPlus,
  Grid,
  ImagePlus,
  Layers,
  Layers3,
  MapPin,
  Minus,
  Mountain,
  PaintBucket,
  Paintbrush,
  Pentagon,
  Pipette,
  Plus,
  Redo2,
  RotateCw,
  Shield,
  Skull,
  Sparkles,
  Square,
  Trash2,
  Undo2,
  Wand2,
  Waves
} from 'lucide-react'
import {
  ANY_ZOOM,
  changeLayer,
  findLayer,
  mapArea,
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
import { shapeBounds, type Point, type Shape, type ShapeKind } from '@shared/shapes'
import { showName } from '@shared/ids'
import { classifyMapTerrain } from '@shared/game/mapTerrain'
import { PREDEFINED_OBJECTS, type PredefinedObject } from '@shared/game/predefinedObjects'
import type { StoredMapObject } from '@shared/game/mapObjects'
import type { KindScreenProps } from '../../registries/kinds'
import {
  Button,
  EmptyState,
  EntryHeader,
  LoadingScreen,
  SaveState,
  askText,
  openMenu,
  useDraft,
  type MenuEvent
} from '../ui'
import {
  CanvasEditorShell,
  CanvasLayerList,
  createCanvasStore,
  type CanvasLayerState
} from '../canvasEditor'
import { cn } from '../../lib/cn'
import { engine } from '../../lib/ipc'
import { failed } from '../../lib/notify'
import { useLive } from '../../lib/useLive'
import { useViewPlace } from '../../lib/viewPlace'
import { assetUrl, useAsset, useData } from '../../store/data'
import { entryMenuAt } from '../../views/data/entryMenu'
import { useCompendiumList } from '../dnd/useCompendiumList'
import { MapCanvas } from './MapCanvas'
import { ShapeEditor } from '../shapes/ShapeEditor'
import { PicturePanel } from './PicturePanel'
import { addImageLayer, pickMapPicture } from './addImageLayer'
import { ObjectPanel } from './ObjectPanel'
import { useEscapeLayer } from '../../lib/escape'
import { importMapFile } from './importMapFile'
import { useMapPictures } from './useMapPictures'
import { useMap } from './useMap'
import { mapImageContext, useRegisterImageContext } from '../../lib/imagePromptContext'
import { generateDungeon, generateMap, resolveDungeonTiles, resolveOverworldTiles } from 'agent_map_gen'
import type { GenerateConfig } from './GenerateMapModal'
import { OverlayToolbar, type MapTool } from './OverlayToolbar'
import { LayerDeck } from './LayerDeck'
import { GeneratorTray } from './GeneratorTray'
import { MapInteractionOverlay, type TilePaintMode } from './MapInteractionOverlay'
import { AddPredefinedObjectModal } from './AddPredefinedObjectModal'
import { PlaceSpawnerModal } from './PlaceSpawnerModal'
import { SpawnerInspector } from './SpawnerInspector'
import { SpawnerLayer } from './SpawnerLayer'
import {
  BuildPaletteDock,
  type BuildPaletteCategory,
  type BuildPaletteItem,
  type PaletteDockHeight
} from './BuildPaletteDock'
import { buildTerrainCatalog, TilesetTileThumb } from './TilesetTileThumb'
import { applyWangPaint, isWangTileset } from './wangAutoTile'

type MapRailTabId = 'layers' | 'zones' | 'props' | 'markers'
type BlueprintPaletteCat = 'terrain' | 'props' | 'spawners' | 'zones' | 'generate'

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
  const { draft, change, status, error } = useDraft(source, (map) => engine('maps.save', { map }))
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
          { id: 'zones', label: 'Zones', visible: true, locked: false, opacity: 1, order: 1, color: 'var(--color-accent-soft)' }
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

  const showZones = overlayById.zones?.visible ?? true
  const lockZones = overlayById.zones?.locked ?? false
  const showProps = overlayById.props?.visible ?? true
  const lockProps = overlayById.props?.locked ?? false
  const showMarkers = overlayById.markers?.visible ?? true
  const lockMarkers = overlayById.markers?.locked ?? false

  // Tool & modal states
  const [tool, setTool] = useState<MapTool>('select')
  const [paintMode, setPaintMode] = useState<TilePaintMode>('brush')
  const [useWang, setUseWang] = useState(true)
  const [generatorOpen, setGeneratorOpen] = useState(false)
  const [selectedGid, setSelectedGid] = useState<number>(() => {
    const firstSet = source.tilesets[0]
    if (firstSet && isWangTileset(firstSet.count, firstSet.name)) {
      return 15657 + firstSet.first // Grassland solid Wang tile
    }
    return firstSet ? firstSet.first : 4
  })
  const [brushSize, setBrushSize] = useState(1)
  const [activeLayerId, setActiveLayerId] = useState<string | null>(null)
  const [isDrawerExpanded, setIsDrawerExpanded] = useState(false)
  const [addObjectAt, setAddObjectAt] = useState<Point | null>(null)
  const [addSpawnerAt, setAddSpawnerAt] = useState<Point | null>(null)
  const [selectedSpawnerId, setSelectedSpawnerId] = useState<string | null>(null)

  // 40-step Undo / Redo snapshot history for tile painting, rect fills, flood fills, props & zones
  type MapSnapshot = Pick<MapData, 'layers' | 'shapes' | 'spawners' | 'size' | 'tilesets'>
  const [undoStack, setUndoStack] = useState<MapSnapshot[]>([])
  const [redoStack, setRedoStack] = useState<MapSnapshot[]>([])

  const commitChange = (next: MapData) => {
    const snap: MapSnapshot = {
      layers: draft.layers,
      shapes: draft.shapes,
      spawners: draft.spawners,
      size: draft.size,
      tilesets: draft.tilesets
    }
    setUndoStack((prev) => [...prev.slice(-39), snap])
    setRedoStack([])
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

  // Template zone designators placed on this map blueprint
  const [drawingShape, setDrawingShape] = useState<{ kind: ShapeKind; from?: Point } | null>(null)
  const [drawingTempShape, setDrawingTempShape] = useState<Shape | null>(null)
  const drawingTempShapeRef = useRef<Shape | null>(null)
  const [selectedShapeId, setSelectedShapeId] = useState<string | null>(null)

  const layer = selected ? findLayer(draft.layers, selected) : null
  const object = layer?.kind === 'object' ? layer : null
  const picture = layer?.kind === 'image' ? layer : null
  const selectedSpawner = draft.spawners?.find((s) => s.id === selectedSpawnerId) ?? null
  const selectedShapeForm = selectedShapeId ? draft.shapes?.[selectedShapeId] ?? null : null
  const propList = useMemo(() => mapObjects(draft.layers), [draft.layers])
  const zoneEntries = useMemo(() => Object.entries(draft.shapes ?? {}), [draft.shapes])
  const markerList = draft.spawners ?? []

  // Real sliced pixel-art terrain catalog from this blueprint's active tileset
  const terrainCatalog = useMemo(() => buildTerrainCatalog(draft.tilesets), [draft.tilesets])

  // Live Land / Water telemetry from the blueprint's tile layers
  const terrainStats = useMemo(() => {
    const mask = classifyMapTerrain(draft)
    if (!mask) return null
    const total = mask.landCount + mask.waterCount
    if (total <= 0) return null
    const landPct = Math.round((mask.landCount / total) * 100)
    const waterPct = 100 - landPct
    return { landPct, waterPct, hasWater: mask.waterCount > 0 }
  }, [draft.layers, draft.tile.w, draft.tile.h, draft.tilesets])

  const mapContext = useMemo(() => {
    const zoneNames = Object.keys(draft.shapes ?? {})
    const layerNames = draft.layers.map((l) => l.name).filter(Boolean)
    const fields: { label: string; text: string }[] = [
      { label: 'Map size', text: `${draft.size.w}×${draft.size.h} px` }
    ]
    if (zoneNames.length) fields.push({ label: 'Zone Designators', text: zoneNames.slice(0, 12).join(', ') })
    if (layerNames.length) fields.push({ label: 'Layers', text: layerNames.slice(0, 10).join(', ') })
    if (object) {
      fields.push({ label: 'Prop Template', text: object.name || 'Map Prop' })
    }
    return mapImageContext(showName(draft.name) || 'Map Blueprint', fields)
  }, [draft.name, draft.size.w, draft.size.h, draft.shapes, draft.layers, object])
  useRegisterImageContext(mapContext)

  const hasActiveCanvasMode = tool !== 'select' || Boolean(drawingShape)

  const cancelActiveMode = (swallowMenu = false) => {
    if (swallowMenu) armWindowContextMenuSwallow()
    if (drawingShape) {
      setDrawingShape(null)
      setDrawingTempShape(null)
      return
    }
    if (tool !== 'select') {
      setTool('select')
    }
  }

  useEscapeLayer(
    hasActiveCanvasMode || object !== null || picture !== null || selectedSpawner !== null || selectedShapeId !== null,
    () => {
      if (hasActiveCanvasMode) {
        cancelActiveMode(false)
        return
      }
      setSelected(null)
      setSelectedSpawnerId(null)
      setSelectedShapeId(null)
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
    } else if (nextTool === 'shape') {
      setPaletteCat('zones')
    }

    if (nextTool !== 'shape' && nextTool !== 'select') {
      setSelectedShapeId(null)
      setDrawingShape(null)
      setDrawingTempShape(null)
    }
    if (nextTool === 'shape' && !selectedShapeId && Object.keys(draft.shapes ?? {}).length === 0) {
      setDrawingShape({ kind: 'box' })
    }
  }

  // Hotkeys: Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y undo/redo, V/B/U/L/G/I/E/R/O/C for tools & paint modes
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target)) return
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
      else if (key === 'r') handleSelectTool('shape')
      else if (key === 'o') handleSelectTool('object')
      else if (key === 'c') handleSelectTool('spawner')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [paletteHeight, selectedShapeId, draft, undoStack, redoStack])

  const shapeMenu = (e: MouseEvent, id: string) => {
    openMenu(e, id, [
      {
        label: 'Rename Zone Designator',
        icon: <FolderOpen className="h-4 w-4 text-secondary-ink" />,
        onSelect: () => {
          askText('Rename Zone Designator', 'Name', id, async (newName) => {
            const trimmed = newName.trim()
            if (!trimmed || trimmed === id) return
            const form = draft.shapes?.[id]
            if (form) {
              const next = { ...(draft.shapes ?? {}) }
              delete next[id]
              next[trimmed] = form
              change({ ...draft, shapes: next })
              if (selectedShapeId === id) setSelectedShapeId(trimmed)
            }
          })
        }
      },
      {
        label: 'Delete Zone Designator',
        icon: <Trash2 className="h-4 w-4 text-alert" />,
        danger: true,
        onSelect: () => {
          const next = { ...(draft.shapes ?? {}) }
          delete next[id]
          change({ ...draft, shapes: next })
          if (selectedShapeId === id) setSelectedShapeId(null)
        }
      }
    ])
  }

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

  // Stamp prop directly when a prop card is selected in the visual Build Catalog!
  const placeObject = (at: Point) => {
    if (quickProp) {
      const obj = newObject(quickProp.name, quickProp.image, quickProp.size, at)
      obj.collision = quickProp.collision
      if (quickProp.comps?.length) obj.comps = [...quickProp.comps]
      if ('entry' in quickProp && quickProp.entry) obj.entry = quickProp.entry
      if ('storyboardId' in quickProp && quickProp.storyboardId) obj.storyboardId = quickProp.storyboardId
      if ('subInputs' in quickProp && quickProp.subInputs) obj.subInputs = quickProp.subInputs
      if ('graph' in quickProp && quickProp.graph) obj.graph = quickProp.graph
      change({ ...draft, layers: [...draft.layers, obj] })
      setSelected(obj.id)
      return
    }
    setAddObjectAt(at)
  }

  const usedBy = useLive(() => engine('maps.list'), 'worlds.changed')?.find((m) => m.id === source.id)?.usedBy ?? []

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

  const handleCommitTileIndices = (layerId: string, indices: number[], erase: boolean) => {
    const target = findLayer(draft.layers, layerId)
    if (!target || target.kind !== 'tiles' || indices.length === 0) return

    const firstSet = draft.tilesets[0]
    const firstGid = firstSet?.first ?? 1
    const isCollisionTarget = target.name.toLowerCase().includes('collision')
    const wangReady = Boolean(!isCollisionTarget && useWang && firstSet && isWangTileset(firstSet.count, firstSet.name))

    // If painting on a ground tile layer, also auto-sync any matching-size Collision layer!
    const collisionLayer = !isCollisionTarget
      ? draft.layers.find(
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
      collisionTiles: collisionLayer?.tiles ?? null
    })

    let nextLayers = changeLayer(draft.layers, layerId, (l) => ({ ...l, tiles: result.tiles }) as TileLayerData)
    if (collisionLayer && result.collisionTiles) {
      const colTiles = result.collisionTiles
      nextLayers = changeLayer(nextLayers, collisionLayer.id, (l) => ({ ...l, tiles: colTiles }) as TileLayerData)
    }

    commitChange({ ...draft, layers: nextLayers })
  }

  const handleGenerate = async (config: GenerateConfig) => {
    try {
      const result =
        config.type === 'dungeon'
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
      const width = result.width
      const height = result.height
      const resolved =
        config.type === 'dungeon'
          ? resolveDungeonTiles(result as any, { firstGid: 1 })
          : resolveOverworldTiles(result as any, { firstGid: 1 })
      const bundled = await engine('maps.ensureDefaultTileset')
      if (bundled) {
        useData.getState().onAsset(bundled.asset.id, bundled.asset)
      }
      let terrainTileset = bundled ? draft.tilesets.find((t) => t.name === bundled.name) : undefined
      if (!terrainTileset && bundled) {
        terrainTileset = {
          id: crypto.randomUUID(),
          name: bundled.name,
          image: bundled.asset.id,
          first: 1,
          tile: bundled.tile,
          columns: bundled.columns,
          count: bundled.count,
          margin: bundled.margin,
          spacing: bundled.spacing
        }
      }
      const groundLayer: TileLayerData = {
        id: crypto.randomUUID(),
        kind: 'tiles',
        name: `${config.kind.charAt(0).toUpperCase() + config.kind.slice(1)} Ground`,
        visible: true,
        opacity: 1,
        offset: { x: 0, y: 0 },
        zoom: ANY_ZOOM,
        columns: width,
        rows: height,
        tiles: resolved.groundTiles
      }
      const collisionLayer: TileLayerData = {
        id: crypto.randomUUID(),
        kind: 'tiles',
        name: `${config.kind.charAt(0).toUpperCase() + config.kind.slice(1)} Collision`,
        visible: false,
        opacity: 0.5,
        offset: { x: 0, y: 0 },
        zoom: ANY_ZOOM,
        columns: width,
        rows: height,
        tiles: resolved.collisionTiles
      }
      const nextTilesets =
        terrainTileset && !draft.tilesets.some((t) => t.id === terrainTileset.id)
          ? [...draft.tilesets, terrainTileset]
          : draft.tilesets

      const existingLayers = draft.layers.filter(
        (l) => !(l.kind === 'tiles' && l.name.startsWith('Tile Layer') && l.tiles.every((t) => t === 0))
      )

      change({
        ...draft,
        size: { w: width * 32, h: height * 32 },
        tile: { w: 32, h: 32 },
        tilesets: nextTilesets,
        layers: [groundLayer, collisionLayer, ...existingLayers]
      })
      setActiveLayerId(groundLayer.id)
    } catch (err) {
      failed('Could not generate the map')(err)
    }
  }

  const mapMenu = (e: MouseEvent, at: Point) =>
    openMenu(e, `${showName(draft.name)} (Blueprint)`, [
      { label: 'Generate template terrain…', icon: <Sparkles />, onSelect: () => setGeneratorOpen(true) },
      { label: 'Draw Zone Designator here', icon: <MapPin className="text-accent" />, onSelect: () => { setTool('shape'); setDrawingShape({ kind: 'box', from: at }) } },
      { label: 'Place Prop Template here', icon: <Box />, onSelect: () => setAddObjectAt(at) },
      { label: 'Place Spawner Marker here', icon: <Skull className="text-alert" />, onSelect: () => setAddSpawnerAt(at) },
      { separator: true, label: '' },
      { label: 'Add picture layer here', icon: <ImagePlus />, onSelect: () => addPicture(at) },
      { label: 'New layer group', icon: <FolderPlus />, onSelect: addGroup }
    ])

  const importInto = () => void importMapFile(draft.id).catch(failed('Could not import the map'))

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
        id: 'zones',
        label: 'Zones',
        icon: <MapPin />,
        count: zoneEntries.length
      },
      {
        id: 'generate',
        label: 'Generate',
        icon: <Sparkles />
      }
    ],
    [terrainCatalog.items.length, libraryObjects.length, monsters.length, zoneEntries.length]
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
      return monsters.slice(0, 80).map((m) => {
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

    if (paletteCat === 'zones') {
      const brushCards: BuildPaletteItem[] = [
        {
          id: 'zone-box',
          label: 'Box Zone',
          badge: 'DRAW',
          description: 'Drag on the canvas to sketch a rectangular Zone Designator footprint.',
          active: Boolean(drawingShape?.kind === 'box'),
          art: <Square className="h-7 w-7 text-accent" />,
          onPick: () => {
            setTool('shape')
            setSelectedShapeId(null)
            setDrawingShape({ kind: 'box' })
          }
        },
        {
          id: 'zone-outline',
          label: 'Polygon',
          badge: 'DRAW',
          description: 'Click points on the canvas to trace a custom polygon Zone Designator.',
          active: Boolean(drawingShape?.kind === 'outline'),
          art: <Pentagon className="h-7 w-7 text-secondary-ink" />,
          onPick: () => {
            setTool('shape')
            setSelectedShapeId(null)
            setDrawingShape({ kind: 'outline' })
          }
        }
      ]
      const existingCards: BuildPaletteItem[] = zoneEntries.map(([name, form]) => {
        const b = shapeBounds(form)
        return {
          id: `z-${name}`,
          label: name,
          badge: form.kind === 'box' ? 'BOX' : 'POLY',
          description: `Existing Zone Designator (${Math.round(b.w)}×${Math.round(b.h)} px). Click to select and resize.`,
          active: selectedShapeId === name,
          art: <MapPin className="h-6 w-6 text-accent" />,
          onPick: () => {
            setTool('select')
            setDrawingShape(null)
            setSelected(null)
            setSelectedSpawnerId(null)
            setSelectedShapeId(name)
          }
        }
      })
      return [...brushCards, ...existingCards]
    }

    // Generate & Media quick cards
    return [
      {
        id: 'gen-tray',
        label: 'Generator',
        badge: 'PROC',
        description: 'Open full Procedural Map Generator with seed, biome, island, and dungeon controls.',
        active: generatorOpen,
        art: <Sparkles className="h-7 w-7 text-accent" />,
        onPick: () => setGeneratorOpen((v) => !v)
      },
      {
        id: 'gen-archipelago',
        label: 'Archipelago',
        badge: 'SEA',
        description: 'Generate a fresh 64×64 island chain surrounded by ocean.',
        art: <Waves className="h-7 w-7 text-tint-cyan" />,
        onPick: () => void handleGenerate({ type: 'overworld', kind: 'archipelago', width: 64, height: 64, seed: String(Math.floor(Math.random() * 999999)), config: {} })
      },
      {
        id: 'gen-stamped',
        label: 'Continent',
        badge: 'LAND',
        description: 'Generate a fresh 64×64 landmass continent.',
        art: <Mountain className="h-7 w-7 text-ok" />,
        onPick: () => void handleGenerate({ type: 'overworld', kind: 'stamped', width: 64, height: 64, seed: String(Math.floor(Math.random() * 999999)), config: {} })
      },
      {
        id: 'gen-dungeon',
        label: 'Dungeon',
        badge: 'BSP',
        description: 'Generate a procedural dungeon rooms & corridors blueprint.',
        art: <Compass className="h-7 w-7 text-warn" />,
        onPick: () => void handleGenerate({ type: 'dungeon', kind: 'bsp', width: 64, height: 64, seed: String(Math.floor(Math.random() * 999999)), config: {} })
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
    drawingShape,
    zoneEntries,
    selectedShapeId,
    generatorOpen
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
    { id: 'zones', label: 'Zones', heading: 'Zone Designators', icon: MapPin, count: zoneEntries.length },
    { id: 'props', label: 'Props', heading: 'Prop Templates', icon: Box, count: propList.length },
    { id: 'markers', label: 'Markers', heading: 'Spawner Markers', icon: Skull, count: markerList.length }
  ]
  const activeRail = railTabs.find((t) => t.id === railTab) ?? railTabs[0]

  const leftPanel = (
    <div className="flex h-full min-h-0 flex-col select-none">
      <div className="flex flex-col gap-1.5 border-b border-line/40 tone-panel-50 p-2">
        <div className="grid grid-cols-4 border border-line/50 tone-well-40">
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
          {railTab === 'zones' && (
            <button
              type="button"
              onClick={() => {
                setTool('shape')
                setSelectedShapeId(null)
                setDrawingShape({ kind: 'box' })
              }}
              className="flex items-center gap-0.5 font-label text-[9.5px] font-bold caps-5 text-accent hover:text-ink cursor-pointer"
            >
              <Plus className="h-3 w-3" /> Zone
            </button>
          )}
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
                setSelectedShapeId(null)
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

        {railTab === 'zones' && (
          <div className="flex flex-col divide-y divide-line/25">
            {zoneEntries.length === 0 ? (
              <div className="p-3 text-[11px] text-faint">
                No zone designators yet. Pick Box or Polygon in the bottom Zones catalog to sketch rooms or landmarks.
              </div>
            ) : (
              zoneEntries.map(([name, form]) => {
                const b = shapeBounds(form)
                return (
                  <button
                    key={name}
                    type="button"
                    onClick={() => {
                      setSelected(null)
                      setSelectedSpawnerId(null)
                      setSelectedShapeId(name)
                    }}
                    onContextMenu={(e) => shapeMenu(e, name)}
                    className={cn(
                      'flex items-center justify-between gap-2 px-2.5 py-2 text-left transition-colors cursor-pointer',
                      selectedShapeId === name
                        ? 'border-l-2 border-l-accent bg-accent/15 text-ink'
                        : 'text-dim hover:tone-card-40 hover:text-ink'
                    )}
                  >
                    <div className="flex min-w-0 flex-col">
                      <span className="truncate text-[12px] font-semibold text-ink">{name}</span>
                      <span className="font-data text-[9.5px] text-faint">
                        {Math.round(b.w)}×{Math.round(b.h)} px
                      </span>
                    </div>
                    <span className="shrink-0 font-data text-[9.5px] caps text-faint">{form.kind}</span>
                  </button>
                )
              })
            )}
          </div>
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
                      setSelectedShapeId(null)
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
                            {compCount} ECS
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
                    setSelectedShapeId(null)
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
          <div className="grid grid-cols-3 gap-1 px-2 pb-2">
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
        : selectedShapeId
          ? `Zone · ${selectedShapeId}`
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
  ) : selectedShapeId && selectedShapeForm ? (
    <div className="flex flex-col gap-3 p-3 text-[12px]">
      <div className="flex items-center justify-between border-b border-line/40 pb-2">
        <div>
          <div className="font-label text-[10px] font-bold caps-8 text-accent">Zone Designator</div>
          <div className="text-[14px] font-bold text-ink">{selectedShapeId}</div>
        </div>
        <span className="border border-line/50 tone-well-40 px-1.5 py-0.5 font-data text-[10px] caps text-dim">
          {selectedShapeForm.kind}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-1.5 font-data text-[11px]">
        <div className="border border-line/45 tone-well-40 px-2.5 py-1.5">
          <div className="font-label text-[9px] caps-8 text-faint">Footprint</div>
          <div className="text-ink">
            {Math.round(shapeBounds(selectedShapeForm).w)}×{Math.round(shapeBounds(selectedShapeForm).h)} px
          </div>
        </div>
        <div className="border border-line/45 tone-well-40 px-2.5 py-1.5">
          <div className="font-label text-[9px] caps-8 text-faint">Origin</div>
          <div className="text-ink">
            ({Math.round(shapeBounds(selectedShapeForm).x)}, {Math.round(shapeBounds(selectedShapeForm).y)})
          </div>
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5">
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            askText('Rename Zone Designator', 'Name', selectedShapeId, async (newName) => {
              const trimmed = newName.trim()
              if (!trimmed || trimmed === selectedShapeId) return
              const form = draft.shapes?.[selectedShapeId]
              if (form) {
                const next = { ...(draft.shapes ?? {}) }
                delete next[selectedShapeId]
                next[trimmed] = form
                change({ ...draft, shapes: next })
                setSelectedShapeId(trimmed)
              }
            })
          }}
        >
          Rename
        </Button>
        <Button
          size="sm"
          variant="secondary"
          icon={<Plus className="h-3 w-3" />}
          onClick={() => {
            setSelectedShapeId(null)
            setDrawingShape({ kind: 'box' })
          }}
        >
          Draw Another
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="text-alert hover:bg-alert/15"
          onClick={() => {
            const next = { ...(draft.shapes ?? {}) }
            delete next[selectedShapeId]
            change({ ...draft, shapes: next })
            setSelectedShapeId(null)
          }}
        >
          Delete
        </Button>
      </div>
    </div>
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
            {draft.layers.length} layers · {zoneEntries.length} zones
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
        <Button size="sm" variant="secondary" icon={<Sparkles className="h-3.5 w-3.5" />} onClick={() => setGeneratorOpen(true)}>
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
            Pick any prop sprite from the bottom Build Catalog to stamp it here, then attach Container, Lockable, Flammable, CampSite, or CommandTable ECS components.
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
                    setSelectedShapeId(null)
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
                      {compCount > 0 ? `${compCount} ECS` : (o.collision ?? 'solid')}
                    </span>
                  </div>
                </button>
              )
            })}
          </div>
        )}
      </div>

      {zoneEntries.length > 0 && (
        <div className="flex flex-col gap-1.5 border-t border-line/35 pt-2.5">
          <span className="font-label text-[9.5px] font-bold caps-8 text-dim">
            Zone Designators ({zoneEntries.length})
          </span>
          <div className="flex flex-wrap gap-1.5">
            {zoneEntries.map(([name]) => (
              <button
                key={name}
                type="button"
                onClick={() => {
                  setSelected(null)
                  setSelectedSpawnerId(null)
                  setSelectedShapeId(name)
                }}
                className="shell-slate flex items-center gap-1 border-l-2 border-l-accent/60 px-2 py-1 text-[11px] font-semibold text-ink hover:border-l-accent hover:text-accent cursor-pointer"
              >
                <MapPin className="h-3 w-3 text-accent" />
                <span>{name}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )

  return (
    <div className="relative flex min-h-0 flex-1 flex-col gap-2">
      <EntryHeader
        title={showName(draft.name)}
        kind={
          usedBy.length
            ? `Map Blueprint · imported by ${usedBy.join(', ')}`
            : 'Map Blueprint · reusable template'
        }
        onMenu={(e) => entryMenuAt(e, 'map', draft.id, draft.name)}
      >
        <SaveState status={status} error={error} />
      </EntryHeader>

      <div className="relative min-h-0 flex-1 overflow-hidden border border-line bg-panel">
        <CanvasEditorShell
          editorId={`map-template.${source.id}`}
          store={canvasStore}
          leftTitle="Blueprint"
          leftPanel={leftPanel}
          defaultLeftWidth={286}
          rightTitle={rightTitle}
          rightPanel={rightPanel}
          defaultRightWidth={376}
        >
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
                shapes={showZones ? (draft.shapes ?? {}) : {}}
                place={`map.${draft.id}`}
                suspendHits={Boolean(drawingShape || tool !== 'select')}
                selected={selectedShapeId}
                onPick={
                  lockZones
                    ? undefined
                    : (s) => {
                        setSelected(null)
                        setSelectedSpawnerId(null)
                        setSelectedShapeId(s.id)
                      }
                }
                onShapeMenu={hasActiveCanvasMode || lockZones ? undefined : (e, s) => shapeMenu(e, s.id)}
                onZoom={setZoom}
                onBlank={
                  drawingShape
                    ? undefined
                    : () => {
                        setSelected(null)
                        setSelectedShapeId(null)
                        setSelectedSpawnerId(null)
                      }
                }
                onBlankMenu={hasActiveCanvasMode ? undefined : mapMenu}
                objects={
                  !showProps || lockProps
                    ? undefined
                    : {
                        selected,
                        onPick: (o) => {
                          setSelected(o.id)
                          setSelectedShapeId(null)
                          setSelectedSpawnerId(null)
                        },
                        onMenu: (o, e) => propMenu(o, e),
                        onChange: (id, patch) =>
                          change({
                            ...draft,
                            layers: changeLayer(draft.layers, id, (l) => ({ ...l, ...patch }) as MapLayer)
                          })
                      }
                }
                overlay={
                  <>
                    {showZones && (selectedShapeForm || drawingShape) && (
                      <ShapeEditor
                        size={mapArea(draft)}
                        shapes={
                          drawingShape
                            ? drawingTempShape
                              ? [drawingTempShape]
                              : []
                            : selectedShapeId && selectedShapeForm
                              ? [{ id: selectedShapeId, label: selectedShapeId, form: selectedShapeForm }]
                              : []
                        }
                        onChange={(list) => {
                          if (drawingShape) {
                            const latest = list[list.length - 1] ?? null
                            drawingTempShapeRef.current = latest
                            setDrawingTempShape(latest)
                          } else if (selectedShapeId && list[0]) {
                            change({
                              ...draft,
                              shapes: {
                                ...(draft.shapes ?? {}),
                                [selectedShapeId]: list[0].form
                              }
                            })
                          }
                        }}
                        selected={selectedShapeId}
                        onSelect={(id) => setSelectedShapeId(id)}
                        drawing={drawingShape?.kind ?? null}
                        from={drawingShape?.from}
                        onDrawn={(newId) => {
                          const finished = drawingTempShapeRef.current ?? drawingTempShape
                          drawingTempShapeRef.current = null
                          if (!newId || !finished) {
                            setDrawingTempShape(null)
                            setDrawingShape(null)
                            return
                          }
                          const form = finished.form
                          setDrawingTempShape(null)
                          setDrawingShape(null)
                          askText(
                            'New Zone Designator',
                            'Name',
                            `Zone ${Object.keys(draft.shapes ?? {}).length + 1}`,
                            async (name) => {
                              const trimmed = name.trim() || `Zone ${Object.keys(draft.shapes ?? {}).length + 1}`
                              change({
                                ...draft,
                                shapes: {
                                  ...(draft.shapes ?? {}),
                                  [trimmed]: form
                                }
                              })
                              setSelectedShapeId(trimmed)
                            }
                          )
                        }}
                        newLabel="New Zone"
                        passThrough
                        onMenu={lockZones ? undefined : (e, id) => shapeMenu(e, id)}
                        className="absolute left-0 top-0"
                      >
                        <div style={{ width: mapArea(draft).w, height: mapArea(draft).h }} />
                      </ShapeEditor>
                    )}

                    {(tool === 'paint' || tool === 'erase' || tool === 'object' || tool === 'spawner') && (
                      <MapInteractionOverlay
                        map={draft}
                        tool={tool}
                        paintMode={paintMode}
                        useWang={useWang}
                        activeTileLayer={activeTileLayer}
                        selectedGid={selectedGid}
                        brushSize={brushSize}
                        zoom={zoom}
                        onCommitTileIndices={handleCommitTileIndices}
                        onSampleGid={(gid) => {
                          setSelectedGid(gid)
                          setPaintMode('brush')
                          setTool('paint')
                        }}
                        onPlaceObject={placeObject}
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
                                setSelectedShapeId(null)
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

              {/* Compact Top-Left Undo/Redo + Telemetry Bar (never collides with Bottom Visual Build Catalog) */}
              <div className="pointer-events-auto absolute left-3 top-2.5 z-20 flex items-center gap-1.5">
                <div className="flex items-center border border-line/60 tone-panel-90 shadow-panel divide-x divide-line/40">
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

              {/* Single Sleek Top Movable/Lockable Tool Dock */}
              <OverlayToolbar tool={tool} onSelectTool={handleSelectTool} />

              {/* In-Canvas Procedural Generator Tray */}
              <GeneratorTray
                open={generatorOpen}
                onClose={() => setGeneratorOpen(false)}
                onGenerate={handleGenerate}
              />

              {/* SIMS-STYLE EXPANDABLE BOTTOM VISUAL BUILD CATALOG (Terrain Tiles · Props · Spawners · Zones · Generate) */}
              <BuildPaletteDock
                storageKey="mapBlueprintBuildCatalogHeight"
                title="Blueprint Catalog"
                categories={buildCategories}
                activeCategory={paletteCat}
                onSelectCategory={(id) => setPaletteCat(id as BlueprintPaletteCat)}
                items={buildItems}
                controls={buildControls}
                trailing={buildTrailing}
                height={paletteHeight}
                onHeightChange={setPaletteHeight}
              />
            </div>
          ) : (
            <div className="relative flex h-full flex-col items-center justify-center gap-3 p-6">
              <EmptyState title="Empty Map Blueprint">
                Generate procedural terrain, import a Tiled map, or add an image layer. Zones, props, and spawner markers you design here come pre-wired when imported into any World.
              </EmptyState>
              <div className="flex items-center gap-2">
                <Button size="sm" variant="secondary" icon={<Sparkles />} onClick={() => setGeneratorOpen(true)}>
                  Open Map Generator
                </Button>
                <Button size="sm" variant="ghost" icon={<FileUp />} onClick={importInto}>
                  Import a map
                </Button>
              </div>
              {generatorOpen && (
                <GeneratorTray
                  open={generatorOpen}
                  onClose={() => setGeneratorOpen(false)}
                  onGenerate={handleGenerate}
                />
              )}
            </div>
          )}
        </CanvasEditorShell>
      </div>

      {addObjectAt && (
        <AddPredefinedObjectModal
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

      {addSpawnerAt && (
        <PlaceSpawnerModal
          at={addSpawnerAt}
          onClose={() => setAddSpawnerAt(null)}
          onPlaced={(spawner) => {
            change({ ...draft, spawners: [...(draft.spawners ?? []), spawner] })
            setSelectedSpawnerId(spawner.id)
            setTool('select')
          }}
        />
      )}
    </div>
  )
}

export function MapScreen({ id }: KindScreenProps) {
  const map = useMap(id ?? '')
  const pictures = useMapPictures(map)
  if (!id) return null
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
