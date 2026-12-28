import { useEffect, useRef, type ReactNode } from 'react'
import { changeLayer, type MapLayerData, type MapSpace } from '@shared/maps'
import { chunkPatchAt, collisionPatches, collisionTypeReader, patchType, repaintCollisionPatches, TileFlood, type CollisionPatches, type TileArea, type TypeAt } from '@shared/mapLayers'
import { areaHolds, areaShared, REACH_AREA, sameArea } from '@shared/mapLayers/area'
import { collisionPaintKeys, withCollisionPainted } from '@shared/mapLayers/paintCollision'
import { chunkCorner, chunkIn, chunkKeyAt, chunkPart, chunkSlot, tileNumber, tileOf, type TileChunk } from '@shared/mapLayers/chunk'
import { failed } from '../../../../lib/notify'
import { fillHolding } from '../paintModes/fillHolding'
import { InViewChunks } from '../../../space/InViewChunks'
import { OffsetViewArea } from '../../../space/OffsetViewArea'
import { parseHexRgba, rgba } from '../../../../lib/cssColors'
import { useRoleColours } from '../../../../lib/skins/useRoleColours'
import { collisionTypeOf } from '@shared/game/collisionTypes'
import { useCollisionTypeDefs } from '../../../game/useCollisionTypes'
import type { ToolProps } from '../../../canvasEditor/toolRegistry'
import type { MapStudioToolContext } from '../MapStudioTool'
import { collisionLayerOf, type CollisionBrushOptions } from '../collisionBrush'
import type { GhostTile, PaintTarget } from '../paintModes/PaintTarget'

/** How strongly patches are tinted with their type's colour while painting collision. */
const TINT_ALPHA = 0.45

interface Held {
  /** The map layer the patches were worked out for; another one (undo, a tile edit) works them out again. */
  layer: MapLayerData | null
  patches: CollisionPatches | null
  /** The last Fill area asked for: its tiles (`tileNumber`), in order and as a set to find one in. */
  area: { tiles: number[]; has: Set<number> } | null
}

/**
 * The collision of the map layer holding the active tile layer, as the Collision tool paints it: collision types over
 * the tiles' own, its patches kept and repainted only where painted, and each patch tinted with its type's colour
 * (`tint`, drawn under the brush). Null target when no map layer holds the active tile layer.
 */
export function useCollisionTarget({ ctx, opts, setOpts }: ToolProps<MapStudioToolContext, CollisionBrushOptions>): { target: PaintTarget | null; tint: ReactNode } {
  const collisionDefs = useCollisionTypeDefs()
  const { colours } = useRoleColours()
  const layer = collisionLayerOf(ctx.map, ctx.activeTileLayer)
  const held = useRef<Held>({ layer: null, patches: null, area: null })
  /** The tint's canvases, one per chunk on screen (a pixel per tile). */
  const shown = useRef(new Map<string, { canvas: HTMLCanvasElement; chunk: TileChunk }>())
  const refs = useRef(new Map<string, (el: HTMLCanvasElement | null) => void>())
  const colourOf = (type: string): string | null => (type ? (collisionTypeOf(type)?.color ?? null) : null)

  /** Redraws the tint inside an area of the layer (all of it when left out), in the chunks on screen. */
  const drawTint = (area?: TileArea) => {
    for (const { canvas, chunk } of shown.current.values()) drawChunkTint(canvas, chunk, area)
  }

  const drawChunkTint = (canvas: HTMLCanvasElement, chunk: TileChunk, area?: TileArea) => {
    const patches = held.current.patches
    const draw = canvas.getContext('2d')
    if (!draw || !patches) return
    const inMap = chunkPart(patches.area, chunk.key)
    const part = inMap && (area ? areaShared(inMap, area) : inMap)
    if (!part) return
    const image = draw.createImageData(part.columns, part.rows)
    const rgbOf = new Map<string, [number, number, number, number] | null>()
    for (let r = part.row; r < part.row + part.rows; r++) {
      for (let col = part.column; col < part.column + part.columns; col++) {
        const patch = chunkPatchAt(patches, col, r)
        const type = patch === null ? '' : patchType(patches, patch)
        if (!rgbOf.has(type)) rgbOf.set(type, parseHexRgba(colourOf(type) ?? undefined))
        const rgb = rgbOf.get(type)
        if (!rgb) continue
        const at = ((r - part.row) * part.columns + (col - part.column)) * 4
        image.data[at] = rgb[0]
        image.data[at + 1] = rgb[1]
        image.data[at + 2] = rgb[2]
        image.data[at + 3] = Math.round(255 * TINT_ALPHA)
      }
    }
    draw.putImageData(image, part.column - chunk.column, part.row - chunk.row)
  }

  const drawLatest = useRef(drawChunkTint)
  drawLatest.current = drawChunkTint

  /** Keeps a chunk's canvas while it is on screen, drawing it when it comes into view. */
  const chunkRef = (chunk: TileChunk) => {
    let ref = refs.current.get(chunk.key)
    if (!ref) {
      ref = (el) => {
        if (!el) {
          shown.current.delete(chunk.key)
          return
        }
        shown.current.set(chunk.key, { canvas: el, chunk })
        drawLatest.current(el, chunk)
      }
      refs.current.set(chunk.key, ref)
    }
    return ref
  }

  // A layer this hook didn't paint (another layer, an undo, a tile edit) gets its patches worked out again.
  useEffect(() => {
    if (!layer) {
      held.current = { layer: null, patches: null, area: null }
      return
    }
    if (held.current.layer === layer) return
    held.current = { layer, patches: collisionPatches(ctx.map, layer, {}), area: null }
    drawTint()
  }, [layer, collisionDefs])

  const tile = ctx.map.tile
  const tint = layer ? (
    <div className="pointer-events-none absolute left-0 top-0" style={{ left: layer.offset.x, top: layer.offset.y }}>
      <OffsetViewArea offset={layer.offset}>
        <InViewChunks within={layer.area} tile={tile}>
          {(chunk) => (
            <canvas
              ref={chunkRef(chunk)}
              width={chunk.columns}
              height={chunk.rows}
              className="absolute [image-rendering:pixelated]"
              style={{ left: chunk.column * tile.w, top: chunk.row * tile.h, width: chunk.columns * tile.w, height: chunk.rows * tile.h }}
            />
          )}
        </InViewChunks>
      </OffsetViewArea>
    </div>
  ) : null

  if (!layer) return { target: null, tint }

  const patchesNow = (): CollisionPatches => {
    if (held.current.layer !== layer || !held.current.patches) held.current = { layer, patches: collisionPatches(ctx.map, layer, {}), area: null }
    return held.current.patches as CollisionPatches
  }
  const typeAt = (col: number, row: number): string => {
    const patches = patchesNow()
    const patch = chunkPatchAt(patches, col, row)
    return patch === null ? '' : patchType(patches, patch)
  }
  const paintedAt = (col: number, row: number): boolean => Boolean(layer.collision.chunks[chunkKeyAt(col, row)]?.[chunkSlot(col, row)])
  /** The collision type at a tile of the collision layer as it is in the latest map (with the chunks loaded since). */
  const typeNow = (() => {
    let read: { map: MapSpace; at: TypeAt } | null = null
    return (column: number, row: number): string => {
      const map = ctx.current()
      if (read?.map !== map) {
        const now = collisionLayerOf(map, ctx.activeTileLayer)
        read = { map, at: now ? collisionTypeReader(map, now, {}) : () => '' }
      }
      return read.at(column, row)
    }
  })()
  /** The flood of the touching tiles of one collision type from a tile, through the loaded tiles; null off the layer or where it isn't loaded. */
  const collisionFlood = (col: number, row: number): TileFlood | null => {
    const loaded = (c: number, r: number) => ctx.holdsTile(layer.id, c, r)
    if (!areaHolds(layer.area, col, row) || !loaded(col, row)) return null
    const seed = typeNow(col, row)
    return new TileFlood(layer.area, col, row, (c, r) => typeNow(c, r) === seed, loaded)
  }
  /**
   * Paints (or erases, with '') a collision type at `tiles` through the layer's collision grid, changing only the
   * chunks they are in (loaded first when they aren't); one undo step unless `live`. The layer grows to hold what is
   * painted past its edge; erasing never grows it. Settles once painted.
   */
  const paintCollision = async (tiles: number[], type: string, live: boolean): Promise<void> => {
    const first = collisionLayerOf(ctx.current(), ctx.activeTileLayer)
    if (!first) return
    const keys = collisionPaintKeys(first, tiles, type)
    const missing = keys.filter((key) => !ctx.holdsTile(first.id, ...chunkCorner(key)))
    const pin = `collision-paint-${first.id}`
    if (missing.length) await ctx.holdChunks(first.id, missing, pin)
    try {
      const map = ctx.current()
      const now = collisionLayerOf(map, ctx.activeTileLayer)
      if (!now) return
      const painted = withCollisionPainted(now, tiles, type, (key) => ctx.holdsTile(now.id, ...chunkCorner(key)))
      if (painted === now) return
      const next = { ...map, layers: changeLayer(map.layers, now.id, () => painted) }
      // Patches are only labelled as they are read, so a layer that grew starts them again.
      const kept = held.current.layer === now && sameArea(now.area, painted.area) ? held.current.patches : null
      const patches = kept ?? collisionPatches(next, painted, {})
      if (kept) repaintCollisionPatches(kept, next, painted, {}, keys)
      held.current = { layer: painted, patches, area: null }
      for (const key of keys) {
        const chunk = chunkIn(key)
        if (chunk) drawTint(chunk)
      }
      if (live) ctx.change(next)
      else ctx.commit(next)
    } finally {
      if (missing.length) ctx.releaseChunks(pin)
    }
  }
  const colourMark = (type: string) => (draw: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) => {
    const colour = colourOf(type)
    draw.fillStyle = colour ? rgba(colour, 0.8) : rgba(colours.alert, 0.42)
    draw.fillRect(x, y, w, h)
    draw.strokeStyle = colour ?? colours.alert
    draw.lineWidth = 1
    draw.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1)
  }

  return {
    tint,
    target: {
      // Anywhere can be painted: the map grows to hold it. A fill keeps to the map.
      area: REACH_AREA,
      holding: () => opts.type !== null,
      paint: (tiles, erase, live) => {
        const type = erase ? '' : opts.type
        if (type === null || !tiles.length) return
        paintCollision(tiles, type, live).catch(failed('Could not paint collision'))
      },
      sameArea: (col, row) => {
        if (held.current.area?.has.has(tileNumber(col, row))) return held.current.area.tiles
        const flood = collisionFlood(col, row)
        const tiles = flood ? flood.tiles : []
        held.current.area = { tiles, has: new Set(tiles) }
        return tiles
      },
      fill: async (col, row, erase) => {
        const type = erase ? '' : opts.type
        const flood = collisionFlood(col, row)
        if (type === null || !flood) return
        await fillHolding(ctx, layer.id, flood, (tiles) => paintCollision(tiles, type, false))
      },
      pick: (col, row) => {
        const type = typeAt(col, row)
        if (type) setOpts({ type })
      },
      holds: (tile) => opts.type !== null && typeAt(...tileOf(tile)) === opts.type,
      ghost: (tiles, erase) => {
        const out: GhostTile[] = []
        for (const tile of tiles) {
          const [column, row] = tileOf(tile)
          if (erase ? !paintedAt(column, row) : typeAt(column, row) === opts.type) continue
          out.push({ column, row, draw: colourMark(erase ? '' : (opts.type ?? '')) })
        }
        return out
      }
    }
  }
}
