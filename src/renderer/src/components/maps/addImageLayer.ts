import { ANY_ZOOM, newObject, type ImageLayerData, type MapData } from '@shared/maps'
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

export async function addImageLayer(map: MapData, at: Point = { x: 0, y: 0 }): Promise<MapData | null> {
  const picked = await pickMapPicture('a picture for this map')
  if (!picked) return null
  const layer: ImageLayerData = { id: crypto.randomUUID(), kind: 'image', name: picked.name, visible: true, opacity: 1, offset: at, zoom: ANY_ZOOM, image: picked.ref, size: picked.size, scale: 1, rotation: 0 }
  return { ...map, size: map.layers.length ? map.size : picked.size, layers: [...map.layers, layer] }
}

export async function addObject(map: MapData, at: Point): Promise<{ map: MapData; id: string } | null> {
  const picked = await pickMapPicture('a picture for the object')
  if (!picked) return null
  const object = newObject(picked.name, picked.ref, picked.size, at)
  return { map: { ...map, layers: [...map.layers, object] }, id: object.id }
}
