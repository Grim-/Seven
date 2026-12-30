import { createContext, useContext, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import {
  chunkPictureSize,
  mapResidencyBudget,
  orderAreasByDistance,
  spaceAreaKey,
  tilesInView,
  viewportChunkCenter,
  type HeldMap,
  type MapResidencyBudget,
  type SpaceArea,
  type TileArea
} from '@shared/mapLayers'
import { chunkCountInView, chunkKeysOver } from '@shared/mapLayers/chunk'
import { spaceArea, type FarPicture, type MapData, type MapSpace } from '@shared/maps'
import { findMapSpace, mapSpaces } from '@shared/mapLayers/completeMap'
import { overviewLevel } from '@shared/mapLayers/overview'
import { OverviewPictures } from './OverviewPictures'
import { ChunkPictures, type ChunkPicture } from '../../game/map/ChunkPictures'
import { SavedPictures } from '../../game/map/SavedPictures'
import { PieceCanvasCache } from '../../game/map/PieceCanvasCache'
import { frameDraws } from '../../game/map/FrameDraws'
import { CellReach } from './cells/useCellsInView'
import { layersDrawnFromAfar } from './layerTypes'
import { useViewArea, useViewZoom } from '../space/viewZoom'
import type { ViewCamera } from '../space/ViewCamera'
import { noteFailure } from '../../store/problems'
import { useGameplaySettings } from '../play/settings/gameplaySettingsStore'
import { useMapLoadGate, useMapLoadProgress } from './MapLoadGate'

/**
 * The held map a canvas draws from (its layers' tiles read where they are held), the space of it shown, its map-wide
 * shared `ChunkPictures` and `PieceCanvasCache`, and the unified residency budget. Does NOT hold a global `changes`
 * counter so off-screen chunk loads never re-render the full `LayerStack`.
 */
export interface HeldLayersValue {
  held: HeldMap
  space: string
  pictures: ChunkPictures
  /** Brings the pictures the map was saved with into `pictures`. */
  saved: SavedPictures
  pieceCache: PieceCanvasCache
  budget: MapResidencyBudget
  /** True while the space is drawn from its overview or far picture rather than live tile chunks. */
  fromAfar: boolean
  /** Optional viewport camera for motion-aware background yielding. */
  camera?: ViewCamera
}

const HeldLayers = createContext<HeldLayersValue | null>(null)

/** The held map the layers drawn here read from; null for a map that holds everything. */
export const useHeldLayers = (): HeldLayersValue | null => useContext(HeldLayers)

/** How often a set of chunk pictures changed globally (kept for tests/tools; prefer `useChunkPicture` in layers). */
export const usePictureChanges = (pictures: ChunkPictures): number =>
  useSyncExternalStore(
    (changed) => pictures.listen(changed),
    () => pictures.changes
  )

/** Subscribes a single chunk view to its own `(layer, key)` picture so off-screen bakes wake zero on-screen components. */
export function useChunkPicture(pictures: ChunkPictures, layer: string, key: string): ChunkPicture | null {
  useSyncExternalStore(
    (changed) => pictures.listenChunk(layer, key, changed),
    () => pictures.chunkVersion(layer, key)
  )
  return pictures.find(layer, key)
}

/**
 * Subscribes only to `HeldMap` chunk changes intersecting `area` in `space` (or refreshes/edits), so loading off-screen
 * background ring chunks triggers zero re-renders of on-screen layers.
 */
export function useHeldAreaChanges(held: HeldMap | null | undefined, space: string, area: TileArea | null): number {
  const versionRef = useRef(0)
  const key = area ? `${space}|${area.column},${area.row},${area.columns},${area.rows}` : `${space}|all`
  return useSyncExternalStore(
    (changed) => {
      if (!held) return () => undefined
      return held.listenIn(space, area, () => {
        versionRef.current++
        changed()
      })
    },
    () => versionRef.current
  )
  // `key` is referenced below via closure identity of `area` in callers; kept for readability.
  void key
}

const BG_BATCH_CHUNKS = 2

/** Leaves out every chunk (`ChunkSkip`). */
const EVERY_CHUNK = () => true

/** Waits until viewport motion pauses (or cancels immediately) so background streaming yields cleanly during active pan/zoom. */
function waitForIdleMotion(camera: ViewCamera | undefined, isCancelled: () => boolean): Promise<void> {
  if (!frameDraws.backgroundPaused && !camera?.moving) return Promise.resolve()
  return new Promise((resolve) => {
    let done = false
    let timer: ReturnType<typeof setTimeout> | null = null
    const finish = () => {
      if (done) return
      done = true
      off?.()
      if (timer !== null) clearTimeout(timer)
      resolve()
    }
    const check = () => {
      if (isCancelled() || (!frameDraws.backgroundPaused && !camera?.moving)) finish()
    }
    const off = camera?.subscribeMotion(check)
    timer = setTimeout(finish, 120)
    check()
  })
}

/** Yields one event-loop turn between sequential background ring batches. */
const yieldTurn = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0))

/**
 * Viewport-first streaming controller:
 * 1. During initial load (`gate && !gate.settled`): reads strictly the chunks visible in `area` (skipping `afar` tile
 *    layers when zoomed out to overview/far picture while still reading `map`-layer Voronoi cell chunks).
 * 2. After `gate.settled`: immediately prioritizes newly visible chunks on pan/zoom (deduplicated by exact visible chunk
 *    key set) and quietly streams surrounding rings outward in distance order up to `budget.maxResidentChunks`,
 *    prioritizing `map`-layer cell chunks when `held.hasCells` is true and yielding while actively panning/zooming.
 */
function HoldInView({
  held,
  space,
  pictures,
  saved,
  pieceCache,
  budget,
  camera,
  isNested = false
}: {
  held: HeldMap
  space: string
  pictures: ChunkPictures
  saved: SavedPictures
  pieceCache: PieceCanvasCache
  budget: MapResidencyBudget
  camera?: ViewCamera
  isNested?: boolean
}) {
  const name = useId()
  useEffect(() => () => held.dropView(name), [held, name])
  const area = useViewArea()
  const zoom = useViewZoom()
  const gate = useMapLoadGate()
  const gateProgress = useMapLoadProgress(gate)
  const settled = !gate || Boolean(gateProgress?.settled)
  const nestedGateId = `held-nested:${name}`

  // Chunks changed in the store are let go and their pictures drawn again; in-view chunks are read again.
  const [refreshes, setRefreshes] = useState(0)
  useEffect(
    () =>
      held.listenRefresh((_areas, chunks) => {
        pictures.markStale(chunks)
        setRefreshes((n) => n + 1)
      }),
    [held, pictures]
  )
  // Chunks with no saved picture need their tiles after all.
  const refusals = useSyncExternalStore(
    (changed) => saved.listen(changed),
    () => saved.refusals
  )

  const size = chunkPictureSize(zoom, held.outline.tile)
  const fromAfar = Boolean(farPictureOf(held, space)) || overviewShown(held, space, zoom) !== null
  const afar = useMemo(() => (fromAfar ? layersDrawnFromAfar(held.outline.layers) : new Set<string>()), [held.outline, fromAfar])
  // So far out that not even cells are drawn: nothing on screen is read.
  const reach = useContext(CellReach)
  const shownSpace = useMemo(() => findMapSpace(held.outline, space), [held.outline, space])
  const overviewOnly = fromAfar && shownSpace !== null && chunkCountInView(spaceArea(shownSpace), shownSpace.tile, area) > reach
  const chunkSkip = overviewOnly ? EVERY_CHUNK : size === null ? undefined : (layer: string, key: string) => afar.has(layer) || pictures.covers(layer, key) || saved.expects(layer, key)

  // Compute visible chunk key signature so quarter-screen pan steps covering the exact same chunks trigger zero work.
  const seen = useMemo(() => (area ? tilesInView(area, held.outline.tile) : null), [area, held.outline.tile])
  const viewChunkSig = useMemo(() => (overviewOnly ? 'overview' : seen ? chunkKeysOver(seen).join('|') : ''), [seen, overviewOnly])
  const viewCenter = useMemo(() => (area ? viewportChunkCenter(area, held.outline.tile) : null), [area, held.outline.tile])
  const centerChunkKey = viewCenter ? `${Math.floor(viewCenter.col)},${Math.floor(viewCenter.row)}` : ''
  const seenRef = useRef(seen)
  seenRef.current = seen
  const viewCenterRef = useRef(viewCenter)
  viewCenterRef.current = viewCenter
  const retainedRef = useRef<SpaceArea[]>([])

  // Keep map-wide cache eviction anchored to the current viewport center.
  useEffect(() => {
    if (!viewCenter) return
    pictures.setViewportCenter(viewCenter.col, viewCenter.row)
    pieceCache.setViewportChunkCenter(viewCenter.col, viewCenter.row)
  }, [pictures, pieceCache, viewCenter?.col, viewCenter?.row])

  // Track active view's foreground chunk read (both initial curtain and post-curtain pan into new chunks).
  useEffect(() => {
    const currentSeen = seenRef.current
    if (!currentSeen || !viewChunkSig) return
    let cancelled = false
    const viewArea: SpaceArea = { ...currentSeen, space }
    const skip = chunkSkip
    const round = saved.refusals
    if (isNested && gate && !gate.settled) gate.reportLayer(nestedGateId, 0, 1)

    held
      .need([viewArea], skip)
      .then(() => {
        if (cancelled) return
        // Retain the active viewport plus the closest previously warmed chunks up to `budget.maxResidentChunks`.
        const kept = retainedRef.current.length ? [viewArea, ...retainedRef.current] : [viewArea]
        held.keepView(name, kept, skip)
      })
      .catch(noteFailure('maps', 'Could not read the map'))
      .finally(() => {
        if (cancelled) return
        saved.tried(round)
        if (isNested) gate?.reportLayer(nestedGateId, 1, 1)
        else gate?.setChunksReady()
      })

    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- deduplicated strictly by `viewChunkSig`, not raw pixel bounds
  }, [held, space, name, viewChunkSig, size === null, fromAfar, refreshes, refusals, saved, pictures, afar, gate, isNested, nestedGateId, budget.maxResidentChunks])

  useEffect(() => () => {
    if (isNested) gate?.removeLayer(nestedGateId)
  }, [isNested, gate, nestedGateId])

  // Post-curtain distance-ordered sequential background ring warm-up.
  useEffect(() => {
    const currentSeen = seenRef.current
    const center = viewCenterRef.current
    if (!settled || !currentSeen || !center) return
    let cancelled = false
    const viewArea: SpaceArea = { ...currentSeen, space }
    const tileCenterCol = currentSeen.column + currentSeen.columns / 2
    const tileCenterRow = currentSeen.row + currentSeen.rows / 2
    const maxResident = budget.maxResidentChunks
    const tileSkip = chunkSkip

    const run = async () => {
      // 1. If the map has Voronoi cells (`hasCells`), warm lightweight `map`-layer cell chunks first (even at overview
      //    zoom `fromAfar`) so Voronoi regions, borders, and region labels never vanish or jump as tile rings load.
      const cellRetained: SpaceArea[] = []
      if (held.hasCells) {
        const ownOnly = held.ownOnly(space)
        const cellAreas = orderAreasByDistance(held.spaceChunkAreas(space, ownOnly), tileCenterCol, tileCenterRow, undefined, maxResident)
        for (let i = 0; i < cellAreas.length; i += BG_BATCH_CHUNKS) {
          if (cancelled) return
          await waitForIdleMotion(camera, () => cancelled)
          if (cancelled) return
          const batch = cellAreas.slice(i, i + BG_BATCH_CHUNKS)
          if (!held.holdsAll(batch, ownOnly)) {
            await held.need(batch, ownOnly, { quiet: true, concurrency: 1, batchSize: BG_BATCH_CHUNKS })
            if (cancelled) return
            await yieldTurn()
          }
          cellRetained.push(...batch)
        }
      }

      // 2. When at tile/chunk zoom (`!fromAfar`), warm surrounding chunks outward in distance rings up to `maxResident`.
      if (fromAfar) {
        retainedRef.current = cellRetained
        if (!cancelled) held.keepView(name, [viewArea, ...cellRetained], tileSkip)
        return
      }

      const allSpaceAreas = held.spaceChunkAreas(space, tileSkip)
      const ordered = orderAreasByDistance(allSpaceAreas, tileCenterCol, tileCenterRow, undefined, maxResident)
      const retained: SpaceArea[] = [...cellRetained]
      const seenKeys = new Set(retained.map(spaceAreaKey))

      for (let i = 0; i < ordered.length; i += BG_BATCH_CHUNKS) {
        if (cancelled) return
        await waitForIdleMotion(camera, () => cancelled)
        if (cancelled) return
        const batch = ordered.slice(i, i + BG_BATCH_CHUNKS)
        if (!held.holdsAll(batch, tileSkip)) {
          await held.need(batch, tileSkip, { quiet: true, concurrency: 1, batchSize: BG_BATCH_CHUNKS })
          if (cancelled) return
          await yieldTurn()
        }
        for (const a of batch) {
          const k = spaceAreaKey(a)
          if (!seenKeys.has(k)) {
            seenKeys.add(k)
            retained.push(a)
          }
        }
        retainedRef.current = retained
        held.keepView(name, [viewArea, ...retained], tileSkip)
      }
      if (!cancelled) {
        retainedRef.current = retained
        held.keepView(name, [viewArea, ...retained], tileSkip)
      }
    }

    run().catch(noteFailure('maps', 'Could not warm surrounding map sections'))
    return () => {
      cancelled = true
    }
    // Re-sorts whenever the viewport center crosses into a new chunk, zoom crosses afar/near, or budget/refresh changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settled, held, space, name, centerChunkKey, fromAfar, overviewOnly, size === null, refreshes, refusals, saved, budget.maxResidentChunks, camera, pictures, afar])

  return null
}

/** A space's far picture; none for a space the held map doesn't have (yet). */
const farPictureOf = (held: HeldMap, space: string): FarPicture | undefined => mapSpaces(held.outline).find((l) => l.id === space)?.farPicture

/** The overview level a space of a held map is drawn from at a zoom: null for one with a far picture, no stored overview, or seen close. */
const overviewShown = (held: HeldMap, space: string, zoom: number): number | null =>
  held.overview && !farPictureOf(held, space) ? overviewLevel(zoom, held.outline.tile) : null

/**
 * A space's stored overview:
 * - At overview zoom (`level !== null`): primary display layer (gated during initial load).
 * - At closer zooms (`level === null`, including desktop `3 < tilePixels < 6` and fast pans on mega-maps): mounts
 *   level-0 overview tiles underneath `LayerStack` (`reportGate={false}`) while `!held.edited`, guaranteeing zero blank
 *   holes during zoom transitions or rapid pans into un-warmed regions (and hiding immediately when the user edits tiles
 *   in Map Studio so erased holes never show stale overview pixels).
 */
function OverviewInView({ held, space }: { held: HeldMap; space: string }) {
  const zoom = useViewZoom()
  const edited = useSyncExternalStore(
    (fn) => held.listenChanges((ev) => {
      if (ev.full) fn()
    }),
    () => held.edited
  )
  const level = overviewShown(held, space, zoom)
  if (level !== null) return <OverviewPictures held={held} space={space} level={level} reportGate />
  if (!held.overview || farPictureOf(held, space) || edited) return null
  return <OverviewPictures held={held} space={space} level={0} reportGate={false} />
}

/** Draws its children from one space of a held map: the layers inside read their tiles from it, and only that space's chunks in view block initial load. */
export function HeldMapLayers({
  held,
  space,
  camera,
  isNested = false,
  children
}: {
  held: HeldMap | null | undefined
  space: string
  camera?: ViewCamera
  /** True for nested `PlaceInsides` maps so their chunk load reports as a layer instead of flipping the parent `chunksReady` latch. */
  isNested?: boolean
  children: ReactNode
}) {
  const zoom = useViewZoom()
  const chunkRing = useGameplaySettings((s) => s.settings.chunkRing)
  const budget = useMemo(() => mapResidencyBudget(chunkRing), [chunkRing])
  const pictures = useMemo(() => new ChunkPictures(budget), [held])
  const saved = useMemo(() => (held ? new SavedPictures(held, pictures) : null), [held, pictures])
  const pieceCache = useMemo(() => new PieceCanvasCache(budget.maxPieceBytes), [held])
  useEffect(() => saved?.follow(), [saved])

  useEffect(() => {
    pictures.setBudget(budget)
    pieceCache.setMaxBytes(budget.maxPieceBytes)
  }, [pictures, pieceCache, budget])

  // Free offscreen chunk & piece canvas bitmaps immediately when switching away from this map view.
  useEffect(
    () => () => {
      pictures.clear()
      pieceCache.clear()
    },
    [pictures, pieceCache]
  )

  const fromAfar = Boolean(held && (Boolean(farPictureOf(held, space)) || overviewShown(held, space, zoom) !== null))
  const value = useMemo<HeldLayersValue | null>(
    () => (held && saved ? { held, space, pictures, saved, pieceCache, budget, fromAfar, camera } : null),
    [held, space, pictures, saved, pieceCache, budget, fromAfar, camera]
  )
  if (!held || !saved || !value) return <>{children}</>
  return (
    <HeldLayers.Provider value={value}>
      <HoldInView held={held} space={space} pictures={pictures} saved={saved} pieceCache={pieceCache} budget={budget} camera={camera} isNested={isNested} />
      <OverviewInView held={held} space={space} />
      {children}
    </HeldLayers.Provider>
  )
}

/** The space an editor edits as it is held right now, for what is drawn over its layers: changes as in-view or cell chunks are read and let go. */
const LiveMap = createContext<MapSpace | null>(null)

/**
 * Gives what is drawn inside it the space as held now (`live`, its `space`), drawn again only when in-view chunks,
 * collision/cells, or edits change — never on off-screen background tile streaming.
 */
export function LiveMapLayers({ held, live, space, children }: { held: HeldMap | null | undefined; live: (() => MapData) | undefined; space: string; children: ReactNode }) {
  const map = useHeldLive(held, live, space)
  return <LiveMap.Provider value={map}>{children}</LiveMap.Provider>
}

/**
 * One space of the map edited as held now (`live`), re-computed only when chunks intersecting the current `ViewArea`,
 * collision/cells layers, or edits/refreshes change — ignoring off-screen tile-only background streaming.
 */
export function useHeldLive(held: HeldMap | null | undefined, live: (() => MapData) | undefined, space: string): MapSpace | null {
  const area = useViewArea()
  const tileArea = useMemo(() => (held && area ? tilesInView(area, held.outline.tile) : null), [held, area])
  const versionRef = useRef(0)
  const changes = useSyncExternalStore(
    (changed) => {
      if (!held) return () => undefined
      return held.listenChanges((ev) => {
        if (ev.full || ev.hasCollisionOrCells || tileArea === null) {
          versionRef.current++
          changed()
          return
        }
        for (const touched of ev.areas) {
          if (touched.space === space && touched.column < tileArea.column + tileArea.columns && touched.column + touched.columns > tileArea.column && touched.row < tileArea.row + tileArea.rows && touched.row + touched.rows > tileArea.row) {
            versionRef.current++
            changed()
            return
          }
        }
      })
    },
    () => versionRef.current
  )
  return useMemo(() => (held && live ? findMapSpace(live(), space) : null), [held, live, space, changes])
}

/** `map` as held now, when it is the space edited around this (inside `LiveMapLayers`); else `map` itself. */
export function useLiveMap(map: MapSpace): MapSpace {
  const live = useContext(LiveMap)
  return live && live.id === map.id && live.space === map.space ? live : map
}

/** Draws `children` again each time the map edited around it is read or let go a chunk of (inside `LiveMapLayers`). */
export function OnLiveMap({ children }: { children: () => ReactNode }) {
  useContext(LiveMap)
  return <>{children()}</>
}
