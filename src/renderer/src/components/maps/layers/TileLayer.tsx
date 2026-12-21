import { memo, useEffect, useRef, useMemo, type MutableRefObject } from 'react'
import type { TileLayerData, Tileset, MapData } from '@shared/maps'
import { useData, assetUrl } from '../../../store/data'
import { useLoadedImages } from '../../../lib/useLoadedImages'
import { registerLayerType } from '../layerTypes'
import { paintTiles } from '../../../game/map/paintTiles'
import { getDirtyTileChunks, TILE_CHUNK_SIZE } from '../wangAutoTile'

const ID_MASK = 0x1fffffff
const CHUNK_SIZE = TILE_CHUNK_SIZE

function tilesetFor(sets: Tileset[], id: number): Tileset | undefined {
  let found: Tileset | undefined
  for (const t of sets) if (t.first <= id && (!found || t.first > found.first)) found = t
  return found
}

interface ChunkCanvasProps {
  chunkX: number
  chunkY: number
  version: number
  layerRef: MutableRefObject<TileLayerData>
  tilesets: Tileset[]
  tileW: number
  tileH: number
  images: Record<string, HTMLImageElement>
  urls: Record<string, string>
}

const ChunkCanvas = memo(
  function ChunkCanvas({ chunkX, chunkY, version, layerRef, tilesets, tileW, tileH, images, urls }: ChunkCanvasProps) {
    const canvas = useRef<HTMLCanvasElement>(null)
    const layer = layerRef.current

    const startCol = chunkX * CHUNK_SIZE
    const startRow = chunkY * CHUNK_SIZE
    const endCol = Math.min(layer.columns, startCol + CHUNK_SIZE)
    const endRow = Math.min(layer.rows, startRow + CHUNK_SIZE)
    const chunkCols = endCol - startCol
    const chunkRows = endRow - startRow

    const pixelW = chunkCols * tileW
    const pixelH = chunkRows * tileH

    useEffect(() => {
      const g = canvas.current?.getContext('2d')
      if (!g) return

      const cur = layerRef.current
      g.clearRect(0, 0, pixelW, pixelH)
      g.imageSmoothingEnabled = false

      for (let r = startRow; r < endRow; r++) {
        const rowBase = r * cur.columns
        for (let c = startCol; c < endCol; c++) {
          const gid = cur.tiles[rowBase + c]
          if (!gid) continue

          const id = gid & ID_MASK
          const set = tilesetFor(tilesets, id)
          const img = set && images[urls[set.id]]
          if (!set || !img) continue

          const local = id - set.first
          const inset = Math.max(0, Math.min(Math.min(set.tile.w, set.tile.h) * 0.25, set.bleedInset ?? 0))
          const sx = set.margin + (local % set.columns) * (set.tile.w + set.spacing) + inset
          const sy = set.margin + Math.floor(local / set.columns) * (set.tile.h + set.spacing) + inset
          const sw = Math.max(1e-3, set.tile.w - inset * 2)
          const sh = Math.max(1e-3, set.tile.h - inset * 2)
          const localX = (c - startCol) * tileW
          const localY = (r - startRow) * tileH + tileH - set.tile.h

          const hasTransform = gid > ID_MASK
          if (!hasTransform) {
            g.drawImage(img, sx, sy, sw, sh, localX, localY, set.tile.w, set.tile.h)
          } else {
            g.save()
            g.translate(localX + set.tile.w / 2, localY + set.tile.h / 2)
            g.scale((gid >>> 31) & 1 ? -1 : 1, (gid >>> 30) & 1 ? -1 : 1)
            if ((gid >>> 29) & 1) {
              g.rotate(Math.PI / 2)
              g.scale(1, -1)
            }
            g.drawImage(img, sx, sy, sw, sh, -set.tile.w / 2, -set.tile.h / 2, set.tile.w, set.tile.h)
            g.restore()
          }
        }
      }
    }, [version, pixelW, pixelH, startRow, endRow, startCol, endCol, tilesets, tileW, tileH, images, urls, layerRef])

    return (
      <canvas
        ref={canvas}
        width={pixelW}
        height={pixelH}
        className="block [image-rendering:pixelated]"
        style={{
          position: 'absolute',
          left: startCol * tileW,
          top: startRow * tileH,
          width: pixelW,
          height: pixelH,
          contain: 'strict'
        }}
      />
    )
  },
  (prev, next) =>
    prev.chunkX === next.chunkX &&
    prev.chunkY === next.chunkY &&
    prev.version === next.version &&
    prev.tilesets === next.tilesets &&
    prev.tileW === next.tileW &&
    prev.tileH === next.tileH &&
    prev.images === next.images
)

export function TileLayer({ layer, map }: { layer: TileLayerData; map: MapData }) {
  const assets = useData((s) => s.assets)
  const urls = useMemo(
    () =>
      Object.fromEntries(
        map.tilesets.flatMap((t) => {
          const a = assets.find((x) => x.id === t.image)
          return a ? [[t.id, assetUrl(a)]] : []
        })
      ),
    [map.tilesets, assets]
  )
  const urlList = useMemo(() => Object.values(urls), [urls])
  const images = useLoadedImages(urlList)

  const tileW = map.tile.w || 32
  const tileH = map.tile.h || 32
  const width = layer.columns * tileW
  const height = layer.rows * tileH

  const chunkCols = Math.ceil(layer.columns / CHUNK_SIZE)
  const chunkRows = Math.ceil(layer.rows / CHUNK_SIZE)

  // Track per-chunk revision numbers so painting ONLY re-renders/redraws the 1-4 dirty chunks!
  const layerRef = useRef(layer)
  layerRef.current = layer
  const prevTilesRef = useRef<number[] | null>(null)
  const globalRevRef = useRef(1)
  const chunkVersionsRef = useRef<Map<string, number>>(new Map())

  if (prevTilesRef.current !== layer.tiles) {
    const dirty = prevTilesRef.current ? getDirtyTileChunks(layer.tiles) : undefined
    if (dirty && dirty.size > 0) {
      for (const key of dirty) {
        chunkVersionsRef.current.set(key, (chunkVersionsRef.current.get(key) ?? globalRevRef.current) + 1)
      }
    } else {
      globalRevRef.current += 1
      chunkVersionsRef.current.clear()
    }
    prevTilesRef.current = layer.tiles
  }

  const chunks = useMemo(() => {
    const list: Array<{ cx: number; cy: number; key: string }> = []
    for (let cy = 0; cy < chunkRows; cy++) {
      for (let cx = 0; cx < chunkCols; cx++) {
        list.push({ cx, cy, key: `${cx}_${cy}` })
      }
    }
    return list
  }, [chunkCols, chunkRows])

  return (
    <div
      className="relative pointer-events-none"
      style={{ width, height, contain: 'layout' }}
    >
      {chunks.map(({ cx, cy, key }) => (
        <ChunkCanvas
          key={key}
          chunkX={cx}
          chunkY={cy}
          version={chunkVersionsRef.current.get(key) ?? globalRevRef.current}
          layerRef={layerRef}
          tilesets={map.tilesets}
          tileW={tileW}
          tileH={tileH}
          images={images}
          urls={urls}
        />
      ))}
    </div>
  )
}

registerLayerType('tiles', { tag: 'Tiles', Layer: TileLayer, paint: paintTiles })
