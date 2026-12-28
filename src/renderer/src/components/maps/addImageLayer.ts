import { ANY_ZOOM, newObject, type ImageLayerData, type ObjectLayerData } from '@shared/maps'
import { findSpriteSlice, parseSpriteRef } from '@shared/spriteAtlas'
import type { Point, Size } from '@shared/shapes'
import type { AssetMeta, ImagePromptContext } from '@shared/types'
import { pickPicture } from '../data/PicturePicker'
import { assetUrl, useData } from '../../store/data'
import { imageSize } from '../../lib/imageSize'

export interface PickedMapPicture {
  asset: AssetMeta
  /** Full `<assetId>` or `<assetId>#<spriteId>` reference chosen by the user. */
  ref: string
  /** Display name (slice name when sliced, otherwise asset stem). */
  name: string
  /** Size of the chosen slice (or full image when unsliced). */
  size: Size
  /** Full natural dimensions of the parent image asset (used by tileset attachers). */
  sheetSize: Size
}

const nameOf = (asset: AssetMeta) => asset.name.replace(/\.[^.]+$/, '')

export async function pickMapPicture(what: string, from: { current?: string | null; context?: ImagePromptContext | null } = {}): Promise<PickedMapPicture | null> {
  const choice = await pickPicture(from.current ?? null, { what, context: from.context })
  if (!choice?.id) return null
  const { assetId, spriteId } = parseSpriteRef(choice.id)
  const asset = useData.getState().assetById.get(assetId) ?? useData.getState().assets.find((a) => a.id === assetId)
  if (!asset) return null
  const sheetSize = await imageSize(assetUrl(asset))
  const slice = spriteId ? findSpriteSlice(asset.atlas, spriteId) : null
  return {
    asset,
    ref: slice ? choice.id : asset.id,
    name: slice ? slice.name : nameOf(asset),
    size: slice ? { w: slice.w, h: slice.h } : sheetSize,
    sheetSize
  }
}

/** A picture layer at `at` from a picture picked; null when none is. */
export async function pickPictureLayer(at: Point = { x: 0, y: 0 }): Promise<ImageLayerData | null> {
  const picked = await pickMapPicture('a picture for this map')
  if (!picked) return null
  return { id: crypto.randomUUID(), kind: 'image', name: picked.name, visible: true, opacity: 1, offset: at, zoom: ANY_ZOOM, image: picked.ref, size: picked.size, scale: 1, rotation: 0 }
}

/** A prop template at `at` made from a picture picked; null when none is. */
export async function pickObjectLayer(at: Point): Promise<ObjectLayerData | null> {
  const picked = await pickMapPicture('a picture for the object')
  if (!picked) return null
  return newObject(picked.name, picked.ref, picked.size, at)
}
