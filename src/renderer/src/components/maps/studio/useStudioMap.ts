import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type { CellChange } from '@shared/game/cellEdits'
import { showName } from '@shared/ids'
import { bakeTarget } from '@shared/mapBake'
import type { GridSize } from '@shared/graphTypes'
import type { MapGraph } from '@shared/mapGraphs'
import type { GraphApply } from '@shared/mapGen/graphApply'
import type { StoredMapRef } from '@shared/mapGen/mapRef'
import { paintMade } from '@shared/mapGen/paintMade'
import { storedMadeSize } from '@shared/mapGen/storedMap'
import type { ChunkVersions, HeldMap, MapEdit } from '@shared/mapLayers'
import { chunkIn, chunkKey, chunkKeysNear } from '@shared/mapLayers/chunk'
import { activeChunkKeys, canDeleteChunk, withChunkAdded, withChunksDeleted } from '@shared/mapLayers/chunkGridEdit'
import {
  changeMapSpace,
  changeSpaceLayers,
  findMapSpace,
  mapLayerHolding,
  mapSpaces,
  withMapSpace,
  withNewSpace,
  withoutSpace,
  withTilesEdited
} from '@shared/mapLayers/completeMap'
import { tileLayersIn } from '@shared/mapLayers/tileLayers'
import { fitMapSide, NEW_MAP_SIDE } from '@shared/mapLayers/mapSide'
import { ANY_ZOOM, findLayer, spaceArea, type MapData, type MapLayerData, type MapSpace, type MapSpot, type TileLayerData, type Tileset } from '@shared/maps'
import { useOwnHistory, type EditorCommand } from '../../../lib/commandHistory'
import { failed } from '../../../lib/notify'
import { useViewPlace } from '../../../lib/viewPlace'
import { useData } from '../../../store/data'
import { reportProblem } from '../../../store/problems'
import { toast } from '../../../store/toasts'
import { leaveKey } from '../../../store/unsaved'
import { windowWork } from '../../../store/work'
import { useCollisionTypeDefs } from '../../game/useCollisionTypes'
import { confirmDelete } from '../../ui'
import { collectThings, linkableThing, thingsAt, useGroupMove } from '../things'
import { buildTerrainCatalog } from '../TilesetTileThumb'
import type { MapGenerateHost, MapToolContext } from '../tools/MapTool'
import { StoredChange, type StoredChangeHost } from '../storedChange'
import type { TrimHost } from '../tools/trimMap'
import { holdSpaceArea, holdSpaceAreas, type HeldDraft, type MapLens } from '../useHeldDraft'
import type { GivenSource } from '../useHeldGiven'
import { useMapSpace } from '../useMapSpace'
import { useTerrainSource } from '../useTerrainSource'
import { MapEditStep } from './MapEditStep'

/** How many steps back a studio keeps. */
const UNDO_DEPTH = 40
/** Changes typed or dragged in a row join one step. */
const EDIT_RUN = 'edit'
const GRID_OPACITY = 0.22
/** How many tiles a large non-live edit writes per animation frame. */
const EDIT_BATCH = 1500

/** What goes with a map's cells when they are replaced (a world's regions), as an undo step's two ways. */
export interface CellFollow<T> {
  done(value: T): T
  undone(value: T): T
}

/** What makes one studio's map its own: what it edits, where that is stored, and what follows its cells. */
export interface StudioMapSource<T extends object> {
  saved: HeldDraft<T>
  held: HeldMap
  lens: MapLens<T>
  /** Where its canvas is remembered. */
  place: string
  /** The spot it opens on. */
  opening?: MapSpot | null
  target: StoredMapRef
  /** `next` (made from `from`) with its map layers grown to hold what the change put past their edge. */
  grown(from: T, next: T): T
  follow?(value: T, cells: CellChange): CellFollow<T>
}

/** The parts of a tool's context that are the same in every studio; `map` is each context's own getter over `latestSpace`. */
type SharedToolHost = Pick<
  MapToolContext,
  | 'current'
  | 'change'
  | 'stageStroke'
  | 'settleStroke'
  | 'commit'
  | 'pushUndo'
  | 'editTiles'
  | 'settleTiles'
  | 'activeTileLayer'
  | 'activeTileset'
  | 'terrain'
  | 'terrainSource'
  | 'collisionTypes'
  | 'openGenerator'
  | 'addTileLayer'
  | 'openTilesets'
  | 'pickTileset'
  | 'zoom'
  | 'gridSnap'
  | 'atlasOf'
  | 'holdMap'
  | 'holdsTile'
  | 'holdChunks'
  | 'releaseChunks'
  | 'abortStroke'
  | 'linkThingAt'
  | 'linkCenter'
  | 'linkName'
>

/**
 * What every studio that edits a map is built on: the map layer worked on and going between them, edits (each an undo
 * step, the map growing to hold them), terrain & collision painting, graphs run into the stored map, the generator,
 * the tile grid and what its tools share. Map Studio gives it a map template, World Studio a world's copy of a map;
 * a fix made here is in both.
 */
export function useStudioMap<T extends object>(source: StudioMapSource<T>) {
  const { saved, held, lens, place, target } = source
  const { latest } = saved
  const map = lens.map(saved.draft)
  // Not read here: each stroke is a step, and only the undo and redo buttons show them.
  const history = useOwnHistory(`studio-map:${place}`, { maxDepth: UNDO_DEPTH })
  const terrainSource = useTerrainSource()
  const collisionTypes = useCollisionTypeDefs()
  const assetById = useData((s) => s.assetById)

  const shownSpace = useMapSpace(map, place, source.opening ?? null)
  const space = shownSpace.space
  const spaceId = space?.space ?? null
  /** The map layer worked on, as held now, for work between renders; one just removed is as last drawn until the next render picks another. */
  const latestSpace = (): MapSpace => {
    if (!space) throw new Error(`${showName(map.name)} has no map layer to work on.`)
    return findMapSpace(lens.map(latest()), space.space) ?? space
  }
  /** `value` with the map layer worked on changed by `edit`. */
  const inSpace = (value: T, edit: (s: MapSpace) => MapSpace): T =>
    spaceId ? lens.withMap(value, changeMapSpace(lens.map(value), spaceId, edit)) : value

  /** The step changes being made belong to. */
  const step = useRef<MapEditStep<T> | null>(null)
  const newStep = (label: string, mergeKey?: string) =>
    new MapEditStep<T>(label, { lens, latest: saved.latest, change: (next) => saved.change(next) }, mergeKey)
  /** Starts an undo step, which every `live` change after it joins. */
  const begin = (label = 'Edit', mergeKey?: string) => {
    step.current = newStep(label, mergeKey)
    history.record(step.current)
  }
  /**
   * A change that joins the step begun last (a stroke in progress): a value made from `from` (by default the draft), or a
   * function of the latest value, made again once what it reaches is loaded. Map layers grow to hold what it put past their edge.
   */
  const live = (update: T | ((current: T) => T), from?: T) => {
    const joins = step.current
    const made = (was: T, next: T): T => {
      const value = source.grown(was, next)
      joins?.saw(value)
      return value
    }
    if (typeof update === 'function') saved.change((current) => made(from ?? current, (update as (current: T) => T)(current)), from)
    else saved.change(made(from ?? saved.draft, update), from)
  }
  /** Stages a live stroke frame into `HeldMap` without re-rendering studio chrome until `settle()` runs on release. */
  const stage = (update: (current: T) => T) => {
    const joins = step.current
    saved.stage((current) => {
      const value = source.grown(current, update(current))
      joins?.saw(value)
      return value
    })
  }
  /** Ends a stroke (with an optional finalizer): the studio is drawn again only when more than what the map's chunks hold changed. */
  const settle = (finalize?: (current: T) => T) => {
    const joins = step.current
    saved.commitStaged(
      finalize
        ? (current) => {
            const value = source.grown(current, finalize(current))
            joins?.saw(value)
            return value
          }
        : undefined
    )
  }
  /** Cancels and rolls back the active live stroke's undo step, discarding it without polluting Redo. */
  const abortStroke = () => {
    const active = step.current
    step.current = null
    if (active) history.abort(active)
  }
  /** A change as one undo step; ones made in a row (typing, dragging a value) join it. */
  const change = (update: T | ((current: T) => T), label?: string) => {
    begin(label, EDIT_RUN)
    live(update)
  }
  /** A change as an undo step of its own. */
  const commit = (update: T | ((current: T) => T), label?: string) => {
    begin(label)
    live(update)
  }
  /** A change saved at once by `write`, as an undo step of its own once it is. */
  const saveStep = async (next: T | ((current: T) => T), write: (value: T, edit: MapEdit) => Promise<{ value: T; versions: ChunkVersions }>, label = 'Edit') => {
    const made = newStep(label)
    if (typeof next === 'function') {
      await saved.saveNow((current) => source.grown(current, (next as (current: T) => T)(current)), write)
    } else {
      await saved.saveNow(source.grown(saved.draft, next), write)
    }
    made.saw(latest())
    step.current = null
    history.record(made)
  }
  /** Puts a step already done on the history; what changes after it is not part of the step before. */
  const record = (command: EditorCommand) => {
    step.current = null
    history.record(command)
  }

  // Tile & Tileset painting state shared across Map Studio and World Studio
  // Remembered for the map; one since removed falls back to the first there is.
  const [pickedTilesetId, setActiveTilesetId] = useViewPlace<string | null>(`${place}.tileset`, null)
  const [activeLayerId, setActiveLayerId] = useViewPlace<string | null>(`${place}.tileLayer`, null)
  const [tilesetsOpen, setTilesetsOpen] = useState(false)
  const tilesetListenerRef = useRef<((tileset: Tileset) => void) | null>(null)
  const bindTilesetListener = (listener: (tileset: Tileset) => void) => {
    tilesetListenerRef.current = listener
  }

  const catalogSet = map.tilesets.find((t) => t.id === pickedTilesetId) ?? map.tilesets[0] ?? null
  const terrainCatalog = useMemo(
    () => buildTerrainCatalog(map.tilesets, catalogSet, (set) => assetById.get(set.image)?.atlas, terrainSource),
    [map.tilesets, catalogSet, assetById, terrainSource]
  )

  const activeTileLayer = useMemo(() => {
    const own = tileLayersIn(space?.layers ?? [])
    return own.find((l) => l.id === activeLayerId) ?? own.find((l) => l.visible) ?? null
  }, [space?.layers, activeLayerId])

  const pickTileset = (id: string) => {
    setActiveTilesetId(id)
    const ts = lens.map(latest()).tilesets.find((t) => t.id === id)
    if (ts) tilesetListenerRef.current?.(ts)
  }

  const goTo = (to: MapLayerData) => {
    setActiveLayerId(tileLayersIn(to.layers)[0]?.id ?? to.id)
    shownSpace.goTo(to)
  }
  /** Adds an empty map layer and goes to it. */
  const addMapLayer = (): MapLayerData => {
    const made = withNewSpace(map, `Map ${mapSpaces(map).length + 1}`, NEW_MAP_SIDE, NEW_MAP_SIDE)
    commit(lens.withMap(saved.draft, made.map), 'New map layer')
    goTo(made.layer)
    return made.layer
  }
  /** Confirms and deletes a map layer (running `beforeRemove` first, e.g. ejecting party members to the main map). */
  const removeMapLayer = (layer: MapLayerData, beforeRemove?: () => Promise<string | void>): void => {
    const remaining = mapSpaces(lens.map(latest())).filter((s) => s.id !== layer.id)
    if (remaining.length === 0) {
      toast.info('Cannot delete the last map layer')
      return
    }
    confirmDelete(
      `Delete map layer "${layer.name}"?`,
      beforeRemove
        ? 'Any player characters or party members on this layer will be safely moved to the main map first.'
        : 'All tiles, objects, and zones on this map layer will be removed.',
      async () => {
        try {
          const note = await beforeRemove?.()
          const nextMap = withoutSpace(lens.map(latest()), layer.id)
          commit(lens.withMap(latest(), nextMap), `Delete map layer ${layer.name}`)
          if (spaceId === layer.id && remaining[0]) goTo(remaining[0])
          if (note) toast.info(`Deleted map layer "${layer.name}"`, note)
        } catch (err) {
          failed(`Could not delete map layer "${layer.name}"`)(err)
        }
      }
    )
  }

  // Multi-frame / rAF tile painting & `paintMade` synchronization
  const batchRef = useRef<{ frame: number; settle: () => void } | null>(null)
  const editPins = useRef(0)
  const stopBatches = () => {
    if (!batchRef.current) return
    window.cancelAnimationFrame(batchRef.current.frame)
    batchRef.current.settle()
    batchRef.current = null
  }
  useEffect(() => stopBatches, [])

  const applyPaintMade = (cur: T, layerId: string, tiles: readonly number[], reach = 0): T => {
    const curMap = lens.map(cur)
    const painted = paintMade(curMap, layerId, tiles, (image) => useData.getState().assetById.get(image)?.atlas, reach)
    for (const message of painted.issues) reportProblem({ severity: 'warning', area: 'Map Paint', message })
    return painted.map === curMap ? cur : lens.withMap(cur, painted.map)
  }

  const stageTileBatch = (layerId: string, batch: number[], edit: (layer: TileLayerData, batch: number[]) => TileLayerData) =>
    stage((cur) => {
      const curMap = lens.map(cur)
      const nextMap = withTilesEdited(curMap, layerId, batch, (t) => edit(t, batch))
      return nextMap === curMap ? cur : lens.withMap(cur, nextMap)
    })

  const commitTileBatch = (layerId: string, batch: number[], edit: (layer: TileLayerData, batch: number[]) => TileLayerData, reach = 0) =>
    settle((cur) => {
      const curMap = lens.map(cur)
      const nextMap = withTilesEdited(curMap, layerId, batch, (t) => edit(t, batch))
      if (nextMap === curMap) return cur
      return applyPaintMade(lens.withMap(cur, nextMap), layerId, batch, reach)
    })

  const settleTiles = async (layerId: string, tiles: readonly number[], reach = 0) => {
    if (!tiles.length) {
      settle()
      return
    }
    const holding = mapLayerHolding(lens.map(latest()).layers, layerId)
    const missing = holding ? chunkKeysNear(holding.area, tiles, reach).filter((key) => !held.holds(layerId, key)) : []
    const pin = `settle-reach-${++editPins.current}`
    if (missing.length) await saved.hold(held.chunkAreas(layerId, missing), pin)
    try {
      settle((cur) => applyPaintMade(cur, layerId, tiles, reach))
    } finally {
      if (missing.length) saved.release(pin)
    }
  }

  const editInBatches = (layerId: string, tiles: number[], edit: (layer: TileLayerData, batch: number[]) => TileLayerData) =>
    new Promise<boolean>((resolve) => {
      stopBatches()
      let done = false
      const subjectId = lens.map(latest()).id
      const work = windowWork.start({
        label: 'Painting',
        area: 'maps',
        unit: 'tiles',
        total: tiles.length,
        subject: subjectId,
        blocking: true,
        cancellable: true,
        cancel: () => stopBatches()
      })
      const settleBatch = () => {
        if (done) return
        done = true
        const cancelled = work.signal.aborted
        work.end()
        resolve(!cancelled)
      }
      let cursor = 0
      const stepFrame = () => {
        batchRef.current = null
        if (work.signal.aborted) return settleBatch()
        const slice = tiles.slice(cursor, cursor + EDIT_BATCH)
        cursor += EDIT_BATCH
        try {
          if (slice.length > 0) stageTileBatch(layerId, slice, edit)
        } catch (err) {
          done = true
          work.fail(err)
          return resolve(true)
        }
        work.step(slice.length)
        if (cursor >= tiles.length || work.signal.aborted) return settleBatch()
        batchRef.current = { frame: window.requestAnimationFrame(stepFrame), settle: settleBatch }
      }
      stepFrame()
    })

  const editTiles = async (layerId: string, tiles: number[], edit: (layer: TileLayerData, batch: number[]) => TileLayerData, liveStroke?: boolean, reach = 0) => {
    if (tiles.length === 0) return
    const holding = mapLayerHolding(lens.map(latest()).layers, layerId)
    if (!holding) return
    const missing = chunkKeysNear(holding.area, tiles, reach).filter((key) => !held.holds(layerId, key))
    const pin = `edit-reach-${++editPins.current}`
    if (missing.length) await saved.hold(held.chunkAreas(layerId, missing), pin)
    try {
      if (liveStroke) return stageTileBatch(layerId, tiles, edit)
      begin()
      if (tiles.length <= EDIT_BATCH) return commitTileBatch(layerId, tiles, edit, reach)
      const completed = await editInBatches(layerId, tiles, edit)
      if (!completed) abortStroke()
      else await settleTiles(layerId, tiles, reach)
    } finally {
      if (missing.length) saved.release(pin)
    }
  }

  // A picked group dragged together: one step from where the drag began (aborted cleanly on Right-Click / Escape).
  const moveGroup = useGroupMove(
    space,
    (edit) =>
      saved.change((current) => {
        const next = lens.withMap(current, edit(lens.map(current)))
        step.current?.saw(next)
        return next
      }),
    () => begin('Move'),
    abortStroke
  )

  /** Where the map's stored changes go, and how the studio follows them: the held chunks and the draft as stored now. */
  const storedHost: StoredChangeHost = {
    target,
    settled: ({ after }) => {
      held.refresh(after.map, after.layers)
      saved.reset(lens.withMap(latest(), after.map))
    }
  }
  /** A graph run into the stored map a batch of chunks at a time (edits not saved yet are saved first), its cells remade where tiles changed: one undo step. */
  const applyStored = async (apply: Omit<GraphApply, 'target'>) => {
    const subjectId = lens.map(latest()).id
    await windowWork.run(
      { label: apply.label, area: 'maps', subject: subjectId, blocking: true, immediate: true },
      async () => {
        // Yield one frame so LoadingScreen visibly paints before flushing/IPC/CPU work begins.
        await new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve()))
        await saved.flush()
        const made = await StoredChange.apply(storedHost, apply)
        const follow = source.follow?.(latest(), made.cells)
        if (follow) saved.change(follow.done)
        record(made.command(apply.label, follow && { done: () => saved.change(follow.done), undone: () => saved.change(follow.undone) }))
      },
      true
    )
  }

  /** The generator while it is open, on `graph` when given, else on the map's own. */
  const [generator, setGenerator] = useState<{ graph?: MapGraph } | null>(null)
  const openGenerator = (graph?: MapGraph) => setGenerator(graph ? { graph } : {})
  const closeGenerator = () => setGenerator(null)
  /** Names the generator's unsaved changes, which `leaveGenerator` asks about before closing it. */
  const generatorWork = useId()
  const leaveGenerator = () => leaveKey(generatorWork, closeGenerator)
  /** The map layer worked on: what generating goes into. */
  const mapLayer = useMemo(() => (spaceId ? (mapSpaces(map).find((l) => l.id === spaceId) ?? null) : null), [map, spaceId])
  // What `useHeldGiven` reads the land from, in the slates that run a graph on it.
  const givenSource: GivenSource = {
    held,
    layer: mapLayer,
    hold: async (areas, name) => lens.map(await saved.hold(areas, name)),
    release: saved.release,
    listenEdits: saved.listenEdits
  }
  const [setSize, rememberSize] = useViewPlace<GridSize | null>(`${place}.makeSize.${spaceId ?? ''}`, null)
  const mapLayerSize = (): GridSize | null => {
    if (!space) return null
    const { columns, rows } = spaceArea(space)
    return { width: fitMapSide(columns), height: fitMapSide(rows) }
  }
  /**
   * The one size, in tiles, a recipe makes on the map layer worked on (Generate, Apply and Stamp): what was set, else the
   * land the generator last made there, however far the map has grown since, else the map layer's own.
   */
  const makeSize = setSize ?? storedMadeSize(bakeTarget(map, mapLayer?.id)?.made) ?? mapLayerSize()
  const setMakeSize = (size: GridSize) => rememberSize({ width: fitMapSide(size.width), height: fitMapSide(size.height) })

  const addTileLayer = () => {
    if (!mapLayer) return
    const curMap = lens.map(latest())
    const tileCount = tileLayersIn(curMap.layers).length
    const newLayer: TileLayerData = {
      id: crypto.randomUUID(),
      kind: 'tiles',
      name: `Tile Layer ${tileCount + 1}`,
      visible: true,
      opacity: 1,
      offset: { x: 0, y: 0 },
      zoom: ANY_ZOOM,
      chunks: {}
    }
    change((cur) => inSpace(cur, (s) => changeSpaceLayers(s, (list) => [newLayer, ...list])), 'Add tile layer')
    setActiveLayerId(newLayer.id)
  }

  const [zoom, setZoom] = useState(1)
  const [showGrid, setShowGrid] = useViewPlace('mapStudio.grid', false)
  const [gridOpacity, setGridOpacity] = useViewPlace('mapStudio.gridOpacity', GRID_OPACITY)
  const [sizeOpen, setSizeOpen] = useState(false)
  const [generateOpen, setGenerateOpen] = useState(false)
  const [mutateOpen, setMutateOpen] = useState(false)
  const [overviewMode, setOverviewMode] = useState(false)
  const [openChunksBySpace, setOpenChunksBySpace] = useState<Record<string, string[]>>({})
  const openGenerateSlate = () => setGenerateOpen(true)

  // Only which chunks there are: neither background reads nor the tiles of a stroke under way draw the whole studio
  // (`MapScreen` / `WorldMapView`) again.
  const heldVersion = useSyncExternalStore(
    (fn) => held.listenChanges(fn),
    () => held.listRevision
  )
  const populatedTileChunks = useMemo(() => {
    const out = new Set<string>()
    if (!space) return out
    for (const tl of tileLayersIn(space.layers)) {
      for (const k of held.kept(tl)) out.add(k)
    }
    return out
  }, [held, heldVersion, space])

  const activeChunks = useMemo(() => {
    if (!space || !spaceId) return []
    const stored = held.spaceChunks(spaceId)
    const opened = openChunksBySpace[spaceId] ?? []
    return activeChunkKeys(stored, opened, spaceArea(space))
  }, [held, heldVersion, space, spaceId, openChunksBySpace])

  const emptyChunks = useMemo(() => {
    if (populatedTileChunks.size === 0) return []
    return activeChunks.filter((k) => !populatedTileChunks.has(k))
  }, [activeChunks, populatedTileChunks])

  const activeChunksRef = useRef(activeChunks)
  activeChunksRef.current = activeChunks

  /** Adds a contiguous empty 128×128 chunk at `(cx, cy)` so tiles/stamps can expand into it cleanly. */
  const addChunk = (cx: number, cy: number) => {
    if (!spaceId) return
    const key = chunkKey(cx, cy)
    setOpenChunksBySpace((prev) => {
      const list = prev[spaceId] ?? []
      return list.includes(key) ? prev : { ...prev, [spaceId]: [...list, key] }
    })
    commit((current) => inSpace(current, (s) => withChunkAdded(s, cx, cy)), `Add section (${cx}, ${cy})`)
  }

  /** Clears all stored parts (tiles, collision, cells, made) of chunk `key` and flushes the deletion to disk. */
  const deleteChunk = async (key: string) => {
    if (!spaceId) return
    if (!canDeleteChunk(activeChunksRef.current, key)) {
      toast.info('Cannot remove section', 'At least one section must remain and all map sections must stay connected.')
      return
    }
    const chunk = chunkIn(key)
    if (!chunk) return
    try {
      const remaining = activeChunksRef.current.filter((k) => k !== key)
      const holdName = `delete-chunk:${key}`
      await saved.hold([{ space: spaceId, ...chunk }], holdName)
      try {
        commit((current) => inSpace(current, (s) => withChunksDeleted(s, [key], remaining)), `Remove section (${key})`)
        await saved.flush()
      } finally {
        saved.release(holdName)
      }
      setOpenChunksBySpace((prev) => {
        const list = prev[spaceId]
        if (!list?.includes(key)) return prev
        return { ...prev, [spaceId]: list.filter((k) => k !== key) }
      })
    } catch (err) {
      failed(`Could not remove section (${key})`)(err)
    }
  }

  /** Deletes all empty chunks (no tiles left, only leftover cells/made/open space) and shrinks bounds to populated chunks. */
  const pruneEmptyChunks = async () => {
    if (!spaceId) return
    const toRemove = emptyChunks
    if (!toRemove.length) return
    const areas = toRemove.map((k) => chunkIn(k)).filter((c): c is NonNullable<typeof c> => c !== null).map((c) => ({ space: spaceId, ...c }))
    const remaining = activeChunksRef.current.filter((k) => !toRemove.includes(k))
    const holdName = `prune-chunks:${spaceId}`
    try {
      await saved.hold(areas, holdName)
      try {
        commit((current) => inSpace(current, (s) => withChunksDeleted(s, toRemove, remaining)), `Prune ${toRemove.length} empty sections`)
        await saved.flush()
      } finally {
        saved.release(holdName)
      }
      setOpenChunksBySpace((prev) => {
        if (!prev[spaceId]?.length) return prev
        return { ...prev, [spaceId]: [] }
      })
    } catch (err) {
      failed('Could not prune empty sections')(err)
    }
  }

  const linkableThings = () => {
    const cur = latestSpace()
    return collectThings({
      props: {
        map: cur,
        triggers: cur.triggers ?? [],
        objects: { onPick: () => undefined },
        onPickTrigger: () => undefined
      },
      zoom
    }).filter((t) => linkableThing(t.key))
  }

  const toolHost: SharedToolHost = {
    current: latestSpace,
    change: (next) =>
      typeof next === 'function'
        ? live((cur) => inSpace(cur, next))
        : live((cur) => lens.withMap(cur, withMapSpace(lens.map(cur), next))),
    stageStroke: (edit) => stage((cur) => inSpace(cur, edit)),
    settleStroke: () => settle(),
    commit: (next) =>
      typeof next === 'function'
        ? commit((cur) => inSpace(cur, next))
        : commit((cur) => lens.withMap(cur, withMapSpace(lens.map(cur), next))),
    pushUndo: () => begin(),
    editTiles,
    settleTiles,
    get activeTileLayer() {
      const found = activeTileLayer && spaceId ? findLayer(latestSpace().layers, activeTileLayer.id) : null
      return found?.kind === 'tiles' ? found : null
    },
    activeTileset: terrainCatalog.tileset,
    terrain: terrainCatalog,
    terrainSource,
    collisionTypes,
    openGenerator: () => openGenerator(),
    addTileLayer,
    openTilesets: () => setTilesetsOpen(true),
    pickTileset,
    zoom,
    gridSnap: showGrid,
    atlasOf: (assetId) => useData.getState().assetById.get(assetId)?.atlas,
    holdMap: (area) => holdSpaceArea(saved, lens, latestSpace(), area),
    holdsTile: (layer, column, row) => held.holdsTile(layer, column, row),
    holdChunks: async (layer, keys, name) => void (await saved.hold(held.chunkAreas(layer, keys), name)),
    releaseChunks: (name) => saved.release(name),
    abortStroke,
    linkThingAt: (at) => {
      const hit = thingsAt(linkableThings(), at)[0]
      return hit
        ? {
            key: hit.key,
            label: hit.label,
            center: { x: hit.bounds.x + hit.bounds.w / 2, y: hit.bounds.y + hit.bounds.h / 2 }
          }
        : null
    },
    linkCenter: (key) => {
      const found = linkableThings().find((t) => t.key === key)
      return found ? { x: found.bounds.x + found.bounds.w / 2, y: found.bounds.y + found.bounds.h / 2 } : null
    },
    linkName: (key) => linkableThings().find((t) => t.key === key)?.label ?? key
  }
  const trimHost: Pick<TrimHost, 'held' | 'hold'> = {
    held,
    hold: (areas) => holdSpaceAreas(saved, lens, latestSpace().space, areas)
  }
  const generateHost: MapGenerateHost = {
    current: (): MapData => lens.map(latest()),
    apply: (apply) => applyStored({ ...apply, ...(mapLayer ? { into: mapLayer.id } : {}) }),
    into: () => mapLayer?.id,
    openGenerator,
    openGenerateSlate,
    activeChunks: () => activeChunksRef.current
  }

  return {
    saved,
    held,
    map,
    place,
    history,
    space,
    spaceId,
    mapLayer,
    activeTileLayer,
    activeLayerId,
    setActiveLayerId,
    activeTilesetId: catalogSet?.id ?? null,
    pickTileset,
    bindTilesetListener,
    terrainCatalog,
    tilesetsOpen,
    setTilesetsOpen,
    addTileLayer,
    editTiles,
    settleTiles,
    focus: shownSpace.focus,
    goTo,
    lookAt: shownSpace.lookAt,
    addMapLayer,
    removeMapLayer,
    latestSpace,
    inSpace,
    begin,
    live,
    stage,
    settle,
    abortStroke,
    change,
    commit,
    saveStep,
    record,
    moveGroup,
    applyStored,
    generator,
    openGenerator,
    closeGenerator,
    generatorWork,
    leaveGenerator,
    givenSource,
    makeSize,
    setMakeSize,
    zoom,
    setZoom,
    /** The tile grid's strength for the canvas; null when it is off. */
    grid: showGrid ? gridOpacity : null,
    showGrid,
    setShowGrid,
    gridOpacity,
    setGridOpacity,
    sizeOpen,
    setSizeOpen,
    generateOpen,
    setGenerateOpen,
    mutateOpen,
    setMutateOpen,
    overviewMode,
    setOverviewMode,
    activeChunks,
    emptyChunks,
    addChunk,
    deleteChunk,
    pruneEmptyChunks,
    toolHost,
    trimHost,
    generateHost
  }
}

export type StudioMap<T extends object> = ReturnType<typeof useStudioMap<T>>
/** A studio's map whatever it edits, for the pieces every studio shows. */
export type AnyStudioMap = Pick<
  StudioMap<never>,
  | 'map' | 'space' | 'mapLayer' | 'history' | 'zoom' | 'held' | 'spaceId' | 'givenSource' | 'makeSize' | 'setMakeSize' | 'generator' | 'openGenerator' | 'closeGenerator' | 'generatorWork' | 'leaveGenerator'
  | 'applyStored' | 'showGrid' | 'setShowGrid' | 'gridOpacity' | 'setGridOpacity' | 'sizeOpen' | 'setSizeOpen'
  | 'generateOpen' | 'setGenerateOpen' | 'mutateOpen' | 'setMutateOpen'
  | 'tilesetsOpen' | 'setTilesetsOpen'
  | 'overviewMode' | 'setOverviewMode' | 'activeChunks' | 'emptyChunks' | 'addChunk' | 'deleteChunk' | 'pruneEmptyChunks'
>
