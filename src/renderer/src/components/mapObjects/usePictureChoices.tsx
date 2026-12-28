import { useMemo, useState, type ReactNode } from 'react'
import { Aperture, Grid, HardDrive, Images, X } from 'lucide-react'
import { findSpriteSlice, parseSpriteRef } from '@shared/spriteAtlas'
import type { MapObjectGraphicSource, StoredMapObject } from '@shared/game/mapObjects'
import type { Size } from '@shared/shapes'
import { mapObjectImageContext, useRegisterImageContext } from '../../lib/imagePromptContext'
import { choosePictures } from '../../lib/importFiles'
import { imageSize } from '../../lib/imageSize'
import { assetUrl, useData } from '../../store/data'
import type { MenuItem } from '../ui'
import { TilePicker, type TilePickResult } from '../game/TilePicker'
import { generateImage } from '../pictures/GenerateImageModal'
import { isDirectPicture } from '../pictures/MapPicture'
import { pickMapPicture } from '../maps/addImageLayer'

/** A picked picture: what it is, its own size, and where it came from. */
export type PickedLook = { image: string; size: Size; source: MapObjectGraphicSource | undefined }

async function sizeOfAsset(assetId: string): Promise<Size> {
  const asset = useData.getState().assetById.get(assetId) ?? useData.getState().assets.find((a) => a.id === assetId)
  if (!asset) throw new Error('That picture is no longer in Seven.')
  return imageSize(assetUrl(asset))
}

/** A picture's own size: a tile's or an atlas frame's rectangle, or the whole picture. */
export async function naturalSize(image: string, source?: MapObjectGraphicSource): Promise<Size> {
  if (source?.type === 'tile') return { w: source.tileW, h: source.tileH }
  if (isDirectPicture(image)) return imageSize(image)
  const { assetId, spriteId } = parseSpriteRef(image)
  if (!spriteId) return sizeOfAsset(assetId)
  const slice = findSpriteSlice(useData.getState().assetById.get(assetId)?.atlas, spriteId)
  if (!slice) throw new Error(`The sprite sheet has no frame "${spriteId}".`)
  return { w: slice.w, h: slice.h }
}

export type PictureChoiceSubject = Pick<StoredMapObject, 'name'> &
  Partial<Pick<StoredMapObject, 'description' | 'tags' | 'graphicSource'>>

/**
 * Where a map object's picture (or one state's) can come from: Seven or a sprite-sheet frame, a tilesheet tile,
 * disk, or generated. One `MenuItem[]` for chips and right-click menus, plus the tile picker it may open.
 */
export function usePictureChoices(object: PictureChoiceSubject, current: string, onPick: (look: PickedLook | null) => void): { items: MenuItem[]; picker: ReactNode } {
  const [tilesOpen, setTilesOpen] = useState(false)
  const tags = object.tags ?? []
  const description = object.description ?? ''
  const context = useMemo(() => mapObjectImageContext({ name: object.name, description, tags }), [object.name, description, tags])
  useRegisterImageContext(context)

  const fromLibrary = async () => {
    const picked = await pickMapPicture('the picture for this object', { current: current || null, context })
    if (!picked) return
    const { assetId, spriteId } = parseSpriteRef(picked.ref)
    onPick({ image: picked.ref, size: picked.size, source: spriteId ? { type: 'atlas', assetId, spriteId } : { type: 'seven', assetId } })
  }
  const fromDisk = async () => {
    const [added] = await choosePictures(['image'], false, 'the picture for this object')
    if (added?.id) onPick({ image: added.id, size: await sizeOfAsset(added.id), source: { type: 'file', assetId: added.id } })
  }
  const generate = async () => {
    const made = await generateImage({ title: `Picture for ${object.name}`, sourceAssetId: current && !current.startsWith('data:') ? current : undefined, context })
    if (made?.id) onPick({ image: made.id, size: await sizeOfAsset(made.id), source: { type: 'seven', assetId: made.id } })
  }
  const fromTile = (res: TilePickResult) =>
    onPick({ image: res.croppedDataUrl, size: { w: res.tileW, h: res.tileH }, source: { type: 'tile', assetId: res.assetId, col: res.col, row: res.row, tileW: res.tileW, tileH: res.tileH, gid: res.gid } })

  const tile = object.graphicSource?.type === 'tile' ? object.graphicSource : null
  return {
    items: [
      { label: 'From Seven or a sprite sheet…', icon: <Images className="h-3.5 w-3.5" />, onSelect: () => void fromLibrary() },
      { label: 'From a tilesheet…', icon: <Grid className="h-3.5 w-3.5" />, onSelect: () => setTilesOpen(true) },
      { label: 'From disk…', icon: <HardDrive className="h-3.5 w-3.5" />, onSelect: () => void fromDisk() },
      { label: 'Generate…', icon: <Aperture className="h-3.5 w-3.5" />, onSelect: () => void generate() },
      { label: 'No picture', icon: <X className="h-3.5 w-3.5" />, disabled: !current, onSelect: () => onPick(null) }
    ],
    picker: (
      <TilePicker
        open={tilesOpen}
        onClose={() => setTilesOpen(false)}
        onPick={(res) => {
          setTilesOpen(false)
          fromTile(res)
        }}
        initialAssetId={tile?.assetId ?? ''}
        initialTileW={tile?.tileW ?? 32}
        initialTileH={tile?.tileH ?? 32}
      />
    )
  }
}
