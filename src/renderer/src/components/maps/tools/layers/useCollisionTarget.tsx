import { useEffect, useMemo, useRef, type ReactNode } from 'react'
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
  const layerId = layer?.id ?? null
  const held = useRef<Held>({ layer: null, patches: null, area: null })
  const latest = useRef({ ctx, opts, setOpts, colours, layer })
  latest.current = { ctx, opts, setOpts, colours, layer }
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
  const drawTintRef = useRef(drawTint)
  drawTintRef.current = drawTint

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

  const target = useMemo<PaintTarget | null>(() => {
    if (!layerId) return null

    const currentLayer = () => {
      const { ctx: c, layer: l } = latest.current
      return collisionLayerOf(c.current(), c.activeTileLayer) ?? l
    }

    const patchesNow = (): CollisionPatches | null => {
      const { ctx: c } = latest.current
      const cur = currentLayer()
      if (!cur) return null
      if (held.current.layer !== cur || !held.current.patches) {
        held.current = { layer: cur, patches: collisionPatches(c.current(), cur, {}), area: null }
      }
      return held.current.patches
    }

    const typeAt = (col: number, row: number): string => {
      const patches = patchesNow()
      if (!patches) return ''
      const patch = chunkPatchAt(patches, col, row)
      return patch === null ? '' : patchType(patches, patch)
    }

    const paintedAt = (col: number, row: number): boolean => {
      const cur = currentLayer()
      return Boolean(cur?.collision.chunks[chunkKeyAt(col, row)]?.[chunkSlot(col, row)])
    }

    let readCache: { map: MapSpace; at: TypeAt } | null = null
    const typeNow = (column: number, row: number): string => {
      const { ctx: c } = latest.current
      const map = c.current()
      if (readCache?.map !== map) {
        const now = collisionLayerOf(map, c.activeTileLayer)
        readCache = { map, at: now ? collisionTypeReader(map, now, {}) : () => '' }
      }
      return readCache.at(column, row)
    }

    const collisionFlood = (col: number, row: number): TileFlood | null => {
      const { ctx: c } = latest.current
      const cur = currentLayer()
      if (!cur) return null
      const loaded = (tc: number, tr: number) => c.holdsTile(cur.id, tc, tr)
      if (!areaHolds(cur.area, col, row) || !loaded(col, row)) return null
      const seed = typeNow(col, row)
      return new TileFlood(cur.area, col, row, (tc, tr) => typeNow(tc, tr) === seed, loaded)
    }

    const paintCollision = async (tiles: number[], type: string, live: boolean): Promise<void> => {
      const { ctx: c } = latest.current
      const first = collisionLayerOf(c.current(), c.activeTileLayer)
      if (!first) return
      const keys = collisionPaintKeys(first, tiles, type)
      const missing = keys.filter((key) => !c.holdsTile(first.id, ...chunkCorner(key)))
      const pin = `collision-paint-${first.id}`
      if (missing.length) await c.holdChunks(first.id, missing, pin)
      try {
        const map = c.current()
        const now = collisionLayerOf(map, c.activeTileLayer)
        if (!now) return
        const painted = withCollisionPainted(now, tiles, type, (key) => c.holdsTile(now.id, ...chunkCorner(key)))
        if (painted === now) return
        const next = { ...map, layers: changeLayer(map.layers, now.id, () => painted) }
        const kept = held.current.layer === now && sameArea(now.area, painted.area) ? held.current.patches : null
        const patches = kept ?? collisionPatches(next, painted, {})
        if (kept) repaintCollisionPatches(kept, next, painted, {}, keys)
        held.current = { layer: painted, patches, area: null }
        for (const key of keys) {
          const chunk = chunkIn(key)
          if (chunk) drawTintRef.current(chunk)
        }
        const applyEdit = (s: MapSpace) => {
          const targetNow = collisionLayerOf(s, c.activeTileLayer)
          if (!targetNow) return s
          const targetPainted = targetNow === now ? painted : withCollisionPainted(targetNow, tiles, type, (key) => c.holdsTile(targetNow.id, ...chunkCorner(key)))
          return targetPainted === targetNow ? s : { ...s, layers: changeLayer(s.layers, targetNow.id, () => targetPainted) }
        }
        if (live) c.stageStroke(applyEdit)
        else c.commit(applyEdit)
      } finally {
        if (missing.length) c.releaseChunks(pin)
      }
    }

    const colourMark = (type: string) => (draw: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) => {
      const { colours: col } = latest.current
      const colour = colourOf(type)
      draw.fillStyle = colour ? rgba(colour, 0.8) : rgba(col.alert, 0.42)
      draw.fillRect(x, y, w, h)
      draw.strokeStyle = colour ?? col.alert
      draw.lineWidth = 1
      draw.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1)
    }

    return {
      area: REACH_AREA,
      holding: () => latest.current.opts.type !== null,
      paint: (tiles, erase, live) => {
        const type = erase ? '' : latest.current.opts.type
        if (type === null || !tiles.length) return
        return paintCollision(tiles, type, live).catch(failed('Could not paint collision'))
      },
      settle: () => {
        latest.current.ctx.settleStroke()
      },
      sameArea: (col, row) => {
        if (held.current.area?.has.has(tileNumber(col, row))) return held.current.area.tiles
        const flood = collisionFlood(col, row)
        const tiles = flood ? flood.tiles : []
        held.current.area = { tiles, has: new Set(tiles) }
        return tiles
      },
      matcherAt: (col, row) => {
        const seed = typeAt(col, row)
        return (tile) => typeAt(...tileOf(tile)) === seed
      },
      fill: async (col, row, erase) => {
        const { ctx: c, opts: o } = latest.current
        const type = erase ? '' : o.type
        const flood = collisionFlood(col, row)
        if (type === null || !flood) return
        await fillHolding(c, layerId, flood, (tiles) => paintCollision(tiles, type, false))
      },
      pick: (col, row) => {
        const type = typeAt(col, row)
        if (type) latest.current.setOpts({ type })
      },
      holds: (tile) => {
        const { opts: o } = latest.current
        return o.type !== null && typeAt(...tileOf(tile)) === o.type
      },
      ghost: (tiles, erase) => {
        const { opts: o } = latest.current
        const out: GhostTile[] = []
        for (const tile of tiles) {
          const [column, row] = tileOf(tile)
          if (erase ? !paintedAt(column, row) : typeAt(column, row) === o.type) continue
          out.push({ column, row, draw: colourMark(erase ? '' : (o.type ?? '')) })
        }
        return out
      }
    }
  }, [layerId])

  return { tint, target }
}
