import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type MutableRefObject } from 'react'
import { Grid } from 'lucide-react'
import { spaceArea, type TileLayerData, type MapSpace } from '@shared/maps'
import { chunkIn, chunksInView, piecesInView, type TileChunk } from '@shared/mapLayers/chunk'
import { chunkPictureSize, orderChunksByDistance, tilesInView, viewportChunkCenter, wholeLayers } from '@shared/mapLayers'
import { sameValue } from '@shared/sameValue'
import { useData, assetUrl } from '../../../store/data'
import { useImageLoad } from '../../../lib/useLoadedImages'
import { useSameValue } from '../../../lib/useSameValue'
import { InViewChunks } from '../../space/InViewChunks'
import { useViewArea, useViewZoom } from '../../space/viewZoom'
import type { Bounds } from '@shared/shapes'
import { registerLayerType } from '../layerTypes'
import { paintTileChunk } from '../../../game/map/paintTiles'
import { drawTileChunk, tileReach, tilesOfPiece } from '../../../game/map/drawTileChunk'
import { frameDraws } from '../../../game/map/FrameDraws'
import { ChunkPictures, type ChunkPicture } from '../../../game/map/ChunkPictures'
import type { SavedPictures } from '../../../game/map/SavedPictures'
import { PieceCanvasCache, type ShownPiece } from '../../../game/map/PieceCanvasCache'
import type { DrawContext } from '../../../game/map/paint'
import { useChunkPicture, useHeldAreaChanges, useHeldLayers } from '../HeldLayers'
import { showsFarPicture } from '../FarMapPicture'
import { useMapLoadGate, useMapLoadProgress } from '../MapLoadGate'

interface ChunkTilesProps {
  layerId: string
  chunk: TileChunk
  /** Whether a chunk's tiles can be read now (asked when it draws: a hidden view shown again draws with what it was last given). */
  canRead: (key: string) => boolean
  /** Whether they could be read when this was last rendered, so a square still empty is drawn once they can. */
  readable: boolean
  version: number
  fromHeld: boolean
  layerRef: MutableRefObject<TileLayerData>
  draw: DrawContext
  pieceCache: PieceCanvasCache
  /** True while the initial loading curtain is up so visible pieces paint eagerly in time-sliced rAF instead of waiting for idle. */
  eager: boolean
}

interface PieceCanvasProps extends ChunkTilesProps {
  /** The square of the chunk drawn. */
  piece: TileChunk
  /** Told when its tiles are first drawn (or settled), and when it unmounts. */
  onDrawn: (piece: string, drawn: boolean) => void
}

/** Where a chunk sits in its layer, in the layer's pixels. */
function chunkBox(chunk: TileChunk, tile: { w: number; h: number }) {
  return { left: chunk.column * tile.w, top: chunk.row * tile.h, width: chunk.columns * tile.w, height: chunk.rows * tile.h }
}

/** Shared eager rAF slicer for close-zoom initial curtain piece paints (`<= 8ms` per frame). */
class EagerPieceQueue {
  private readonly pending = new Map<object, () => void>()
  private raf = 0

  ask(owner: object, run: () => void): void {
    this.pending.delete(owner)
    this.pending.set(owner, run)
    if (!this.raf) this.raf = window.requestAnimationFrame(this.step)
  }

  cancel(owner: object): void {
    this.pending.delete(owner)
  }

  private readonly step = (): void => {
    this.raf = 0
    const t0 = performance.now()
    for (const [owner, fn] of this.pending) {
      this.pending.delete(owner)
      fn()
      if (performance.now() - t0 >= 8) break
    }
    if (this.pending.size > 0 && !this.raf) this.raf = window.requestAnimationFrame(this.step)
  }
}

const eagerPieceQueue = new EagerPieceQueue()

/**
 * One square (`32×32` tiles) of a chunk drawn at full size.
 * - Its canvas is the only copy of what it shows while it is on screen. Going out of view it hands it to `pieceCache`,
 *   and coming back it is filled from there: no tile is drawn, nor read while its chunk is the same revision.
 * - Edit path: when `version` bumps (e.g. Map Studio brush stroke), verifies `tilesOfPiece` equality so untouched
 *   sibling pieces in the edited chunk do zero canvas redraws.
 */
const PieceCanvas = memo(
  function PieceCanvas({ layerId, chunk, piece, canRead, readable, version, fromHeld, layerRef, draw, pieceCache, eager, onDrawn }: PieceCanvasProps) {
    const canvas = useRef<HTMLCanvasElement>(null)
    const drawnRef = useRef(false)
    /** The tiles and fast stamp it shows now. */
    const shown = useRef<ShownPiece | null>(null)
    const box = chunkBox(piece, draw.tile)
    const cacheKey = `${layerId}|${piece.key}`
    const stamp = `${version}|${fromHeld ? 1 : 0}`
    const keeping = useRef({ pieceCache, cacheKey })
    keeping.current = { pieceCache, cacheKey }
    /** Where its canvas was handed over to, to take it back when it was only hidden. */
    const given = useRef<{ pieceCache: PieceCanvasCache; cacheKey: string } | null>(null)

    useLayoutEffect(() => {
      const own = canvas.current
      drawnRef.current = false
      if (own && given.current && !given.current.pieceCache.takeBack(given.current.cacheKey, own)) shown.current = null
      given.current = null
      return () => {
        if (!own || !shown.current) return
        given.current = keeping.current
        given.current.pieceCache.put(given.current.cacheKey, own, shown.current)
      }
    }, [])

    useLayoutEffect(() => {
      const markDrawn = () => {
        if (!drawnRef.current) {
          drawnRef.current = true
          onDrawn(piece.key, true)
        }
      }

      /** Its canvas, emptied to be drawn on (at its full size again, had it been let go while hidden). */
      const cleared = (): CanvasRenderingContext2D | null => {
        const own = canvas.current
        const g = own?.getContext('2d')
        if (!own || !g) return null
        if (own.width !== box.width) own.width = box.width
        if (own.height !== box.height) own.height = box.height
        g.clearRect(0, 0, box.width, box.height)
        g.imageSmoothingEnabled = false
        return g
      }

      /** Its tiles as they are now; null while they can't be read. */
      const readTiles = () => (canRead(chunk.key) ? tilesOfPiece(layerRef.current, piece, draw.reader) : null)

      /** Whether it shows what it should with nothing drawn: as it is, or from when it was last in view. */
      const settle = (): boolean => {
        const was = shown.current
        if (was?.draw === draw) {
          if (was.stamp === stamp) return true
          // Its chunk changed, though not always this square of it.
          const tiles = readTiles()
          if (tiles && was.tiles.every((gid, i) => gid === tiles[i])) {
            shown.current = { tiles, draw, stamp }
            return true
          }
        }
        const kept = pieceCache.take(cacheKey, stamp, draw, box.width, box.height, readTiles)
        if (!kept) return false
        cleared()?.drawImage(kept.canvas, 0, 0)
        kept.canvas.width = 0
        kept.canvas.height = 0
        shown.current = { tiles: kept.tiles, draw, stamp }
        return true
      }

      const paint = () => {
        const tiles = readTiles()
        const g = tiles && cleared()
        if (!g) return
        shown.current = drawTileChunk(g, layerRef.current, piece, draw) ? { tiles, draw, stamp } : null
        markDrawn()
      }

      if (settle()) {
        markDrawn()
        return undefined
      }
      if (drawnRef.current) return paint()
      const owner = {}
      if (eager) {
        eagerPieceQueue.ask(owner, paint)
        return () => eagerPieceQueue.cancel(owner)
      }
      frameDraws.ask(owner, paint)
      return () => frameDraws.cancel(owner)
    }, [stamp, cacheKey, chunk.key, piece.key, canRead, readable, box.width, box.height, layerRef, draw, pieceCache, eager, onDrawn])

    useLayoutEffect(() => () => onDrawn(piece.key, false), [piece.key, onDrawn])
    return (
      <canvas
        ref={canvas}
        width={box.width}
        height={box.height}
        className="block [image-rendering:pixelated]"
        style={{ position: 'absolute', ...box, contain: 'strict' }}
      />
    )
  },
  (prev, next) =>
    prev.layerId === next.layerId &&
    prev.chunk.key === next.chunk.key &&
    prev.piece.key === next.piece.key &&
    prev.version === next.version &&
    prev.fromHeld === next.fromHeld &&
    prev.canRead === next.canRead &&
    prev.readable === next.readable &&
    prev.draw === next.draw &&
    prev.pieceCache === next.pieceCache &&
    prev.eager === next.eager &&
    prev.onDrawn === next.onDrawn
)

interface ChunkPictureProps {
  chunk: TileChunk
  /** The picture it is drawn from (drawn to fill the chunk). */
  picture: ChunkPicture
  /** How big it is shown (`chunkPictureSize`), so it takes no more memory than the screen needs. */
  size: number
  tile: { w: number; h: number }
}

/** A chunk drawn from its far picture, stretched over the chunk. */
const ChunkPictureCanvas = memo(function ChunkPictureCanvas({ chunk, picture, size, tile }: ChunkPictureProps) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const shrink = Math.min(1, size / picture.size)
  const width = Math.max(1, Math.ceil(picture.canvas.width * shrink))
  const height = Math.max(1, Math.ceil(picture.canvas.height * shrink))
  useLayoutEffect(() => {
    const g = canvas.current?.getContext('2d')
    if (!g) return
    g.clearRect(0, 0, width, height)
    g.imageSmoothingQuality = 'medium'
    g.drawImage(picture.canvas, 0, 0, width, height)
  }, [picture, width, height])
  return (
    <canvas
      ref={canvas}
      width={width}
      height={height}
      className="block"
      style={{ position: 'absolute', ...chunkBox(chunk, tile), contain: 'strict' }}
    />
  )
})

interface ChunkCanvasProps extends ChunkTilesProps {
  /** What is on screen, in the layer's pixels; null for all of it. */
  view: Bounds | null
  /** Shared chunk pictures, subscribed per-chunk so off-screen bakes trigger zero re-renders here. */
  pictures: ChunkPictures
  /** Whether to show this chunk's underlayer picture while pieces paint. */
  showUnder: boolean
  /** Optional parent callback when a piece finishes its initial draw (for close-zoom curtain gating). */
  onPieceReady?: (pieceKey: string, ready: boolean) => void
}

/**
 * A chunk drawn tile by tile in the `32×32` squares on screen (`piecesInView`). Tracks piece readiness in a ref and
 * triggers at most one state flip when `allDrawn` transitions `false ↔ true` (instead of up to 16 re-renders per chunk).
 */
function ChunkCanvas({ view, pictures, showUnder, onPieceReady, ...tiles }: ChunkCanvasProps) {
  const { layerId, chunk, draw } = tiles
  const under = useChunkPicture(pictures, layerId, chunk.key)
  const pieces = piecesInView(chunk, draw.tile, view)
  const pieceKeysRef = useRef<readonly string[]>([])
  pieceKeysRef.current = pieces.map((p) => p.key)

  const drawnRef = useRef<Set<string>>(new Set())
  const [allDrawn, setAllDrawn] = useState(false)
  const onPieceReadyRef = useRef(onPieceReady)
  onPieceReadyRef.current = onPieceReady

  const onDrawn = useCallback((piece: string, now: boolean) => {
    const set = drawnRef.current
    const had = set.has(piece)
    if (had === now) return
    if (now) set.add(piece)
    else set.delete(piece)
    onPieceReadyRef.current?.(piece, now)
    const keys = pieceKeysRef.current
    const nextAll = keys.length > 0 && keys.every((k) => set.has(k))
    setAllDrawn((prev) => (prev === nextAll ? prev : nextAll))
  }, [])

  // Re-evaluate `allDrawn` when the visible piece slice changes (e.g. panning into a new 32×32 square).
  const sliceKey = pieces.map((p) => p.key).join('|')
  useLayoutEffect(() => {
    const keys = pieceKeysRef.current
    const nextAll = keys.length > 0 && keys.every((k) => drawnRef.current.has(k))
    setAllDrawn((prev) => (prev === nextAll ? prev : nextAll))
  }, [sliceKey])

  return (
    <>
      {showUnder && under && !allDrawn && <ChunkPictureCanvas chunk={chunk} picture={under} size={under.size} tile={draw.tile} />}
      {pieces.map((piece) => (
        <PieceCanvas key={`${layerId}|${piece.key}`} {...tiles} piece={piece} onDrawn={onDrawn} />
      ))}
    </>
  )
}

interface FarChunkProps {
  layerId: string
  chunk: TileChunk
  /** How big its picture is shown. */
  size: number
  version: number
  /** Whether its tiles are to be drawn into its picture now (close enough, and held). */
  readable: boolean
  /** Whether a chunk's tiles can be read now (asked when it draws). */
  canRead: (key: string) => boolean
  draw: DrawContext
  pictures: ChunkPictures
  /** The pictures the map was saved with; null for one not read from a store. */
  saved: SavedPictures | null
  /** What a chunk holds now, as a number that changes with it (`version`, asked when it draws). */
  versionOf: (key: string) => number
  /** A chunk's picture to be drawn a part at a time, as the chunk is now. */
  bakeChunk: (chunk: TileChunk) => () => boolean
  /** Notes the tiles a chunk's saved picture shows, once they can be read. */
  learnChunk: (chunk: TileChunk) => void
}

/** A chunk seen from afar: subscribes ONLY to its own `(layerId, chunk.key)` picture so off-screen bakes trigger zero re-renders here. */
const FarChunk = memo(function FarChunk({ layerId, chunk, size, version, readable, canRead, draw, pictures, saved, versionOf, bakeChunk, learnChunk }: FarChunkProps) {
  const picture = useChunkPicture(pictures, layerId, chunk.key)
  // Changes too when only what the picture can come from did: its saved one was refused, say.
  const told = pictures.chunkVersion(layerId, chunk.key)
  useLayoutEffect(() => {
    if (!pictures.wants(layerId, chunk.key, versionOf(chunk.key), draw)) {
      if (readable) learnChunk(chunk)
      return undefined
    }
    if (saved?.expects(layerId, chunk.key)) {
      if (draw.look) return saved.ask(layerId, chunk, draw.tile, draw.look)
      saved.refuse(layerId, chunk.key)
    }
    if (!readable || !canRead(chunk.key)) return undefined
    const owner = {}
    frameDraws.ask(owner, bakeChunk(chunk))
    return () => frameDraws.cancel(owner)
  }, [picture, told, readable, canRead, version, layerId, chunk, draw, pictures, saved, versionOf, bakeChunk, learnChunk])
  return picture ? <ChunkPictureCanvas chunk={chunk} picture={picture} size={size} tile={draw.tile} /> : null
})

/** Bridges `ChunkCanvas` and `FarChunk` cleanly for one chunk with per-chunk picture subscription. */
const RenderedChunk = memo(function RenderedChunk({
  layerId,
  chunk,
  size,
  version,
  fromHeld,
  readable,
  canRead,
  layerRef,
  draw,
  pictures,
  saved,
  versionOf,
  bakeChunk,
  learnChunk,
  pieceCache,
  nearActive,
  nearView,
  eager,
  onPieceReady
}: {
  layerId: string
  chunk: TileChunk
  size: number | null
  version: number
  fromHeld: boolean
  readable: boolean
  canRead: (key: string) => boolean
  layerRef: MutableRefObject<TileLayerData>
  draw: DrawContext
  pictures: ChunkPictures
  saved: SavedPictures | null
  versionOf: (key: string) => number
  bakeChunk: (chunk: TileChunk) => () => boolean
  learnChunk: (chunk: TileChunk) => void
  pieceCache: PieceCanvasCache
  nearActive: boolean
  nearView: Bounds | null
  eager: boolean
  onPieceReady?: (pieceKey: string, ready: boolean) => void
}) {
  const picture = useChunkPicture(pictures, layerId, chunk.key)
  // Keep PieceCanvas mounted across zoom-out transitions until this chunk's FarChunk picture is ready, and across brief refresh reloads.
  const tiles = size === null || (!picture && nearActive)
  return (
    <>
      {tiles ? (
        <ChunkCanvas
          layerId={layerId}
          chunk={chunk}
          canRead={canRead}
          readable={readable}
          version={version}
          fromHeld={fromHeld}
          layerRef={layerRef}
          draw={draw}
          pieceCache={pieceCache}
          view={nearView}
          pictures={pictures}
          showUnder={size === null}
          eager={eager}
          onPieceReady={onPieceReady}
        />
      ) : null}
      {size !== null || (!readable && !tiles) ? (
        <FarChunk
          layerId={layerId}
          chunk={chunk}
          size={size ?? Number.POSITIVE_INFINITY}
          version={version}
          readable={readable && size !== null}
          canRead={canRead}
          draw={draw}
          pictures={pictures}
          saved={saved}
          versionOf={versionOf}
          bakeChunk={bakeChunk}
          learnChunk={learnChunk}
        />
      ) : null}
    </>
  )
})

export function TileLayer({ layer, map }: { layer: TileLayerData; map: MapSpace }) {
  const held = useHeldLayers()
  const gate = useMapLoadGate()
  const gateProgress = useMapLoadProgress(gate)
  const settled = !gate || Boolean(gateProgress?.settled)
  const zoom = useViewZoom()
  const area = useViewArea()
  const assets = useData((s) => s.assets)
  // A saved map comes back with copies of its tilesets: the same ones draw nothing again.
  const tilesets = useSameValue(map.tilesets)
  const found = useMemo(
    () =>
      Object.fromEntries(
        tilesets.flatMap((t) => {
          const a = assets.find((x) => x.id === t.image)
          return a ? [[t.image, assetUrl(a)]] : []
        })
      ),
    [tilesets, assets]
  )
  const urls = useSameValue(found)
  const urlList = useMemo(() => Object.values(urls), [urls])
  const { images, failed: failedImages } = useImageLoad(urlList)
  const allTilesetsSettled = urlList.every((u) => Boolean(images[u] || failedImages[u]))

  const tileW = map.tile.w
  const tileH = map.tile.h
  const reader = held?.held ?? wholeLayers
  const heldMap = held?.held ?? null
  const canRead = useCallback((key: string) => !heldMap || heldMap.holds(layer.id, key), [heldMap, layer.id])
  /** What a chunk holds now, as a number that changes with it. */
  const versionOf = useCallback((key: string) => (chunkVersionsRef.current.get(key) ?? 0) + (heldMap?.reads(layer.id, key) ?? 0), [heldMap, layer.id])
  // The map's saved pictures show its tilesets as they were saved: with others drawn here, they are not used.
  const stored = heldMap?.outline
  const asStored = useMemo(() => Boolean(stored && sameValue([stored.tilesets, stored.tile.w, stored.tile.h], [tilesets, tileW, tileH])), [stored, tilesets, tileW, tileH])
  const look = useMemo(() => (asStored ? {} : undefined), [asStored, tilesets, tileW, tileH, urls])
  const draw = useMemo<DrawContext>(
    () => ({ tilesets, tile: { w: tileW, h: tileH }, image: (asset) => images[urls[asset]], reader, look }),
    [tilesets, tileW, tileH, images, urls, reader, look]
  )
  // A held map shares one map-wide `ChunkPictures` and `PieceCanvasCache` across all tile layers.
  const ownPictures = useMemo(() => new ChunkPictures(), [])
  const ownPieceCache = useMemo(() => new PieceCanvasCache(), [])
  useEffect(() => () => {
    ownPictures.clear()
    ownPieceCache.clear()
  }, [ownPictures, ownPieceCache])
  const pictures = held?.pictures ?? ownPictures
  const saved = held?.saved ?? null
  const pieceCache = held?.pieceCache ?? ownPieceCache
  const size = chunkPictureSize(zoom, map.tile)

  // Subscribe ONLY to `HeldMap` changes overlapping the visible tile area (zero re-renders on off-screen ring loads).
  const visibleTileArea = useMemo(() => (area ? tilesInView(area, map.tile) : null), [area, map.tile])
  const areaHeldChanges = useHeldAreaChanges(heldMap, held?.space ?? map.space, visibleTileArea)

  // Each chunk's revision, so painting redraws only the chunks it changed.
  const layerRef = useRef(layer)
  layerRef.current = layer
  const prevChunksRef = useRef<TileLayerData['chunks'] | null>(null)
  const chunkVersionsRef = useRef<Map<string, number>>(new Map())

  if (!held && prevChunksRef.current !== layer.chunks) {
    const was = prevChunksRef.current ?? {}
    for (const key of new Set([...Object.keys(was), ...Object.keys(layer.chunks)])) {
      if (was[key] !== layer.chunks[key]) chunkVersionsRef.current.set(key, (chunkVersionsRef.current.get(key) ?? 0) + 1)
    }
    prevChunksRef.current = layer.chunks
  }

  // Only chunks that actually hold tile data in this layer need canvases or load-gate waiting. Held, it is the same set
  // while a stroke only changes tiles in them, so nothing made from it is made again each frame.
  const dataChunks = useMemo(
    () => (heldMap ? new Set(heldMap.kept(layer)) : new Set(Object.keys(layer.chunks))),
    [heldMap, heldMap ? layer.id : layer, heldMap?.listRevision]
  )
  const hasChunkData = useCallback((key: string) => dataChunks.has(key), [dataChunks])

  const within = spaceArea(map)
  const visibleChunks = useMemo(
    () => chunksInView(within, map.tile, area).filter((c) => dataChunks.has(c.key)),
    [within, map.tile, area, dataChunks]
  )
  const inViewKeys = useMemo(() => visibleChunks.map((c) => c.key), [visibleChunks])
  const inViewSig = inViewKeys.join(' ')
  const viewCenter = useMemo(() => (area ? viewportChunkCenter(area, map.tile) : null), [area, map.tile])
  const centerChunkKey = viewCenter ? `${Math.floor(viewCenter.col)},${Math.floor(viewCenter.row)}` : ''

  // Protect all in-view chunks and evict excess off-screen canvases farthest-first across all layers of the map.
  useLayoutEffect(() => {
    pictures.keepOnly(layer.id, new Set(inViewKeys), viewCenter ?? undefined)
  }, [pictures, layer.id, inViewSig, viewCenter?.col, viewCenter?.row])
  useEffect(() => () => pictures.dropLayer(layer.id), [pictures, layer.id])

  // What was last on screen while close enough to show tiles: only as much as fills the screen at full size.
  const nearRef = useRef<{ chunks: ReadonlySet<string>; view: Bounds | null }>({ chunks: new Set(), view: null })
  if (size === null) nearRef.current = { chunks: new Set(inViewKeys), view: area }

  // Skip tile baking when viewing a FarPicture or an overview level (`fromAfar`).
  const skipForFar = showsFarPicture(map, zoom) || Boolean(held?.fromAfar)
  const chunksLoaded = Boolean(gateProgress?.chunksReady)
  /** A chunk's picture to be drawn a part at a time, as the chunk is now. */
  const bakeChunk = useCallback(
    (chunk: TileChunk) => {
      const version = versionOf(chunk.key)
      return pictures.bake(
        layer.id,
        chunk,
        draw.tile,
        version,
        draw,
        (g, rows) => drawTileChunk(g, layerRef.current, rows, draw),
        () => canRead(chunk.key) && versionOf(chunk.key) === version,
        { read: () => tilesOfPiece(layerRef.current, chunk, draw.reader), reach: tileReach(draw) }
      )
    },
    [pictures, layer.id, draw, canRead, versionOf]
  )

  const learnChunk = useCallback(
    (chunk: TileChunk) => {
      if (canRead(chunk.key)) pictures.learn(layer.id, chunk.key, versionOf(chunk.key), () => tilesOfPiece(layerRef.current, chunk, draw.reader))
    },
    [pictures, layer.id, draw, canRead, versionOf]
  )
  // While the curtain is up, a saved picture that arrives or is refused is counted.
  const savedChanges = useSyncExternalStore(
    useCallback((changed: () => void) => (settled ? undefined : saved?.listen(changed)) ?? (() => undefined), [saved, settled]),
    () => (settled ? 0 : (saved?.changes ?? 0))
  )

  // Close-zoom (`size === null`) initial curtain tracking: gate directly on visible `32×32` `PieceCanvas` squares
  // painting at crisp 1:1 resolution (never lifting onto a blurry 3px/tile stand-in).
  const visiblePieceKeys = useMemo(() => {
    if (size !== null || skipForFar || !area) return []
    const out: string[] = []
    for (const chunk of visibleChunks) for (const p of piecesInView(chunk, map.tile, area)) out.push(p.key)
    return out
  }, [size === null, skipForFar, area, visibleChunks, map.tile])
  const readyPiecesRef = useRef<Set<string>>(new Set())
  const [readyPieceTick, setReadyPieceTick] = useState(0)
  useEffect(() => {
    readyPiecesRef.current.clear()
    setReadyPieceTick((n) => n + 1)
  }, [gate, layer.id])
  const onPieceReady = useCallback((pieceKey: string, ready: boolean) => {
    if (settled) return
    const set = readyPiecesRef.current
    if (set.has(pieceKey) === ready) return
    if (ready) set.add(pieceKey)
    else set.delete(pieceKey)
    setReadyPieceTick((n) => n + 1)
  }, [settled])

  // Mid/far-zoom (`size !== null`) initial curtain tracking: bake strictly `visibleChunks` in <= 8ms rAF slices.
  const bakedSettledRef = useRef<Set<string>>(new Set())
  const [bakedTick, setBakedTick] = useState(0)
  useEffect(() => {
    bakedSettledRef.current.clear()
    setBakedTick((n) => n + 1)
  }, [gate, layer.id])

  useEffect(() => {
    if (!gate || settled || skipForFar || size === null || !allTilesetsSettled || !chunksLoaded || visibleChunks.length === 0) return
    const pending = visibleChunks.filter((chunk) => {
      if (!canRead(chunk.key) || saved?.expects(layer.id, chunk.key)) return false
      if (bakedSettledRef.current.has(chunk.key)) return false
      const pic = pictures.find(layer.id, chunk.key)
      if (!pic || pic.stale || pic.missing) return true
      bakedSettledRef.current.add(chunk.key)
      return false
    })
    if (pending.length === 0) {
      setBakedTick((n) => n + 1)
      return
    }
    let cancelled = false
    let idx = 0
    let raf = 0
    let bake: (() => boolean) | null = null
    const FRAME_BUDGET_MS = 8
    const step = () => {
      if (cancelled || gate.settled) return
      const t0 = performance.now()
      do {
        const chunk = pending[idx]
        bake ??= bakeChunk(chunk)
        if (bake()) continue
        bake = null
        idx++
        if (canRead(chunk.key)) bakedSettledRef.current.add(chunk.key)
      } while (idx < pending.length && performance.now() - t0 < FRAME_BUDGET_MS)
      setBakedTick((n) => n + 1)
      if (idx < pending.length) raf = window.requestAnimationFrame(step)
    }
    raf = window.requestAnimationFrame(step)
    return () => {
      cancelled = true
      window.cancelAnimationFrame(raf)
    }
  }, [gate, settled, skipForFar, size === null, allTilesetsSettled, chunksLoaded, visibleChunks, canRead, pictures, saved, savedChanges, layer.id, bakeChunk, areaHeldChanges])

  // Report viewport-scoped readiness to `MapLoadTracker` with an explicit dependency array.
  useLayoutEffect(() => {
    if (!gate || settled) return
    if (!area || skipForFar || visibleChunks.length === 0) {
      gate.reportLayer(layer.id, 0, 0)
      return
    }
    if (size === null) {
      const total = visiblePieceKeys.length
      if (!allTilesetsSettled || !chunksLoaded) {
        gate.reportLayer(layer.id, 0, total)
        return
      }
      let done = 0
      for (const pk of visiblePieceKeys) if (readyPiecesRef.current.has(pk)) done++
      gate.reportLayer(layer.id, done, total)
      return
    }
    if (!allTilesetsSettled) {
      gate.reportLayer(layer.id, 0, visibleChunks.length)
      return
    }
    let total = 0
    let done = 0
    for (const chunk of visibleChunks) {
      if (chunksLoaded && !canRead(chunk.key) && !saved?.awaits(layer.id, chunk.key)) continue
      total++
      const pic = pictures.find(layer.id, chunk.key)
      if (pic && (!pic.missing || bakedSettledRef.current.has(chunk.key))) done++
    }
    gate.reportLayer(layer.id, done, total)
  }, [gate, settled, area, skipForFar, size === null, allTilesetsSettled, chunksLoaded, visibleChunks, visiblePieceKeys, readyPieceTick, bakedTick, canRead, pictures, saved, savedChanges, layer.id])
  useLayoutEffect(() => () => gate?.removeLayer(layer.id), [gate, layer.id])

  // Post-curtain distance-ordered background `ChunkPictures` baking via `frameDraws.askBackground` (yields during pan/zoom).
  // Subscribes imperatively to `heldMap.listenChanges` so background chunk arrivals never trigger React re-renders of `TileLayer`.
  useEffect(() => {
    if (!settled || skipForFar || !allTilesetsSettled || !viewCenter || dataChunks.size === 0) return
    const limit = held?.budget.maxOffscreenPictures ?? 64
    let cancelled = false
    const owner = {}
    let queue: string[] = []
    let cursor = 0
    let scheduled = false
    /** Chunks changed since the queue was made: it is made again when next drawn from, not at each change. */
    let outdated = false
    let bake: (() => boolean) | null = null

    const rebuildQueue = () => {
      const orderedKeys = orderChunksByDistance(dataChunks, viewCenter.col, viewCenter.row, undefined, limit)
      queue = orderedKeys.filter((key) => canRead(key) && !saved?.expects(layer.id, key) && pictures.wants(layer.id, key, versionOf(key), draw))
      // Known by their tiles before anything is painted on them, so only that is drawn again.
      for (const key of orderedKeys) {
        const chunk = chunkIn(key)
        if (chunk) learnChunk(chunk)
      }
      cursor = 0
      outdated = false
    }

    /** The next chunk to bake, nearest first; null once none is left, or the rest are too far off to be kept. */
    const nextBake = (): (() => boolean) | null => {
      while (cursor < queue.length) {
        const key = queue[cursor++]
        const chunk = canRead(key) && !saved?.expects(layer.id, key) && pictures.wants(layer.id, key, versionOf(key), draw) ? chunkIn(key) : null
        if (!chunk) continue
        if (pictures.keeps(layer.id, chunk, draw.tile)) return bakeChunk(chunk)
        cursor = queue.length
      }
      return null
    }

    const scheduleNext = () => {
      if (cancelled || scheduled || (!outdated && cursor >= queue.length)) return
      scheduled = true
      frameDraws.askBackground(owner, () => {
        // Let go of first, so one that fails is left behind rather than tried for ever.
        scheduled = false
        if (outdated) rebuildQueue()
        const next = bake ?? nextBake()
        bake = null
        if (next?.()) bake = next
        scheduled = bake !== null || cursor < queue.length
        return scheduled
      })
    }

    rebuildQueue()
    scheduleNext()

    const stopHeld = heldMap?.listenChanges((ev) => {
      if (cancelled) return
      if (!ev.full && !ev.layers.has(layer.id)) return
      outdated = true
      scheduleNext()
    })

    return () => {
      cancelled = true
      stopHeld?.()
      frameDraws.cancel(owner)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- re-sorts only when center chunk, data chunks, or budget changes
  }, [settled, skipForFar, allTilesetsSettled, centerChunkKey, dataChunks, canRead, pictures, layer.id, draw, bakeChunk, learnChunk, versionOf, saved, heldMap, held?.budget.maxOffscreenPictures])

  // Post-curtain, the chunks around the view are made ready from the pictures they were saved with, at any zoom, so
  // zooming and panning there finds them drawn already.
  const ownFarPicture = showsFarPicture(map, zoom)
  useEffect(() => {
    if (!saved || !settled || ownFarPicture || !look || !viewCenter) return undefined
    const nearest = orderChunksByDistance(dataChunks, viewCenter.col, viewCenter.row, undefined, held?.budget.maxOffscreenPictures)
    saved.warm(layer.id, nearest.flatMap((key) => chunkIn(key) ?? []), { w: tileW, h: tileH }, look)
    return () => saved.warm(layer.id, [], { w: tileW, h: tileH }, look)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- asked again only when the centre chunk, the chunks there are, or the budget changes
  }, [saved, settled, ownFarPicture, look, centerChunkKey, dataChunks, layer.id, tileW, tileH, held?.budget.maxOffscreenPictures])

  // Far out, a map with its own far picture shows that instead.
  if (ownFarPicture) return null
  const eager = Boolean(gate && !settled && allTilesetsSettled && chunksLoaded)
  const fromHeld = Boolean(heldMap)

  return (
    // No box the size of the layer: its chunks sit in it by their own place, so a layer of any size costs only the chunks in view.
    <div className="relative pointer-events-none">
      <InViewChunks within={within} tile={{ w: tileW, h: tileH }}>
        {(chunk) => {
          if (!hasChunkData(chunk.key)) return null
          const readable = canRead(chunk.key)
          const version = versionOf(chunk.key)
          return (
            <RenderedChunk
              layerId={layer.id}
              chunk={chunk}
              size={size}
              version={version}
              fromHeld={fromHeld}
              readable={readable}
              canRead={canRead}
              layerRef={layerRef}
              draw={draw}
              pictures={pictures}
              saved={saved}
              versionOf={versionOf}
              bakeChunk={bakeChunk}
              learnChunk={learnChunk}
              pieceCache={pieceCache}
              nearActive={nearRef.current.chunks.has(chunk.key)}
              nearView={nearRef.current.view}
              eager={eager}
              onPieceReady={settled ? undefined : onPieceReady}
            />
          )
        }}
      </InViewChunks>
    </div>
  )
}

registerLayerType('tiles', {
  tag: 'Tiles',
  label: () => 'Tile Layer',
  Icon: () => <Grid className="h-3.5 w-3.5 text-secondary-ink" />,
  Layer: TileLayer,
  paintChunk: paintTileChunk,
  drawChunk: drawTileChunk,
  pieceTiles: tilesOfPiece
})
