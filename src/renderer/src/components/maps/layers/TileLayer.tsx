import { memo, useCallback, useLayoutEffect, useMemo, useRef, useState, type MutableRefObject } from 'react'
import { Grid } from 'lucide-react'
import { spaceArea, type TileLayerData, type MapSpace } from '@shared/maps'
import type { TileChunk } from '@shared/mapLayers/chunk'
import { chunkPictureSize, wholeLayers } from '@shared/mapLayers'
import { useData, assetUrl } from '../../../store/data'
import { useLoadedImages } from '../../../lib/useLoadedImages'
import { useSameValue } from '../../../lib/useSameValue'
import { InViewChunks } from '../../space/InViewChunks'
import { useViewArea, useViewZoom } from '../../space/viewZoom'
import type { Bounds } from '@shared/shapes'
import { chunksInView, piecesInView } from '@shared/mapLayers/chunk'
import { registerLayerType } from '../layerTypes'
import { paintTileChunk } from '../../../game/map/paintTiles'
import { drawTileChunk, tilesOfPiece } from '../../../game/map/drawTileChunk'
import { frameDraws } from '../../../game/map/FrameDraws'
import { ChunkPictures, type ChunkPicture } from '../../../game/map/ChunkPictures'
import { PieceCanvasCache } from '../../../game/map/PieceCanvasCache'
import type { DrawContext } from '../../../game/map/paint'
import { useHeldLayers, usePictureChanges } from '../HeldLayers'
import { showsFarPicture } from '../FarMapPicture'
import { useMapLoadGate, useMapLoadProgress } from '../MapLoadGate'

interface ChunkTilesProps {
  chunk: TileChunk
  /** Whether a chunk's tiles can be read now (asked when it draws: a hidden view shown again draws with what it was last given). */
  canRead: (key: string) => boolean
  version: number
  layerRef: MutableRefObject<TileLayerData>
  draw: DrawContext
  pieceCache: PieceCanvasCache
  /** True while the map's initial loading curtain is up: draw immediately without waiting for idle gaps. */
  eager: boolean
}

interface PieceCanvasProps extends ChunkTilesProps {
  /** The square of the chunk drawn. */
  piece: TileChunk
  /** Told when its tiles are first drawn, and when it goes. */
  onDrawn: (piece: string, drawn: boolean) => void
}

/** Where a chunk sits in its layer, in the layer's pixels. */
function chunkBox(chunk: TileChunk, tile: { w: number; h: number }) {
  return { left: chunk.column * tile.w, top: chunk.row * tile.h, width: chunk.columns * tile.w, height: chunk.rows * tile.h }
}

/**
 * One square of a chunk drawn tile by tile, at full size. Its first drawing waits its turn with the others
 * (`frameDraws`), so coming in close never stalls on all of them at once; once drawn, it is drawn again before the
 * screen updates (an edit shows at once), and only when one of its own tiles changed.
 */
const PieceCanvas = memo(
  function PieceCanvas({ chunk, piece, canRead, version, layerRef, draw, pieceCache, eager, onDrawn }: PieceCanvasProps) {
    const canvas = useRef<HTMLCanvasElement>(null)
    const drawnRef = useRef(false)
    /** The tiles it shows now and what they were drawn with. */
    const shown = useRef<{ tiles: Uint32Array; draw: DrawContext } | null>(null)
    const box = chunkBox(piece, draw.tile)
    useLayoutEffect(() => {
      const blitCached = (): boolean => {
        const g = canvas.current?.getContext('2d')
        if (!g || !canRead(chunk.key)) return false
        const tiles = tilesOfPiece(layerRef.current, piece, draw.reader)
        const was = shown.current
        if (was?.draw === draw && was.tiles.every((gid, i) => gid === tiles[i])) {
          if (!drawnRef.current) drawnRef.current = true
          onDrawn(piece.key, true)
          return true
        }
        const cached = pieceCache.get(piece.key, tiles, draw, box.width, box.height)
        if (!cached) return false
        shown.current = { tiles, draw }
        g.clearRect(0, 0, box.width, box.height)
        g.imageSmoothingEnabled = false
        g.drawImage(cached, 0, 0)
        if (!drawnRef.current) {
          drawnRef.current = true
          onDrawn(piece.key, true)
        }
        return true
      }
      const paint = () => {
        const g = canvas.current?.getContext('2d')
        if (!g || !canRead(chunk.key)) return
        // Its chunk changed, but perhaps not here: a square whose tiles are as drawn is left alone.
        const tiles = tilesOfPiece(layerRef.current, piece, draw.reader)
        const was = shown.current
        if (was?.draw === draw && was.tiles.every((gid, i) => gid === tiles[i])) {
          if (!drawnRef.current) drawnRef.current = true
          onDrawn(piece.key, true)
          return
        }
        shown.current = { tiles, draw }
        g.clearRect(0, 0, box.width, box.height)
        g.imageSmoothingEnabled = false
        const complete = drawTileChunk(g, layerRef.current, piece, draw)
        if (complete && canvas.current) {
          const snap = document.createElement('canvas')
          snap.width = box.width
          snap.height = box.height
          const sg = snap.getContext('2d')
          if (sg) {
            sg.imageSmoothingEnabled = false
            sg.drawImage(canvas.current, 0, 0)
            pieceCache.put(piece.key, snap, tiles, draw)
          }
        }
        if (drawnRef.current) return
        drawnRef.current = true
        onDrawn(piece.key, true)
      }
      if (blitCached()) return undefined
      if (drawnRef.current || eager) return paint()
      const owner = {}
      frameDraws.ask(owner, paint)
      return () => frameDraws.cancel(owner)
    }, [version, chunk.key, piece.key, canRead, box.width, box.height, layerRef, draw, pieceCache, eager, onDrawn])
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
    prev.chunk.key === next.chunk.key &&
    prev.piece.key === next.piece.key &&
    prev.version === next.version &&
    prev.canRead === next.canRead &&
    prev.draw === next.draw &&
    prev.pieceCache === next.pieceCache &&
    prev.eager === next.eager &&
    prev.onDrawn === next.onDrawn
)

interface ChunkCanvasProps extends ChunkTilesProps {
  /** What is on screen, in the layer's pixels; null for all of it. */
  view: Bounds | null
  /** The chunk's far picture, shown until the squares on screen are first drawn; null for none. */
  under: ChunkPicture | null
  /** Reports piece draw state up to `TileLayer` for initial load gating. */
  onPieceDrawn: (piece: string, drawn: boolean) => void
}

/** A chunk drawn tile by tile, in the squares of it on screen (`piecesInView`): never one canvas for the whole of it. */
function ChunkCanvas({ view, under, onPieceDrawn, ...tiles }: ChunkCanvasProps) {
  const { chunk, draw } = tiles
  const [drawn, setDrawn] = useState<ReadonlySet<string>>(new Set())
  const onDrawn = useCallback((piece: string, now: boolean) => {
    onPieceDrawn(piece, now)
    setDrawn((was) => {
      if (was.has(piece) === now) return was
      const next = new Set(was)
      if (now) next.add(piece)
      else next.delete(piece)
      return next
    })
  }, [onPieceDrawn])
  const pieces = piecesInView(chunk, draw.tile, view)
  return (
    <>
      {under && !pieces.every((p) => drawn.has(p.key)) && <ChunkPictureCanvas chunk={chunk} picture={under} tile={draw.tile} />}
      {pieces.map((piece) => (
        <PieceCanvas key={piece.key} {...tiles} piece={piece} onDrawn={onDrawn} />
      ))}
    </>
  )
}

interface ChunkPictureProps {
  chunk: TileChunk
  /** The picture it is drawn from (any size; drawn to fill the chunk). */
  picture: ChunkPicture
  tile: { w: number; h: number }
}

/** A chunk drawn from its far picture, stretched over the chunk. */
const ChunkPictureCanvas = memo(function ChunkPictureCanvas({ chunk, picture, tile }: ChunkPictureProps) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    const g = canvas.current?.getContext('2d')
    if (!g) return
    g.clearRect(0, 0, picture.canvas.width, picture.canvas.height)
    g.drawImage(picture.canvas, 0, 0)
  }, [picture])
  return (
    <canvas
      ref={canvas}
      width={picture.canvas.width}
      height={picture.canvas.height}
      className="block"
      style={{ position: 'absolute', ...chunkBox(chunk, tile), contain: 'strict' }}
    />
  )
})

interface FarChunkProps {
  layerId: string
  chunk: TileChunk
  size: number
  version: number
  /** Whether its tiles are to be drawn into its picture now (close enough, and held). */
  readable: boolean
  /** Whether a chunk's tiles can be read now (asked when it draws). */
  canRead: (key: string) => boolean
  layerRef: MutableRefObject<TileLayerData>
  draw: DrawContext
  pictures: ChunkPictures
  eager: boolean
}

/** A chunk seen from afar: drawn into a picture about its size on screen while its tiles are held (in its turn, `frameDraws`), then shown from it. */
function FarChunk({ layerId, chunk, size, version, readable, canRead, layerRef, draw, pictures, eager }: FarChunkProps) {
  usePictureChanges(pictures)
  const picture = pictures.find(layerId, chunk.key)
  useLayoutEffect(() => {
    if (readable && canRead(chunk.key) && pictures.wants(layerId, chunk.key, size, version, draw)) {
      const render = () => {
        if (canRead(chunk.key)) pictures.make(layerId, chunk, draw.tile, size, version, draw, (g) => drawTileChunk(g, layerRef.current, chunk, draw))
      }
      if (eager) {
        render()
        return undefined
      }
      const owner = {}
      frameDraws.ask(owner, render)
      return () => frameDraws.cancel(owner)
    }
    // Zoomed out a long way since it was drawn: it is made smaller from itself.
    if (picture && picture.size > size * 2) pictures.shrink(layerId, chunk.key, size)
    return undefined
  }, [picture, readable, canRead, size, version, layerId, chunk, draw, layerRef, pictures, eager])
  return picture ? <ChunkPictureCanvas chunk={chunk} picture={picture} tile={draw.tile} /> : null
}

export function TileLayer({ layer, map }: { layer: TileLayerData; map: MapSpace }) {
  const held = useHeldLayers()
  const gate = useMapLoadGate()
  const gateProgress = useMapLoadProgress(gate)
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
  const images = useLoadedImages(urlList)

  const tileW = map.tile.w
  const tileH = map.tile.h
  const reader = held?.held ?? wholeLayers
  const heldMap = held?.held ?? null
  const canRead = useCallback((key: string) => !heldMap || heldMap.holds(layer.id, key), [heldMap, layer.id])
  const draw = useMemo<DrawContext>(
    () => ({ tilesets, tile: { w: tileW, h: tileH }, image: (asset) => images[urls[asset]], reader }),
    [tilesets, tileW, tileH, images, urls, reader]
  )
  // A map held whole draws its far pictures here; a held map's are shared with what holds its chunks.
  const ownPictures = useMemo(() => new ChunkPictures(), [])
  const pictures = held?.pictures ?? ownPictures
  // Bounded LRU cache of rendered full-res piece bitmaps so panning away and back blits instantly.
  const pieceCache = useMemo(() => new PieceCanvasCache(), [layer.id])
  useLayoutEffect(() => () => pieceCache.clear(), [pieceCache])
  // Drawn again as far pictures are made, so a chunk shows its tiles until its picture is ready.
  usePictureChanges(pictures)
  const size = chunkPictureSize(zoom, map.tile)

  // Each chunk's revision, so painting redraws only the chunks it changed: an edit makes a new object of each chunk it
  // changes and keeps every other one.
  const layerRef = useRef(layer)
  layerRef.current = layer
  const prevChunksRef = useRef<TileLayerData['chunks'] | null>(null)
  const chunkVersionsRef = useRef<Map<string, number>>(new Map())

  // A held map's tiles are drawn from what it holds: each chunk is drawn again when it is read again or edited (`reads`).
  if (!held && prevChunksRef.current !== layer.chunks) {
    const was = prevChunksRef.current ?? {}
    for (const key of new Set([...Object.keys(was), ...Object.keys(layer.chunks)])) {
      if (was[key] !== layer.chunks[key]) chunkVersionsRef.current.set(key, (chunkVersionsRef.current.get(key) ?? 0) + 1)
    }
    prevChunksRef.current = layer.chunks
  }

  // Only chunks in view keep a far picture.
  const within = spaceArea(map)
  const visibleChunks = useMemo(() => chunksInView(within, map.tile, area), [within, map.tile, area])
  const inView = visibleChunks.map((c) => c.key).join(' ')
  useLayoutEffect(() => pictures.keepOnly(layer.id, new Set(inView.split(' '))), [pictures, layer.id, inView])

  // Track which pieces in this layer have been painted so the initial loading screen stays up until they finish.
  const drawnPiecesRef = useRef<Set<string>>(new Set())
  const [, setDrawnTick] = useState(0)
  const onPieceDrawn = useCallback((pieceKey: string, now: boolean) => {
    const set = drawnPiecesRef.current
    const had = set.has(pieceKey)
    if (had === now) return
    if (now) set.add(pieceKey)
    else set.delete(pieceKey)
    if (gate && !gate.settled) setDrawnTick((n) => n + 1)
  }, [gate])

  // What was last on screen while close enough to show tiles: only as much as fills the screen at full size.
  const nearRef = useRef<{ chunks: ReadonlySet<string>; view: Bounds | null }>({ chunks: new Set(), view: null })
  if (size === null) nearRef.current = { chunks: new Set(inView.split(' ')), view: area }

  const skipForFar = showsFarPicture(map, zoom) || Boolean(held?.fromAfar)
  const eager = Boolean(gateProgress && !gateProgress.settled)

  useLayoutEffect(() => {
    if (!gate || gate.settled) return
    if (!area || skipForFar) {
      gate.reportLayer(layer.id, 0, 0)
      return
    }
    const chunksLoaded = Boolean(gateProgress?.chunksReady)
    if (size === null) {
      let total = 0
      let done = 0
      for (const chunk of visibleChunks) {
        if (chunksLoaded && !canRead(chunk.key)) continue
        const pieces = piecesInView(chunk, draw.tile, area)
        total += pieces.length
        for (const p of pieces) if (drawnPiecesRef.current.has(p.key)) done++
      }
      gate.reportLayer(layer.id, done, total)
    } else {
      let total = 0
      let done = 0
      for (const chunk of visibleChunks) {
        if (chunksLoaded && !canRead(chunk.key)) continue
        total++
        if (pictures.find(layer.id, chunk.key)) done++
      }
      gate.reportLayer(layer.id, done, total)
    }
  })
  useLayoutEffect(() => () => gate?.removeLayer(layer.id), [gate, layer.id])

  // Far out, a map with its own far picture shows that instead.
  if (showsFarPicture(map, zoom)) return null
  return (
    // No box the size of the layer: its chunks sit in it by their own place, so a layer of any size costs only the chunks in view.
    <div className="relative pointer-events-none">
      <InViewChunks within={within} tile={{ w: tileW, h: tileH }}>
        {(chunk) => {
          const readable = canRead(chunk.key)
          const version = (chunkVersionsRef.current.get(chunk.key) ?? 0) + (held?.held.reads(layer.id, chunk.key) ?? 0)
          const picture = pictures.find(layer.id, chunk.key)
          // Its tiles while close (its far picture under them until they are drawn), and, for one that was close, while far
          // until its far picture is made; the two keep their places, so crossing between near and far never draws a chunk
          // afresh at once. A chunk first seen from afar never gets a full-size canvas: a whole big map of them is gigabytes.
          const tiles = readable && (size === null || (!picture && nearRef.current.chunks.has(chunk.key)))
          return (
            <>
              {tiles ? <ChunkCanvas chunk={chunk} canRead={canRead} version={version} layerRef={layerRef} draw={draw} pieceCache={pieceCache} eager={eager} onPieceDrawn={onPieceDrawn} view={nearRef.current.view} under={size === null ? picture : null} /> : null}
              {size !== null || !readable ? (
                <FarChunk
                  layerId={layer.id}
                  chunk={chunk}
                  size={size ?? Number.POSITIVE_INFINITY}
                  version={version}
                  readable={readable && size !== null}
                  canRead={canRead}
                  layerRef={layerRef}
                  draw={draw}
                  pictures={pictures}
                  eager={eager}
                />
              ) : null}
            </>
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
