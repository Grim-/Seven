import type { CollisionBox } from '@shared/maps'
import { findSpriteSlice, parseSpriteRef } from '@shared/spriteAtlas'
import { assetUrl, useData } from '../../store/data'
import { isDirectPicture } from '../pictures/MapPicture'

const MIN_FRAC = 0.04
const SAMPLE = 256
const round3 = (n: number) => Math.round(n * 1000) / 1000

/** Where a map picture's pixels are: its url and, for an atlas frame, the frame's rectangle on the sheet. */
function pictureSource(image: string): { url: string; rect: { x: number; y: number; w: number; h: number } | null } {
  if (isDirectPicture(image)) return { url: image, rect: null }
  const { assetId, spriteId } = parseSpriteRef(image)
  const asset = useData.getState().assetById.get(assetId) ?? useData.getState().assets.find((a) => a.id === assetId)
  if (!asset) throw new Error('That picture is no longer in Seven.')
  const slice = spriteId ? findSpriteSlice(asset.atlas, spriteId) : null
  if (spriteId && !slice) throw new Error(`The sprite sheet has no frame "${spriteId}".`)
  return { url: assetUrl(asset), rect: slice ? { x: slice.x, y: slice.y, w: slice.w, h: slice.h } : null }
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('The picture could not be loaded.'))
    img.src = url
  })
}

/** The part of a picture that isn't see-through, as a footprint (0..1); null when all of it is see-through. */
export async function opaqueBounds(image: string, alphaThreshold = 16): Promise<CollisionBox | null> {
  const { url, rect } = pictureSource(image)
  const img = await loadImage(url)
  const src = rect ?? { x: 0, y: 0, w: img.naturalWidth, h: img.naturalHeight }
  const scale = Math.min(1, SAMPLE / Math.max(1, src.w, src.h))
  const w = Math.max(1, Math.round(src.w * scale))
  const h = Math.max(1, Math.round(src.h * scale))
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('This window cannot read pictures.')
  ctx.drawImage(img, src.x, src.y, src.w, src.h, 0, 0, w, h)
  const { data } = ctx.getImageData(0, 0, w, h)
  let minX = w
  let minY = h
  let maxX = -1
  let maxY = -1
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] <= alphaThreshold) continue
      if (x < minX) minX = x
      if (x > maxX) maxX = x
      if (y < minY) minY = y
      if (y > maxY) maxY = y
    }
  }
  if (maxX < minX || maxY < minY) return null
  const bx = minX / w
  const by = minY / h
  return { x: round3(bx), y: round3(by), w: round3(Math.max(MIN_FRAC, Math.min(1 - bx, (maxX - minX + 1) / w))), h: round3(Math.max(MIN_FRAC, Math.min(1 - by, (maxY - minY + 1) / h))) }
}

/** The lower part of the drawn art, so characters can walk up to a doorway in front of it. */
export function baseFootprint(tight: CollisionBox): CollisionBox {
  const h = Math.max(0.08, round3(tight.h * 0.45))
  const y = round3(Math.min(1 - h, tight.y + tight.h - h))
  const inset = round3(tight.w * 0.08)
  return { x: round3(Math.min(1 - 0.08, tight.x + inset)), y, w: Math.max(0.08, round3(tight.w - inset * 2)), h }
}
