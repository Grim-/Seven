import { DEFAULT_PIVOT, findSpriteSlice, parseSpriteRef, type SpriteAtlasMeta, type SpritePivot } from '@shared/spriteAtlas'
import type { Point, Size } from '@shared/shapes'

/** Resolves a prop image's normalized pivot from its Sprite Studio atlas slice when present, else center `(0.5, 0.5)`. */
export function propPivotOf(
  image: string,
  atlasOf?: (assetId: string) => SpriteAtlasMeta | undefined
): SpritePivot {
  if (!image || !atlasOf || image.startsWith('data:')) return DEFAULT_PIVOT
  const { assetId, spriteId } = parseSpriteRef(image)
  if (!assetId || !spriteId) return DEFAULT_PIVOT
  return findSpriteSlice(atlasOf(assetId), spriteId)?.pivot ?? DEFAULT_PIVOT
}

/** Computes the top-left `offset` so a prop of `(size, scale)` lands its `pivot` directly on `at`. */
export function propOffsetForAnchor(
  at: Point,
  size: Size,
  scale: number,
  pivot: SpritePivot = DEFAULT_PIVOT
): Point {
  return {
    x: Math.round(at.x - pivot.x * size.w * scale),
    y: Math.round(at.y - pivot.y * size.h * scale)
  }
}

/**
 * Snaps an anchor point to the map's tile grid when `snapEnabled` is active (`altHeld` temporarily inverts it):
 * - For boxed props (`box`), snaps the prop's top-left `offset` to whole tile lines so 1×1 and 2×2 tile props sit
 *   cleanly inside tile cells without straddling 4 tiles.
 * - For point entities (spawners, cast tokens, characters), snaps to half-tile increments (tile centers and edges).
 */
export function snapAnchorPoint(
  raw: Point,
  tile: Size,
  snapEnabled: boolean,
  altHeld = false,
  box?: { size: Size; scale: number; pivot?: SpritePivot }
): Point {
  const snap = altHeld ? !snapEnabled : snapEnabled
  if (!snap) return { x: Math.round(raw.x), y: Math.round(raw.y) }
  const tw = Math.max(1, tile.w)
  const th = Math.max(1, tile.h)
  if (box) {
    const pivot = box.pivot ?? DEFAULT_PIVOT
    const px = pivot.x * box.size.w * box.scale
    const py = pivot.y * box.size.h * box.scale
    const ox = Math.round((raw.x - px) / tw) * tw
    const oy = Math.round((raw.y - py) / th) * th
    return { x: Math.round(ox + px), y: Math.round(oy + py) }
  }
  const hx = Math.max(1, tw / 2)
  const hy = Math.max(1, th / 2)
  return {
    x: Math.round(Math.round(raw.x / hx) * hx),
    y: Math.round(Math.round(raw.y / hy) * hy)
  }
}
